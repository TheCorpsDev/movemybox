#!/usr/bin/env bash
# Copie programmate e trasloco, su una VPS finta: il permesso vale solo per quel
# comando; «lascia spenta» regge a un riavvio e si annulla se il PC sparisce.
# Circa 10 minuti. Uso dal PC: laboratorio/prova-programmata.sh [CARTELLA_SU_UN_ALTRO_DISCO]
set -Eeuo pipefail
cd "$(dirname "$0")/.."
L=laboratorio/lab.sh; D=laboratorio/dati; C=movemybox-lab; V=ubuntu@127.0.0.1
[ -z "${1:-}" ] || export LAB_COPIE=$1
passo() { printf '\n### %s (%s s)\n' "$*" "$SECONDS"; }
ok() { echo "ok   $*"; }; no() { echo "NO   $*"; tail -20 "$D/prova.log"; exit 1; }
trap 'echo "PROVA FALLITA al secondo $SECONDS, riga $LINENO"; tail -15 "$D/prova.log"' ERR
m() { $L movemybox 2201 "$@" >> "$D/prova.log" 2>&1; }
io() { $L dentro 2201 "sudo -u ubuntu $*"; }         # come l'utente della VPS, senza password
stato() { $L dentro 2201 'systemctl is-active docker cron finto-aggiornatore finto-backup.timer | sort -u | xargs' 2> /dev/null || true; }
accesi_entro() { for i in $(seq "$1"); do [ "$(stato)" != active ] || { ok "servizi riaccesi dopo $i secondi"; return; }; sleep 1; done; no "servizi ancora: $(stato)"; }
$L spegni-tutto; rm -rf "$D"/{copie,key,keep,folder} "$D"/{vecchia,nuova}.*; [ -z "${1:-}" ] || rm -rf "$1/Copie VPS"
$L dentro 2201 true 2> /dev/null || true
$L guardia & trap 'kill %1 2> /dev/null || true' EXIT

passo "VPS vecchia"; $L vecchia > "$D/prova.log" 2>&1; m setup
if m save $V --scheduled; then no "parte senza permesso"; fi; grep -q "has not authorized" "$D/prova.log"; ok "senza permesso non parte"
passo "permesso"; m authorize $V
$L dentro 2201 'echo ubuntu:segreta | chpasswd; rm -f /etc/sudoers.d/90-cloud-init-users; usermod -aG sudo ubuntu'
A=/usr/local/lib/movemybox/scheduled-copy
io sudo -n true 2> /dev/null && no "sudo passa senza password"; ok "sudo chiede ancora la password per tutto il resto"
io sudo -n $A qualcosa < /dev/null 2> /dev/null && no "accetta argomenti"
io "sh -c 'echo x >> $A'" 2> /dev/null && no "l'utente può cambiare il comando"
io "cat /usr/local/lib/movemybox/fingerprint" > /dev/null 2>&1 && no "l'impronta si legge"
rifiuta() { local r; r=$(printf "$1" | docker exec -i $C bash /w/laboratorio/lab.sh dentro 2201 "sudo -u ubuntu sudo -n $A" 2>&1) && no "accettato: $1"; grep -q "$2" <<< "$r" || no "motivo diverso: $r"; }
U=rest:http://trasloco:$(printf 'a%.0s' $(seq 48))@127.0.0.1:4000/vps/
rifiuta 'RESTIC_REPOSITORY=rest:http://altrove.example/vps/\nRESTIC_PASSWORD=x\n' "invalid destination"
rifiuta "RESTIC_REPOSITORY=$U\nRESTIC_PASSWORD=altra\n" "the key is not the one"
rifiuta 'echo ciao\n' "empty request"
rifiuta "RESTIC_REPOSITORY=$U\nFERMO_MAX=999\n" "invalid downtime limit"
[ "$(stato)" = active ]; ok "rifiutati argomenti, destinazioni e chiavi estranee"

passo "tre copie programmate, tenendone due"; m keep 2
for _ in 1 2 3; do m save $V --scheduled; done
grep -E 'Services were off for|Containers running again' "$D/prova.log" | tail -2
[ "$($L movemybox 2201 list --json | python3 -c 'import json,sys; s=json.load(sys.stdin); print(len(s), sum("good" in c["tags"] for c in s))')" = "2 2" ] || no "copie rimaste: $($L movemybox 2201 list)"
m check; ok "restano due copie buone, l'archivio è integro"

passo "trasloco, ma il PC sparisce dopo la copia finale"
$L dentro 2201 'echo "ubuntu ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/90-prova'
docker exec -d -e SU_DISCO="${1:+si}" $C sh -c "bash /w/laboratorio/lab.sh movemybox 2201 save $V --leave-off > /w/$D/sparito.log 2>&1"
for _ in $(seq 300); do ! grep -q 'waiting for the PC to read' "$D/sparito.log" 2> /dev/null || break; sleep 0.5; done
docker exec $C pkill -9 -f '/w/movemybox|control.*ssh|ControlPath|rest-server' || true
[ "$(stato)" = inactive ] || no "servizi non fermi: $(stato)"; ok "servizi fermi, PC sparito"; accesi_entro 215

passo "trasloco vero"; $L dentro 2201 'rm -rf /var/tmp/movemybox*'
$L movemybox 2201 save $V --leave-off 2>&1 | tee -a "$D/prova.log" | grep -E 'no errors|is ready|left off|go back'
[ "$(stato)" = inactive ] || no "servizi accesi: $(stato)"; $L spegni vecchia; $L avvia-vecchia > /dev/null; sleep 8
[ "$(stato)" = inactive ] || no "dopo il riavvio: $(stato)"; [ -z "$($L dentro 2201 'systemctl list-timers --all --no-legend | grep movemybox' || true)" ]; ok "spenti anche dopo un riavvio"
io test -e /etc/movemybox/services-off || no "l'utente non può vedere che è tenuta spenta"
if m save $V --scheduled; then no "copia una VPS che tiene spenta"; fi; grep -q 'is keeping the services' "$D/prova.log"; ok "da spenta non si fa copiare"
m start $V --address 127.0.0.1; accesi_entro 60
$L movemybox 2201 verify $V --address 127.0.0.1 | tail -4
m authorize $V --remove; $L dentro 2201 'test ! -e /etc/sudoers.d/movemybox && test ! -e /usr/local/lib/movemybox'; ok "permesso tolto, non resta nulla"
$L spegni vecchia; passo "PROVA SUPERATA"
