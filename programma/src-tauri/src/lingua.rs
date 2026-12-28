//! Le notifiche di Windows nelle due lingue. Il resto di ciò che scrive il programma si vede nella
//! finestra, e lo traduce la pagina con `lingue.js`: qui si scrive sempre in inglese.

#[link(name = "kernel32")]
extern "system" {
    fn GetUserDefaultUILanguage() -> u16;
}

const VEDI: &str = "Open MoveMyBox to see what happened.";
const ITALIANO: [(&str, &str); 11] = [
    ("Scheduled copies will not start", "Le copie programmate non partiranno"),
    ("Windows did not accept the schedule. Open MoveMyBox and try again.", "Windows non ha accettato l'orario. Apri MoveMyBox e riprova."),
    ("VPS copy done", "Copia della VPS fatta"),
    ("It was read back in full and it is good.", "È stata riletta per intero ed è buona."),
    ("VPS copy skipped", "Copia della VPS saltata"),
    ("The PC was off at that time.", "A quell'ora il PC era spento."),
    ("Another job was already running.", "C'era già un altro lavoro in corso."),
    ("The VPS copy failed", "La copia della VPS non è riuscita"),
    ("the save failed. If the services were off, the VPS starts them again by itself.", "Se i servizi erano spenti, la VPS li riaccende da sola."),
    ("The engine in WSL did not start. Open MoveMyBox to see what is missing.", "Il motore in WSL non è partito. Apri MoveMyBox per vedere cosa manca."),
    (VEDI, "Apri MoveMyBox per vedere cosa è successo."),
];

/// La stessa lingua che vede la pagina: WebView2 la prende da qui.
fn windows_in_italiano() -> bool {
    const ITALIANO: u16 = 0x10;
    (unsafe { GetUserDefaultUILanguage() }) & 0x3ff == ITALIANO
}

fn in_italiano(testo: &str) -> Option<&'static str> {
    ITALIANO.iter().find(|(inglese, _)| *inglese == testo).map(|(_, italiano)| *italiano)
}

/// Il motivo di un guasto può essere una frase qualsiasi del motore: senza traduzione si rimanda alla finestra.
pub fn traduci(testo: &str) -> String {
    maiuscola(if windows_in_italiano() { in_italiano(testo).or_else(|| in_italiano(VEDI)).unwrap_or(testo) } else { testo })
}

/// Il motore scrive «ERROR: the save…»: da sola, la frase comincia con la maiuscola.
fn maiuscola(testo: &str) -> String {
    let mut lettere = testo.chars();
    lettere.next().map(|prima| prima.to_uppercase().chain(lettere).collect()).unwrap_or_default()
}

#[cfg(test)]
mod prove {
    use super::*;

    #[test]
    fn ogni_notifica_ha_la_sua_traduzione() {
        assert_eq!(in_italiano("VPS copy done"), Some("Copia della VPS fatta"));
        assert_eq!(in_italiano("cannot connect to vps."), None);
        assert!(in_italiano(VEDI).is_some());
    }

    #[test]
    fn il_motivo_comincia_con_la_maiuscola() {
        assert_eq!(maiuscola("the save failed."), "The save failed.");
        assert_eq!(maiuscola("È stata riletta."), "È stata riletta.");
        assert_eq!(maiuscola(""), "");
    }
}
