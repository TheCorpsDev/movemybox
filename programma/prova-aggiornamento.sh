#!/usr/bin/env bash
# Una versione più vecchia, installata su questo Windows, si aggiorna a quella in dist/ premendo
# «Aggiorna»: scarica, controlla la firma, installa, si riapre. Prima prova che un file con la firma
# sbagliata venga rifiutato. Non esce su Internet: la versione nuova la dà un server di qui.
# Compila la versione vecchia: circa 3 minuti. Si rifiuta se MoveMyBox è già installato.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
DATI=${XDG_DATA_HOME:-$HOME/.local/share}/movemybox; PORTA=8799
source programma/windows.sh
no() { echo "NO   $*"; exit 1; }; trap 'no "riga $LINENO"' ERR
app=$casa_wsl/AppData/Local/MoveMyBox; versione=$(cat versione)
[ -e "$app" ] && no "MoveMyBox è già installato: non provo sopra il tuo."
[ ! -e "$DATI" ] || no "MoveMyBox è già installato in Ubuntu."
[ -s dist/latest.json ] || no "manca dist/latest.json: lancia prima programma/compila.sh"
firma=$base/src-tauri/target/release/bundle/nsis/MoveMyBox_${versione}_x64-setup.exe.sig
cmp -s dist/MoveMyBox-setup.exe "${firma%.sig}" || no "dist/ non è l'ultima compilazione."

# La vecchia: stesso programma, numero più basso e indirizzo di questo server.
cat > "$base/vecchia.json" <<Y
{ "version": "0.0.9", "plugins": { "updater": { "dangerousInsecureTransportProtocol": true, "endpoints": ["http://127.0.0.1:$PORTA/latest.json"] } } }
Y
cp "$base/src-tauri/target/release/movemybox.exe" "$base/quella-vera.exe"
ps1 "$prepara_rust; npx tauri build --config vecchia.json *> '$lavori\\vecchia.log'; exit \$LASTEXITCODE" || { tail -20 "$base/vecchia.log"; exit 1; }
cp "$base/src-tauri/target/release/bundle/nsis/MoveMyBox_0.0.9_x64-setup.exe" "$base/installa.exe"
mv "$base/quella-vera.exe" "$base/src-tauri/target/release/movemybox.exe"
echo "ok   preparata la versione vecchia"

servita=$(mktemp -d); PID=""
via() { [ -z "$PID" ] || kill "$PID" 2> /dev/null; rm -rf "$servita" "$base"/{installa.exe,vecchia.json,vecchia.log}; for i in current attuale; do [ ! -x "$DATI/$i/install.sh" ] || "$DATI/$i/install.sh" --uninstall > /dev/null; done; }
trap via EXIT
cp dist/MoveMyBox-setup.exe "$servita/buona.exe"; { cat dist/MoveMyBox-setup.exe; echo x; } > "$servita/guasta.exe"
for q in buona guasta; do python3 programma/latest-json.py "$versione" "$firma" "http://127.0.0.1:$PORTA/$q.exe" > "$servita/$q.json"; done
cp "$servita/guasta.json" "$servita/latest.json"
(cd "$servita" && exec python3 -m http.server $PORTA --bind 127.0.0.1 > /dev/null 2>&1) & PID=$!
fuori "\"$lavori\\installa.exe\" /S"
SERVITA=$servita VERSIONE=$versione MODO=aggiornamento programma/prova.sh "$casa\\AppData\\Local\\MoveMyBox\\movemybox.exe" || no "vedi sopra"
fuori "\"$casa\\AppData\\Local\\MoveMyBox\\uninstall.exe\" /S"
for _ in $(seq 40); do [ -e "$app/movemybox.exe" ] || break; sleep 0.5; done; [ ! -e "$app/movemybox.exe" ]
echo "ok   disinstallato"
