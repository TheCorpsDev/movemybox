//! MoveMyBox per Windows: una finestra attorno al motore, che gira dentro WSL.
//!
//! Il programma non sa nulla di VPS. Porta il motore in WSL, lo avvia di nascosto e
//! mostra la pagina che serve. I due si parlano da stdin e stdout: il motore racconta
//! cosa succede, e si chiude da solo quando questa linea cade, anche se il programma
//! viene ucciso.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod aggiorna;
mod lingua;
mod orario;

use serde::Serialize;
use serde_json::Value;
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    os::windows::process::CommandExt,
    process::{Child, ChildStdin, Command, Stdio},
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering::SeqCst},
        mpsc::{channel, RecvTimeoutError},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, State, Url, UserAttentionType, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

const MOTORE: &[u8] = include_bytes!("../motore.tar.gz");
const AVVIO: &str = include_str!("avvio.sh");
const PEZZI: &str = "command -v apt-get > /dev/null || { echo 'this distribution does not use apt' >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive
apt-get update -q && apt-get install -y -q python3 openssh-client curl ca-certificates openssl bzip2 util-linux
";
const SENZA_CONSOLE: u32 = 0x0800_0000;

#[derive(Default)]
struct Stato {
    /// Finché resta aperta il motore vive.
    linea: Mutex<Option<ChildStdin>>,
    /// Cambia a ogni avvio: ciò che racconta un motore precedente non conta più.
    giro: AtomicU32,
    lavora: AtomicBool,
    casa: Mutex<Option<Url>>,
    /// Aperto da Windows all'ora di una copia, non da una persona.
    da_orario: AtomicBool,
    /// L'ora è arrivata prima del motore.
    da_fare: AtomicBool,
    /// Sta cercando o scaricando una versione nuova.
    aggiorna: AtomicBool,
}

/// Perché il motore non è partito. La pagina locale sa cosa dire di ogni tipo.
#[derive(Debug, Serialize)]
struct Problema {
    tipo: String,
    testo: String,
}
fn problema(tipo: &str, testo: impl ToString) -> Problema {
    Problema { tipo: tipo.into(), testo: testo.to_string() }
}

#[link(name = "kernel32")]
extern "system" {
    fn SetThreadExecutionState(stato: u32) -> u32;
}
/// Vale per il thread che la chiama, finché vive: la usa solo quello che ascolta il motore.
fn resta_sveglio(si: bool) -> bool {
    const CONTINUA: u32 = 0x8000_0000;
    const SISTEMA: u32 = 1;
    unsafe { SetThreadExecutionState(if si { CONTINUA | SISTEMA } else { CONTINUA }) != 0 }
}

fn wsl(argomenti: &[&str]) -> Command {
    let mut c = Command::new("wsl.exe");
    c.args(argomenti).env("WSL_UTF8", "1").creation_flags(SENZA_CONSOLE);
    c
}

/// Con o senza WSL_UTF8, secondo la versione di WSL, il testo è UTF-8 o UTF-16.
fn leggibile(byte: &[u8]) -> String {
    String::from_utf8_lossy(byte).replace(['\0', '\r', '\u{feff}'], "").trim().to_string()
}

/// Senza WSL installato, il wsl.exe di Windows può restare in attesa di un tasto.
fn esito_entro(mut figlio: Child, limite: Duration) -> Option<(bool, String)> {
    let mut uscita = figlio.stdout.take()?;
    let lettore = thread::spawn(move || {
        let mut b = Vec::new();
        let _ = uscita.read_to_end(&mut b);
        b
    });
    let inizio = Instant::now();
    loop {
        match figlio.try_wait() {
            Ok(Some(esito)) => return Some((esito.success(), leggibile(&lettore.join().ok()?))),
            Ok(None) if inizio.elapsed() < limite => thread::sleep(Duration::from_millis(50)),
            _ => {
                let _ = figlio.kill();
                return None;
            }
        }
    }
}

/// La prima è quella predefinita. Quelle di Docker e simili non sono fatte per lavorarci.
fn sceglie_distro(elenco: &str) -> Option<String> {
    elenco.lines().map(str::trim).find(|n| !n.is_empty() && !["docker-desktop", "rancher-desktop", "podman-"].iter().any(|p| n.starts_with(p))).map(Into::into)
}

fn distro() -> Result<String, Problema> {
    if let Ok(scelta) = std::env::var("MOVEMYBOX_DISTRO") {
        return Ok(scelta);
    }
    let figlio = wsl(&["-l", "-q"]).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| problema("wsl", e))?;
    match esito_entro(figlio, Duration::from_secs(40)) {
        Some((true, elenco)) => sceglie_distro(&elenco).ok_or_else(|| problema("wsl", "no distribution")),
        _ => Err(problema("wsl", "WSL does not respond")),
    }
}

