#!/usr/bin/env bash
# La versione da terminale e l'avvio del programma per Windows, in un Ubuntu vuoto
# dentro un container: sul PC non cambia nulla. Circa 20 secondi, scarica gli strumenti.
# Uso dal PC: laboratorio/prova-installazione.sh
set -Eeuo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" != dentro ]; then
  programma/compila.sh comandi > /dev/null
  exec docker run --rm --memory 600m -v "$PWD:/w:ro" movemybox-lab bash -c 'useradd -m -s /bin/bash prova && exec su - prova -c "/w/laboratorio/prova-installazione.sh dentro"'
fi
ok() { echo "ok   $*"; }; no() { echo "NO   $*"; exit 1; }
trap 'no "riga $LINENO"' ERR
D=~/.local/share/movemybox; C=~/.local/bin/movemybox; cd ~

tar -xzf /w/dist/movemybox-comandi.tar.gz; movemybox/install.sh > uscita; grep -q 'new terminal' uscita; ok "installata dal pacchetto, senza privilegi"
rm -rf movemybox; bash -lc 'movemybox' | grep -q '^Usage: movemybox'; ok "il comando va in un terminale nuovo, anche tolta la cartella scaricata"
{ "$C" list 2>&1 || true; } | grep -q "run 'movemybox setup' first" || no "senza chiave non lo spiega"
"$C" setup > uscita 2>&1; grep -q '^Ready' uscita; [ -x "$D/strumenti/restic" ]; "$C" list > /dev/null; "$C" elenco > /dev/null; ok "strumenti scaricati nella cartella comune, chiave creata"
prima=$(sha256sum < ~/.config/vps-trasloco/chiave)

# Il programma per Windows: stesso script, stessi byte in coda, linea aperta.
tar -C /w -czf motore.tar.gz --exclude=__pycache__ movemybox install.sh versione lib interfaccia
mkfifo linea; bash -s < linea > racconto 2> guasto & exec 7> linea
{ cat /w/programma/src-tauri/src/avvio.sh; echo "parte $(stat -c %s motore.tar.gz) 8790"; cat motore.tar.gz; } >&7
for _ in $(seq 50); do grep -q aperta racconto && break; sleep 0.1; done
grep -q '"altrui": false' racconto || no "motore non partito: $(cat guasto)"; [ "$(find "$D/versioni" -mindepth 1 -maxdepth 1 | wc -l)" = 1 ]; ok "il programma usa lo stesso motore, senza doppioni"
U=$(grep -o 'http://[^/]*' racconto); T=$(grep -o 'entra/[^"]*' racconto | cut -d/ -f2); api() { curl -s -H "X-MoveMyBox: $T" -H "Origin: $U" "${@:2}" "$U/api/$1"; }
api stato | python3 -c 'import json,sys; s=json.load(sys.stdin); assert s["programma"] and s["strumenti"] and s["comando"] is True and s["windows"] is False, s'
api comando -d '{"attivo":false}' > /dev/null; [ ! -e "$C" ]; api comando -d '{"attivo":true}' > /dev/null; [ -L "$C" ]; ok "comando nel terminale tolto e rimesso dalla finestra"
[ "$(bash -s < <(cat /w/programma/src-tauri/src/avvio.sh; echo "parte $(stat -c %s motore.tar.gz) 8790"; cat motore.tar.gz) | grep -c '"altrui": true')" = 1 ]; ok "aperto due volte: la seconda trova la prima"
exec 7>&-; for _ in $(seq 30); do pgrep -f server.py > /dev/null || break; sleep 0.1; done; if pgrep -f server.py > /dev/null; then no "il motore è rimasto acceso"; fi; ok "caduta la linea, il motore si chiude"

mkdir -p finto; PATH_VUOTO=$PWD/finto; for c in bash id getent awk mktemp head tar gzip python3 ssh openssl flock setsid sha256sum; do ln -s "$(command -v $c)" finto/; done
{ cat /w/programma/src-tauri/src/avvio.sh; echo "parte 20 8790"; echo 'touch ~/pericolo #####'; echo 'touch ~/pericolo'; } | PATH=$PATH_VUOTO bash -s > racconto
grep -q '"tipo":"pezzi","cosa":"curl bunzip2"' racconto || no "$(cat racconto)"; [ ! -e ~/pericolo ]; ok "dice cosa manca e non esegue ciò che segue"

for v in a b c d; do rm -rf altra; mkdir altra; tar -xzf motore.tar.gz -C altra; echo "# $v" >> altra/movemybox; altra/install.sh > /dev/null; done
[ "$(find "$D/versioni" -mindepth 1 -maxdepth 1 | wc -l)" = 3 ]; tail -1 "$(readlink -f "$C")" | grep -q '# d'; "$C" list > /dev/null; ok "aggiornamento: vale l'ultima, restano tre versioni, strumenti conservati"
"$D/attuale/install.sh" --remove-command; echo mio > "$C"; if altra/install.sh > /dev/null 2>&1; then no "ha coperto un comando altrui"; fi; [ "$(cat "$C")" = mio ]; altra/install.sh --uninstall > /dev/null; [ "$(cat "$C")" = mio ]; ok "un comando di altri con lo stesso nome non si tocca"
[ ! -e "$D" ]; [ "$(sha256sum < ~/.config/vps-trasloco/chiave)" = "$prima" ]; [ -s ~/vps-copie/vps/config ]; ok "rimosso tutto, copie e chiave intatte"
echo "PROVA SUPERATA"
