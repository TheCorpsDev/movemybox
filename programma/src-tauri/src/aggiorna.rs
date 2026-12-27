//! Gli aggiornamenti: il programma chiede a GitHub se c'è una versione nuova e la installa solo
//! quando lo dice l'utente. Il file scaricato deve portare la firma di chi pubblica: la chiave
//! pubblica è in `tauri.conf.json`.

use crate::{di_alla_pagina, installata, Stato};
use serde_json::{json, Value};
use std::{sync::atomic::Ordering::SeqCst, thread, time::Duration};
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

/// Mentre è aperto, ogni ora.
pub fn ogni_ora(app: AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(3600));
        if !app.state::<Stato>().lavora.load(SeqCst) {
            chiede(&app, false);
        }
    });
}

/// La pagina chiede di cercare o di installare: la risposta le torna come evento.
pub fn chiede(app: &AppHandle, installa: bool) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let stato = app.state::<Stato>();
        if stato.aggiorna.swap(true, SeqCst) {
            return; // sta già cercando o scaricando
        }
        racconta(&app, json!({ "stato": "cerco" }));
        let finale = match trova(&app).await {
            Ok(None) => json!({ "stato": "aggiornato" }),
            Ok(Some(_)) if !installata() => json!({ "stato": "copia" }),
            Ok(Some(nuova)) if installa => json!({ "stato": "errore", "testo": prendi(&app, &nuova).await }),
            Ok(Some(nuova)) => json!({ "stato": "pronta", "versione": nuova.version }),
            Err(_) => json!({ "stato": "errore", "testo": "Non riesco a controllare: serve la connessione a Internet." }),
        };
        stato.aggiorna.store(false, SeqCst);
        racconta(&app, finale);
    });
}

fn racconta(app: &AppHandle, come: Value) {
    di_alla_pagina(app, "aggiornamento", &come);
}

async fn trova(app: &AppHandle) -> Result<Option<Update>, Error> {
    let chiude = app.clone();
    let trovata = app
        .updater_builder()
        .timeout(Duration::from_secs(120))
        // L'installer chiude il programma: prima si lascia andare il motore.
        .on_before_exit(move || {
            chiude.state::<Stato>().linea.lock().unwrap().take();
            chiude.cleanup_before_exit();
        })
        .build()?
        .check()
        .await;
    match trovata {
        // Su GitHub non c'è ancora niente di pubblicato.
        Err(Error::ReleaseNotFound) => Ok(None),
        altro => altro,
    }
}

/// Scarica, controlla la firma e avvia l'installer, che chiude il programma e lo riapre
/// aggiornato. Torna solo se qualcosa è andato storto, e dice cosa.
async fn prendi(app: &AppHandle, nuova: &Update) -> String {
    let (mut presi, mut detto) = (0, 0);
    let scaricata = nuova
        .download(
            |pezzo, totale| {
                presi += pezzo as u64;
                let percento = totale.filter(|t| *t > 0).map_or(0, |t| presi * 100 / t);
                if percento >= detto + 5 {
                    detto = percento;
                    racconta(app, json!({ "stato": "scarico", "versione": nuova.version, "percento": percento }));
                }
            },
            || {},
        )
        .await;
    match scaricata {
        // Nel frattempo può essere partita una copia programmata.
        Ok(_) if app.state::<Stato>().lavora.load(SeqCst) => "Nel frattempo è partita una copia: aggiorna quando ha finito.".into(),
        Ok(byte) => nuova.install(byte).err().map_or(String::new(), |e| format!("Non sono riuscito ad aggiornare: {e}")),
        Err(e) => format!("Non sono riuscito a scaricare la versione nuova: {e}"),
    }
}