/// Una porta libera anche per Windows: il motore vede solo quelle di WSL.
fn porta_libera() -> u16 {
    (8750..8770).find(|p| TcpListener::bind(("127.0.0.1", *p)).is_ok()).unwrap_or(8750)
}

/// L'indirizzo risponde davvero da Windows, ed è il nostro motore?
fn risponde(indirizzo: &Url) -> bool {
    let (Some(porta), Some(gettone)) = (indirizzo.port(), indirizzo.path().strip_prefix("/entra/")) else { return false };
    let prova = || -> std::io::Result<bool> {
        let mut c = TcpStream::connect(("127.0.0.1", porta))?;
        c.set_read_timeout(Some(Duration::from_secs(3)))?;
        write!(c, "GET /api/lavoro HTTP/1.1\r\nHost: 127.0.0.1:{porta}\r\nX-MoveMyBox: {gettone}\r\nConnection: close\r\n\r\n")?;
        let mut inizio = [0; 12];
        c.read_exact(&mut inizio)?;
        Ok(inizio.ends_with(b" 200"))
    };
    let inizio = Instant::now();
    while inizio.elapsed() < Duration::from_secs(10) {
        if prova().unwrap_or(false) {
            return true;
        }
        thread::sleep(Duration::from_millis(150));
    }
    false
}

