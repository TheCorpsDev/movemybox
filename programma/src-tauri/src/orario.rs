//! Le copie programmate. L'orario lo tiene l'Utilità di pianificazione di Windows, che a
//! quell'ora lancia questo programma con `--programmata`. Se è davvero il momento lo decide il
//! motore: un lancio di troppo non fa nulla.

use crate::{finestra, installata, Stato, SENZA_CONSOLE};
use serde_json::Value;
use std::{
    io::Write,
    os::windows::process::CommandExt,
    process::Command,
    sync::{atomic::Ordering::SeqCst, mpsc::channel},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Manager, UserAttentionType};
use tauri_plugin_notification::NotificationExt;

pub const RICHIESTA: &str = "--programmata";

/// Mette, cambia o toglie l'attività. Senza orario la toglie; se è già giusta non la tocca.
const ATTIVITA: &str = r#"
$ErrorActionPreference = 'Stop'
$c = Get-ScheduledTask -TaskName MoveMyBox -TaskPath '\' -ErrorAction SilentlyContinue
if (-not $env:MMB_ORA) { if ($c) { $c | Unregister-ScheduledTask -Confirm:$false }; exit 0 }
$exe = '"' + $env:MMB_EXE + '"'
$firma = "Copia della VPS con MoveMyBox: $env:MMB_GIORNO $env:MMB_ORA $env:MMB_RECUPERA"
if ($c -and $c.Description -eq $firma -and $c.Actions[0].Execute -eq $exe) { exit 0 }
if ($env:MMB_GIORNO -eq 'ogni') { $quando = New-ScheduledTaskTrigger -Daily -At $env:MMB_ORA }
else { $quando = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $env:MMB_GIORNO -At $env:MMB_ORA }
# Senza fuso: alle 13 deve restare alle 13 anche quando cambia l'ora legale.
$quando.StartBoundary = (Get-Date -Format 'yyyy-MM-dd') + 'T' + $env:MMB_ORA + ':00'
$come = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero)
$come.StartWhenAvailable = $env:MMB_RECUPERA -eq 'si'
$chi = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive
Register-ScheduledTask -TaskName MoveMyBox -Description $firma -Trigger $quando -Settings $come -Principal $chi -Action (New-ScheduledTaskAction -Execute $exe -Argument '--programmata') -Force | Out-Null
"#;

/// Il motore dice qual è l'orario: a ogni avvio e quando cambia.
pub fn imposta(app: &AppHandle, evento: &Value) {
    // L'attività lancia il programma installato: una copia avviata altrove non la tocca.
    if !installata() {
        return;
    }
    let (app, dati) = (app.clone(), variabili(evento));
    thread::spawn(move || {
        let Ok(exe) = std::env::current_exe() else { return };
        let esito = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ATTIVITA])
            .env("MMB_EXE", exe)
            .envs(dati)
            .creation_flags(SENZA_CONSOLE)
            .status();
        if !esito.is_ok_and(|e| e.success()) {
            avvisa(&app, "Le copie programmate non partiranno", "Windows non ha accettato l'orario. Apri MoveMyBox e riprova.");
        }
    });
}

fn variabili(evento: &Value) -> Vec<(&'static str, String)> {
    const GIORNI: [&str; 7] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    let giorno = if evento["ogni"] == "giorno" { Some("ogni") } else { evento["giorno"].as_u64().and_then(|g| GIORNI.get(g as usize).copied()) };
    let ora = evento["ora"].as_str().filter(|_| evento["attive"] == true && giorno.is_some()).unwrap_or("");
    vec![("MMB_ORA", ora.into()), ("MMB_GIORNO", giorno.unwrap_or("").into()), ("MMB_RECUPERA", if evento["recupera"] == true { "si" } else { "no" }.into())]
}

/// È l'ora: lo si dice al motore. Se non c'è, o se la finestra mostra quello aperto dal terminale,
/// che non ci sente, se ne apre uno nostro e glielo si dice appena risponde.
pub fn parte(app: &AppHandle) {
    let stato = app.state::<Stato>();
    let detto = stato.linea.lock().unwrap().as_mut().is_some_and(|l| writeln!(l, "programmata").and_then(|_| l.flush()).is_ok());
    if !detto {
        stato.da_fare.store(true, SeqCst);
        crate::torna_a_casa(app, None);
    }
}

/// Aperto dall'orario, e nessuno ha ancora guardato la finestra: a cose fatte si chiude da solo.
fn da_solo(app: &AppHandle) -> bool {
    app.state::<Stato>().da_orario.load(SeqCst) && finestra(app).is_some_and(|f| f.is_minimized().unwrap_or(false))
}

pub fn racconto(app: &AppHandle, esito: &str, motivo: &str) {
    match esito {
        "partita" => crate::di_alla_pagina(app, "programmata", &Value::Null),
        "riuscita" => {
            avvisa(app, "Copia della VPS fatta", "È stata riletta per intero ed è buona.");
            if da_solo(app) {
                esce(app);
            }
        }
        "fallita" => non_riuscita(app, motivo),
        "saltata" => {
            if !motivo.is_empty() {
                avvisa(app, "Copia della VPS saltata", motivo);
            }
            if da_solo(app) {
                esce(app);
            }
        }
        _ => {}
    }
}

/// Non si chiude: nella finestra c'è scritto cosa è successo.
pub fn non_riuscita(app: &AppHandle, motivo: &str) {
    avvisa(app, "La copia della VPS non è riuscita", if motivo.is_empty() { "Apri MoveMyBox per vedere cosa è successo." } else { motivo });
    if let Some(f) = finestra(app) {
        let _ = f.request_user_attention(Some(UserAttentionType::Informational));
    }
}

/// Una notifica di Windows. Se tarda non si aspetta: chi chiama ha altro da fare.
fn avvisa(app: &AppHandle, titolo: &str, testo: &str) {
    let (notifica, (fatta, aspetta)) = (app.notification().builder().title(titolo).body(testo), channel());
    thread::spawn(move || {
        let _ = notifica.show();
        let _ = fatta.send(());
    });
    let _ = aspetta.recv_timeout(Duration::from_secs(3));
}

fn esce(app: &AppHandle) {
    app.exit(0);
    thread::spawn(|| {
        thread::sleep(Duration::from_secs(5));
        std::process::exit(0);
    });
}

#[cfg(test)]
mod prove {
    use super::*;
    use serde_json::json;

    fn ora(v: Value) -> (String, String) {
        let v = variabili(&v);
        (v[0].1.clone(), v[1].1.clone())
    }

    #[test]
    fn l_orario_vale_solo_se_e_attivo_e_completo() {
        assert_eq!(ora(json!({"attive": true, "ogni": "settimana", "giorno": 6, "ora": "13:00"})), ("13:00".into(), "Sunday".into()));
        assert_eq!(ora(json!({"attive": true, "ogni": "giorno", "giorno": 2, "ora": "09:30"})), ("09:30".into(), "ogni".into()));
        assert_eq!(ora(json!({"attive": false, "ogni": "giorno", "giorno": 2, "ora": "09:30"})).0, "");
        assert_eq!(ora(json!({"attive": true, "ogni": "settimana", "giorno": 9, "ora": "09:30"})).0, "");
        assert_eq!(ora(json!({"attive": null})).0, "");
    }
}
