#!/usr/bin/env bash
# Installa dist/MoveMyBox-installa.exe su questo Windows, lo apre, lo disinstalla.
# Usa le copie vere, ma le guarda soltanto. Si rifiuta se MoveMyBox è già installato.
# Alla fine controlla che copie e chiave siano rimaste identiche. Circa 40 secondi.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
DATI=${XDG_DATA_HOME:-$HOME/.local/share}/movemybox
source programma/windows.sh
no() { echo "NO   $*"; exit 1; }
trap 'no "riga $LINENO"' ERR
app=$casa_wsl/AppData/Local/MoveMyBox
menu="$casa_wsl/AppData/Roaming/Microsoft/Windows/Start Menu/Programs"
[ ! -e "$app" ] && [ ! -e "$DATI" ] || no "MoveMyBox è già installato: non provo sopra il tuo."
COPIE=$(cat ~/.config/vps-trasloco/cartella 2>/dev/null || echo ~/vps-copie)
impronta() { { find "$COPIE" -printf '%p %s %T@ %m\n' | grep -v '/locks\b' | sort; stat -c '%s %Y %a' ~/.config/vps-trasloco/chiave; } | sha256sum; }
prima=$(impronta)
via() { rm -f "$base/installa.exe"; if [ -x "$DATI/attuale/install.sh" ]; then "$DATI/attuale/install.sh" --uninstall > /dev/null; fi; }
trap via EXIT
cp dist/MoveMyBox-installa.exe "$base/installa.exe"

fuori "\"$lavori\\installa.exe\" /S"
[ -f "$app/movemybox.exe" ]; find "$menu" -iname 'MoveMyBox.lnk' | grep -q .
echo "ok   installato senza permessi di amministratore, con l'icona nel menu Start ($(du -sm "$app" | cut -f1) MB)"
MODO=installer programma/prova.sh "$casa\\AppData\\Local\\MoveMyBox\\movemybox.exe" || no "vedi sopra"
fuori "\"$casa\\AppData\\Local\\MoveMyBox\\uninstall.exe\" /S"
# Il disinstallatore continua da solo dopo essere tornato: le icone le toglie per ultime.
resti() { find "$app" "$menu" "$casa_wsl/Desktop" -maxdepth 1 \( -iname 'MoveMyBox.lnk' -o -name movemybox.exe \) 2> /dev/null; }
for _ in $(seq 40); do [ -n "$(resti)" ] || break; sleep 0.5; done
[ -z "$(resti)" ] || no "resti: $(resti)"
orario=1; for _ in $(seq 20); do orario=$(ps1 "(Get-ScheduledTask MoveMyBox -EA SilentlyContinue | measure).Count" | tr -d '\r'); [ "$orario" != 0 ] || break; sleep 0.5; done
[ "$orario" = 0 ] || no "l'orario delle copie è rimasto in Windows"
echo "ok   disinstallato, icone e orario compresi"
via; [ ! -e "$DATI" ]; [ "$(impronta)" = "$prima" ] || no "copie o chiave cambiate"
echo "ok   copie e chiave identiche a prima"