fn finestra(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

/// La pagina del motore non può chiamare il programma: è lui che le manda gli eventi.
fn di_alla_pagina(app: &AppHandle, nome: &str, cosa: &Value) {
    if let Some(f) = finestra(app) {
        let _ = f.eval(format!("dispatchEvent(new CustomEvent('{nome}', {{ detail: {cosa} }}))"));
    }
}

/// L'installer mette accanto al programma il suo `uninstall.exe`.
fn installata() -> bool {
    std::env::current_exe().is_ok_and(|e| e.with_file_name("uninstall.exe").is_file())
}

/// Dopo un aggiornamento l'installer riapre il programma con gli argomenti di prima: se c'era
/// quello dell'orario, adesso però davanti c'è una persona.
fn appena_aggiornata(app: &AppHandle) -> bool {
    let Ok(dati) = app.path().app_local_data_dir() else { return false };
    let (file, di_prima) = (dati.join("last-version"), dati.join("ultima-versione")); // il secondo nome è quello fino alla 0.3.1
    let questa = app.package_info().version.to_string();
    let prima = std::fs::read_to_string(&file).or_else(|_| std::fs::read_to_string(&di_prima)).unwrap_or_default();
    if prima != questa || !file.is_file() {
        let _ = std::fs::create_dir_all(&dati);
        let _ = std::fs::write(&file, &questa);
    }
    let _ = std::fs::remove_file(di_prima);
    !prima.is_empty() && prima != questa
}

/// Chiamata dalla pagina locale: se va bene, al suo posto arriva quella del motore.
#[tauri::command(async)]
fn avvia(app: AppHandle, stato: State<Stato>) -> Result<(), Problema> {
    let esito = apre_il_motore(&app, &stato);
    if esito.is_err() && stato.da_fare.swap(false, SeqCst) {
        orario::non_riuscita(&app, "The engine in WSL did not start. Open MoveMyBox to see what is missing.");
    }
    esito
}

fn apre_il_motore(app: &AppHandle, stato: &Stato) -> Result<(), Problema> {
    let giro = stato.giro.fetch_add(1, SeqCst) + 1;
    stato.linea.lock().unwrap().take();
    stato.lavora.store(false, SeqCst);
    // Chi chiama è la pagina locale: è qui che si torna se il motore si ferma.
    *stato.casa.lock().unwrap() = finestra(app).and_then(|f| f.url().ok());

    let distro = distro()?;
    let mut figlio = wsl(&["-d", &distro, "--cd", "~", "--exec", "bash", "-s"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| problema("wsl", e))?;
    let (mut linea, uscita, errori) = (figlio.stdin.take().unwrap(), figlio.stdout.take().unwrap(), figlio.stderr.take().unwrap());

    let (manda, ricevi) = channel::<Value>();
    let ascolta = app.clone();
    // I suoi errori wsl.exe li scrive su stdout, non su stderr.
    let sfuse = Arc::new(Mutex::new(String::new()));
    let altre = sfuse.clone();
    thread::spawn(move || {
        let mut mio = false;
        for riga in BufReader::new(uscita).split(b'\n').map_while(Result::ok) {
            let riga = leggibile(&riga);
            let Ok(evento) = serde_json::from_str::<Value>(&riga) else {
                let mut a = altre.lock().unwrap();
                if a.len() < 4000 && !riga.is_empty() {
                    a.push_str(&riga);
                    a.push('\n');
                }
                continue;
            };
            match evento["evento"].as_str() {
                Some("lavoro") => racconto(&ascolta, giro, evento["stato"].as_str().unwrap_or("")),
                Some("chiusa") => return ascolta.exit(0),
                Some("programmate") => orario::imposta(&ascolta, &evento),
                Some("programmata") => orario::racconto(&ascolta, evento["esito"].as_str().unwrap_or(""), evento["motivo"].as_str().unwrap_or("")),
                Some("aggiorna") => aggiorna::chiede(&ascolta, evento["installa"] == true),
                _ => {
                    mio |= evento["altrui"] == false;
                    let _ = manda.send(evento);
                }
            }
        }
        drop(manda);
        let _ = figlio.wait();
        resta_sveglio(false);
        // Il motore si è fermato da solo, per esempio perché WSL è stato spento.
        let stato = ascolta.state::<Stato>();
        if mio && stato.giro.load(SeqCst) == giro {
            stato.lavora.store(false, SeqCst);
            torna_a_casa(&ascolta, Some("fermo"));
        }
    });
    let lettore = thread::spawn(move || {
        let mut b = Vec::new();
        let _ = errori.take(20_000).read_to_end(&mut b);
        leggibile(&b)
    });

    // Se manca qualcosa lo script esce senza leggere il resto: non è un errore di scrittura.
    let script = format!("{}\nparte {} {} {}\n", AVVIO.replace('\r', ""), MOTORE.len(), porta_libera(), if stato.da_fare.load(SeqCst) { "si" } else { "no" });
    let _ = linea.write_all(script.as_bytes()).and_then(|_| linea.write_all(MOTORE)).and_then(|_| linea.flush());

    // Il primo avvio di WSL dopo l'accensione del PC può richiedere parecchio.
    let evento = match ricevi.recv_timeout(Duration::from_secs(120)) {
        Ok(evento) => evento,
        Err(RecvTimeoutError::Timeout) => return Err(problema("guasto", "WSL did not respond within two minutes.")),
        Err(RecvTimeoutError::Disconnected) => {
            let errori = lettore.join().unwrap_or_default();
            return Err(problema("guasto", format!("{}{errori}", sfuse.lock().unwrap()).trim()));
        }
    };
    if evento["evento"] == "manca" {
        return Err(problema(evento["tipo"].as_str().unwrap_or("guasto"), evento["cosa"].as_str().unwrap_or("")));
    }
    let indirizzo = evento["indirizzo"].as_str().and_then(|i| Url::parse(i).ok()).filter(del_motore).ok_or_else(|| problema("guasto", "The engine returned an address that is not recognised."))?;
    if !risponde(&indirizzo) {
        return Err(problema("rete", indirizzo.port().unwrap_or(0)));
    }
    *stato.linea.lock().unwrap() = Some(linea);
    finestra(app).ok_or(()).and_then(|f| f.navigate(indirizzo).map_err(|_| ())).map_err(|_| problema("guasto", "The window does not open."))?;
    if stato.da_fare.swap(false, SeqCst) {
        orario::parte(app);
    }
    Ok(())
}

/// Il motore racconta se sta lavorando, se aspetta una risposta o se ha finito.
fn racconto(app: &AppHandle, giro: u32, come: &str) {
    let stato = app.state::<Stato>();
    if stato.giro.load(SeqCst) != giro {
        return;
    }
    let lavora = come != "finito";
    stato.lavora.store(lavora, SeqCst);
    resta_sveglio(lavora);
    if let Some(f) = finestra(app).filter(|f| come != "corre" && !f.is_focused().unwrap_or(true)) {
        let _ = f.request_user_attention(Some(UserAttentionType::Informational));
    }
}

/// La pagina locale riapre subito il motore, tranne se è «fermo»: allora lo dice e aspetta.
fn torna_a_casa(app: &AppHandle, perche: Option<&str>) {
    if let (Some(f), Some(mut casa)) = (finestra(app), app.state::<Stato>().casa.lock().unwrap().clone()) {
        casa.set_fragment(perche);
        let _ = f.navigate(casa);
    }
}

fn del_motore(u: &Url) -> bool {
    u.scheme() == "http" && u.host_str() == Some("127.0.0.1") && u.port().is_some()
}

/// Windows chiede il permesso di amministratore, poi WSL fa da solo.
#[tauri::command(async)]
fn installa_wsl() -> Result<(), String> {
    let esito = Command::new("powershell.exe")
        .args(["-NoProfile", "-Command", "Start-Process wsl.exe -ArgumentList '--install','-d','Ubuntu' -Verb RunAs"])
        .creation_flags(SENZA_CONSOLE)
        .status()
        .map_err(|e| e.to_string())?;
    esito.success().then_some(()).ok_or_else(|| "Installation cancelled.".into())
}

/// Dentro WSL Windows può agire da amministratore senza password: si fa solo su richiesta.
#[tauri::command(async)]
fn installa_pezzi() -> Result<(), String> {
    let distro = distro().map_err(|p| p.testo)?;
    let mut figlio = wsl(&["-d", &distro, "-u", "root", "--exec", "sh", "-s"]).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    figlio.stdin.take().unwrap().write_all(PEZZI.as_bytes()).map_err(|e| e.to_string())?;
    let esito = figlio.wait_with_output().map_err(|e| e.to_string())?;
    let errori = leggibile(&esito.stderr);
    esito.status.success().then_some(()).ok_or_else(|| errori.lines().last().unwrap_or("That did not work.").to_string())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argomenti, _| {
            if argomenti.iter().any(|a| a == orario::RICHIESTA) {
                orario::parte(app);
            } else if let Some(f) = finestra(app) {
                let _ = f.unminimize();
                let _ = f.set_focus();
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Stato::default())
        .invoke_handler(tauri::generate_handler![avvia, installa_wsl, installa_pezzi])
        .setup(|app| {
            let (io, stato) = (app.handle(), app.state::<Stato>());
            let richiesta = std::env::args().any(|a| a == orario::RICHIESTA);
            let da_orario = !appena_aggiornata(io) && richiesta;
            stato.da_fare.store(richiesta, SeqCst);
            stato.da_orario.store(da_orario, SeqCst);
            aggiorna::ogni_ora(io.clone());
            let f = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("MoveMyBox")
                .inner_size(1280.0, 820.0)
                .min_inner_size(420.0, 560.0)
                // Su uno schermo più piccolo si adatta, senza finire sotto la barra di Windows.
                .prevent_overflow()
                .center()
                // All'ora di una copia resta ridotta: non deve coprire ciò che si sta facendo.
                .visible(!da_orario)
                .focused(!da_orario)
                // Solo le nostre due pagine: questa finestra non è un browser.
                .on_navigation(|u| del_motore(u) || u.host_str() == Some("tauri.localhost") || u.scheme() == "tauri")
                .build()?;
            if da_orario {
                f.minimize()?;
                f.show()?; // ridotta, ma presente nella barra delle applicazioni
            }
            Ok(())
        })
        .on_window_event(|f, evento| {
            let WindowEvent::CloseRequested { api, .. } = evento else { return };
            let app = f.app_handle();
            // Con un lavoro in corso decide la pagina, che sa dire cosa succede a fermarlo.
            if app.state::<Stato>().lavora.load(SeqCst) {
                api.prevent_close();
                if let Some(f) = finestra(app) {
                    let _ = f.unminimize();
                    let _ = f.eval("dispatchEvent(new Event('chiusura'))");
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("MoveMyBox does not start");
}

#[cfg(test)]
mod prove {
    use super::*;

    #[test]
    fn la_distribuzione_e_la_prima_che_non_sia_di_docker() {
        assert_eq!(sceglie_distro("Ubuntu-22.04\ndocker-desktop\n").as_deref(), Some("Ubuntu-22.04"));
        assert_eq!(sceglie_distro("docker-desktop\ndocker-desktop-data\nDebian\n").as_deref(), Some("Debian"));
        assert_eq!(sceglie_distro("docker-desktop\n"), None);
        assert_eq!(sceglie_distro(""), None);
    }

    #[test]
    fn il_testo_di_wsl_si_legge_nelle_due_codifiche() {
        let utf16: Vec<u8> = "Ubuntu\r\n".encode_utf16().flat_map(u16::to_le_bytes).collect();
        assert_eq!(leggibile(&utf16), "Ubuntu");
        assert_eq!(leggibile("Città\r\n".as_bytes()), "Città");
    }

    #[test]
    fn windows_accetta_di_restare_sveglio() {
        assert!(resta_sveglio(true));
        assert!(resta_sveglio(false));
    }

    #[test]
    fn si_apre_solo_il_motore() {
        let nostro = |u: &str| del_motore(&Url::parse(u).unwrap());
        assert!(nostro("http://127.0.0.1:8750/entra/abc"));
        assert!(!nostro("http://127.0.0.1/entra/abc"));
        assert!(!nostro("https://example.com:8750/"));
        assert!(!nostro("http://127.0.0.1.example.com:8750/"));
    }
}
