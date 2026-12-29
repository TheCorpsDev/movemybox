#!/usr/bin/env bash
# Da un'installazione vera della 0.3.1, con cartelle e file dai nomi italiani, a quella di adesso:
# si sposta tutto, la chiave resta la stessa e uno spostamento lasciato a metà si legge e si riprende.
# Dentro un container: sul PC non cambia nulla. Uso: laboratorio/prova-nomi.sh   (serve il tag v0.3.1)
set -Eeuo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" != dentro ]; then
  docker build -q -t movemybox-lab laboratorio > /dev/null
  T=$(mktemp -d /var/tmp/movemybox-nomi.XXXXXX); trap 'rm -rf "$T"' EXIT; chmod 755 "$T"
  git archive v0.3.1 -o "$T/v031.tar"
  docker run --rm --memory 600m -v "$PWD:/w:ro" -v "$T:/prima:ro" movemybox-lab bash -c 'useradd -m -s /bin/bash prova && exec su - prova -c "/w/laboratorio/prova-nomi.sh dentro"'
  exit
fi
ok() { echo "ok   $*"; }; no() { echo "NO   $*"; exit 1; }
trap 'no "riga $LINENO"' ERR
export PYTHONDONTWRITEBYTECODE=1
T=~/prove; mkdir -p "$T/v031"; tar -xf /prima/v031.tar -C "$T/v031"; cd /w
export HOME=$T/casa; D=$HOME/.local/share/movemybox; N=$HOME/.config/movemybox; V=$HOME/.config/vps-trasloco; C="$HOME/copie mie"
CHIAVE='chiave+finta/di=prova'

finto() { printf '#!/bin/sh\n%s\n' "$2" > "$1/restic"; cp "$1/restic" "$1/rest-server"; chmod +x "$1"/*; }
vecchia() { # una home come la lascia la 0.3.1
  rm -rf "$HOME"; mkdir -p "$V" "$C/vps"; chmod 700 "$V"; "$T/v031/install.sh" > /dev/null; echo x > "$C/vps/config"; finto "$D/strumenti" 'echo finto'
  (umask 077; echo "$CHIAVE" > "$V/chiave"); echo "$C" > "$V/cartella"; echo 5 > "$V/tieni"
  echo '{"attive": true}' > "$V/programmate.json"; echo '{"passo": "copia"}' > "$V/trasloco.json"; echo '{"usati": 7}' > "$V/spazio.json"
}
legge() { # ciò che vedono il comando e la finestra, che cercano ognuno per conto suo
  bash -c '. lib/nomi.sh; c=$(dove_conf); cat "$(trova "$c" key)" "$(trova "$c" keep)" "$(trova "$c" schedule.json)" "$(trova "$c" move.json)"; dove_copie "$c"'
  python3 -c 'import sys; sys.path.insert(0, "interfaccia"); sys.argv = ["x"]; import server as s; print(s.chiave().read_text().strip(), s.quante(), s.leggi("schedule.json"), s.leggi("move.json"), s.cartella())'
}
ATTESO=$(printf '%s\n5\n{"attive": true}\n{"passo": "copia"}\n%s\n%s 5 %s %s %s' "$CHIAVE" "$C" "$CHIAVE" "{'attive': True}" "{'passo': 'copia'}" "$C")
giusto() { [ "$(legge)" = "$ATTESO" ] || no "$1: $(legge)"; [ "$("$HOME/.local/bin/movemybox" list)" = finto ] || no "$1: il comando non va"; }
finale() {
  [ "$(ls -A "$N" | tr '\n' ' ')" = "folder keep key move.json schedule.json space.json " ] || no "$1, impostazioni: $(ls -A "$N")"
  [ "$(ls -A "$D" | tr '\n' ' ')" = "current tools versions " ] || no "$1, motore: $(ls -A "$D")"
  [ ! -e "$V" ] && [ "$(stat -c %a "$N/key" "$N" | tr '\n' ' ')" = "600 700 " ] && [ "$(cat "$N/key")" = "$CHIAVE" ] && [ "$(readlink "$HOME/.local/bin/movemybox")" = "$D/current/movemybox" ] || no "$1: non è finito"
}
intatta() { [ -s "$V/chiave" ] && [ -d "$D/strumenti" ] && [ -d "$D/versioni" ] && [ ! -e "$N" ] && [ ! -e "$D/tools" ] || no "$1: ha spostato qualcosa"; }
aspetta() { for _ in $(seq 80); do if "$@"; then return; fi; sleep 0.1; done; no "attesa finita: $*"; }

vecchia; giusto "nomi di prima"; ok "i nomi di prima si leggono ancora, dal comando e dalla finestra"
./install.sh --engine; giusto "spostata"; finale "spostata"; ./install.sh --engine; giusto "due volte"; finale "due volte"; ok "aperta la versione nuova: tutto con i nomi nuovi, stessa chiave, permessi stretti, comando nel terminale compreso"

vecchia; finto "$D/strumenti" 'touch "$HOME/partito"; sleep 2; echo finto'; "$HOME/.local/bin/movemybox" list > "$T/detto" & aspetta test -e "$HOME/partito"
./install.sh --engine; intatta "comando al lavoro"; wait; [ "$(cat "$T/detto")" = finto ]; finto "$D/strumenti" 'echo finto'; giusto "comando al lavoro"; ok "un comando della 0.3.1 al lavoro: non sposta nulla e lui finisce"
rm -rf "$T/pronta"; cp -a "$HOME" "$T/pronta"   # il motore nuovo c'è già, lo spostamento non è cominciato

passi=("mv $D/strumenti $D/tools" "rm -rf $D/versioni" "rm $D/attuale" "mv $V $N"); for n in key:chiave folder:cartella keep:tieni schedule.json:programmate.json move.json:trasloco.json space.json:spazio.json; do passi+=("mv $N/${n#*:} $N/${n%%:*}"); done
for k in $(seq 0 ${#passi[@]}); do
  rm -rf "$HOME"; cp -a "$T/pronta" "$HOME"; for p in "${passi[@]:0:k}"; do $p; done
  giusto "fermo dopo $k passi"; ./install.sh --engine; giusto "ripreso dopo $k passi"; finale "ripreso dopo $k passi"
done; ok "lasciato a metà in $((${#passi[@]} + 1)) punti diversi: chiave e copie si trovano sempre, e la volta dopo finisce"

vecchia; mkfifo "$T/vita"; "$D/attuale/movemybox" ui --programma < "$T/vita" > "$T/detto" & exec 7> "$T/vita"; aspetta grep -q '"aperta"' "$T/detto"
./install.sh --engine; intatta "finestra aperta"; exec 7>&-; wait; ./install.sh --engine; giusto "finestra chiusa"; finale "finestra chiusa"; ok "con la finestra della 0.3.1 aperta aspetta; chiusa quella, sposta"

vecchia; mkdir -p "$N"; echo altra > "$N/key"; ./install.sh --engine; [ "$(cat "$N/key") $(cat "$V/chiave")" = "altra $CHIAVE" ]; [ "$(. lib/nomi.sh; dove_conf)" = "$N" ]; ok "due chiavi diverse: nessuna si tocca, vale quella con il nome nuovo"
vecchia; mkdir -p "$N"; ./install.sh --engine; giusto "cartella vuota"; finale "cartella vuota"; ok "la cartella nuova c'era già, vuota: sposta lo stesso"
vecchia; MOVEMYBOX_CHIAVE=$V/chiave ./install.sh --engine; [ -s "$V/chiave" ]; [ ! -e "$N" ]; [ "$(MOVEMYBOX_CHIAVE=$V/chiave MOVEMYBOX_COPIE=$C "$D/current/movemybox" list)" = finto ]; ok "chi indica chiave e copie con le variabili di prima non si trova nulla spostato"

vecchia; rm "$V/cartella"; mv "$C" "$HOME/vps-copie"; ./install.sh --engine; [ "$(. lib/nomi.sh; dove_copie "$(dove_conf)")" = "$HOME/vps-copie" ]
python3 -c 'import sys; sys.path.insert(0, "interfaccia"); sys.argv = ["x"]; import server; assert server.cartella().name == "vps-copie"'; ok "le copie nella cartella predefinita di prima si trovano ancora"
"$D/current/movemybox" keep 3 > /dev/null; [ "$(cat "$N/keep")" = 3 ]; "$D/current/install.sh" --uninstall > "$T/detto"; grep -qF "copies stay in $HOME/vps-copie and their key in $N." "$T/detto"; [ ! -e "$D" ]; [ "$(cat "$N/key")" = "$CHIAVE" ]; ok "disinstallando, copie e chiave restano"

vecchia; MOVEMYBOX_KEY=$V/chiave ./movemybox keep 4 > /dev/null; [ ! -e "$V/tieni" ]; [ "$(cat "$V/keep")" = 4 ]; ok "cambiando un'impostazione, del nome di prima non resta nulla"
./install.sh --engine; finto "$D/tools" 'exit 0'; exec 6> "$C/.in-uso"; flock 6; if MOVEMYBOX_YES=yes "$D/current/movemybox" save nessuno > "$T/detto" 2>&1; then no "due salvataggi insieme"; fi; grep -q 'already running' "$T/detto"; exec 6>&-
MOVEMYBOX_SI=si "$D/current/movemybox" save nessuno > "$T/detto" 2>&1 || true; grep -q 'cannot connect' "$T/detto"; [ ! -e "$C/.in-uso" ]; ok "il blocco di un salvataggio della 0.3.1 si rispetta; se è solo rimasto lì, sparisce"

for v in "" MOVEMYBOX_YES=no MOVEMYBOX_YES=si MOVEMYBOX_SI=no; do env $v "$D/current/movemybox" save nessuno < /dev/null > "$T/detto" 2>&1 || true; if grep -q 'cannot connect' "$T/detto"; then no "non ha chiesto conferma: $v"; fi; done; ok "la conferma si salta solo con MOVEMYBOX_YES=yes, o con la variabile di prima"

export HOME=$T/altra; mkdir "$HOME"; ./install.sh > /dev/null; [ "$(ls "$HOME/.local/share/movemybox" | tr '\n' ' ')" = "current tools versions " ]
[ "$(. lib/nomi.sh; c=$(dove_conf); echo "$(trova "$c" key) $(dove_copie "$c")")" = "$HOME/.config/movemybox/key $HOME/movemybox-copies" ]; ok "chi parte da zero ha solo nomi inglesi"
echo "PROVA SUPERATA"
