#!/usr/bin/env bash
# Copie e VPS lasciate dalla 0.3.1, quando nomi ed etichette erano italiani, con il motore di adesso:
# riaccende, sfoltisce, ripristina e verifica come se fossero sue. Circa 10 minuti.
# Uso dal PC: laboratorio/prova-versioni.sh   (serve il tag v0.3.1)
set -Eeuo pipefail
cd "$(dirname "$0")/.."
L=laboratorio/lab.sh; D=laboratorio/dati; C=movemybox-lab; V=ubuntu@127.0.0.1
passo() { printf '\n### %s (%s s)\n' "$*" "$SECONDS"; }
ok() { echo "ok   $*"; }; no() { echo "NO   $*"; tail -20 "$D/prova.log"; exit 1; }
trap 'echo "PROVA FALLITA al secondo $SECONDS, riga $LINENO"; tail -15 "$D/prova.log"' ERR
prima() { $L prima "$@" >> "$D/prova.log" 2>&1; }
adesso() { $L movemybox "$@" >> "$D/prova.log" 2>&1; }
stato() { $L dentro "$1" 'systemctl is-active docker cron finto-aggiornatore finto-backup.timer | sort -u | xargs' 2> /dev/null || true; }
etichette() { $L movemybox 2201 list --json | python3 -c 'import json,sys; print(*("+".join(c["tags"]) for c in sorted(json.load(sys.stdin), key=lambda c: c["time"])))'; }
codice() { $L movemybox 2201 list --json | python3 -c 'import json,sys; print(sorted(json.load(sys.stdin), key=lambda c: c["time"])['"$1"']["short_id"])'; }
container() { $L movemybox 2201 info "$1" | sed -n 's/^container=//p'; }
$L spegni-tutto; rm -rf "$D"/{copie,key,keep,folder,prima} "$D"/{vecchia,nuova}.*
mkdir -p "$D/prima"; git archive v0.3.1 | tar -xf - -C "$D/prima"
$L dentro 2201 true 2> /dev/null || true
$L guardia & trap 'kill %1 2> /dev/null || true' EXIT

passo "VPS vecchia"; $L vecchia > "$D/prova.log" 2>&1
passo "copia della 0.3.1, che lascia i servizi spenti"; prima 2201 setup; prima 2201 save $V --leave-off
[ "$(etichette)" = "trasloco+buona" ] || no "etichette: $(etichette)"; [ "$(stato 2201)" = inactive ] || no "servizi: $(stato 2201)"; $L dentro 2201 'test -e /etc/vps-trasloco/ripristino'
if adesso 2201 save $V; then no "copia una VPS che la 0.3.1 tiene spenta"; fi; grep -q 'is keeping the services' "$D/prova.log"; ok "il motore di adesso sa che è tenuta spenta"
adesso 2201 start $V; sleep 3; [ "$(stato 2201)" = active ] || no "servizi: $(stato 2201)"; [ -z "$($L dentro 2201 'find /etc/systemd/system -name vps-trasloco.conf')" ]; ok "e la riaccende"
VECCHIA=$(codice 0); N=$(container "$VECCHIA"); [ "$N" -gt 0 ]; ok "legge la scheda della copia della 0.3.1: $N container accesi"

passo "salvataggio della 0.3.1 ucciso a servizi spenti, e subito uno di adesso"
docker exec -d $C sh -c "bash /w/laboratorio/lab.sh prima 2201 save $V > /w/$D/ucciso.log 2>&1"
for _ in $(seq 240); do ! grep -q '^Stopped' "$D/ucciso.log" 2> /dev/null || break; sleep 0.5; done
$L dentro 2201 'pkill -9 -f salva.sh; pkill -9 restic' || true; for _ in $(seq 60); do ! grep -q 'save failed' "$D/ucciso.log" || break; sleep 0.5; done
$L dentro 2201 'systemctl is-active -q vps-trasloco-riaccendi.timer' || no "il timer della 0.3.1 non c'è: la prova non dimostra nulla"
adesso 2201 keep 2; adesso 2201 save $V; [ "$(stato 2201)" = active ] || no "servizi: $(stato 2201)"
[ -z "$($L dentro 2201 'systemctl list-timers --all --no-legend | grep -E "vps-trasloco|movemybox"' || true)" ] || no "timer rimasti"
[ -z "$($L dentro 2201 'ls -d /var/lib/vps-trasloco /var/tmp/vps-trasloco-cache.* /var/tmp/movemybox* 2> /dev/null' || true)" ] || no "resti sulla VPS"
[ "$(etichette)" = "trasloco+buona movemybox+good" ] || no "etichette: $(etichette)"; [ "$(container "$(codice 1)")" = "$N" ] || no "container nella copia nuova: $(container "$(codice 1)") invece di $N"
ok "riaccesi i servizi rimasti spenti, copia completa; le due copie buone restano, quelle a metà no"
$L spegni vecchia

passo "VPS nuova, con un ripristino della 0.3.1 lasciato a metà"; $L nuova > /dev/null 2>&1; $L emergenza > /dev/null
$L dentro 2203 'set -e; p=$(lsblk -nrpo NAME,LABEL | awk "\$2==\"cloudimg-rootfs\"{print \$1}"); mount "$p" /mnt; mkdir -p /mnt/etc/vps-trasloco/rete-nuova
  mv /mnt/etc/netplan/*.yaml /mnt/etc/vps-trasloco/rete-nuova/; echo "network: {version: 2}" > /mnt/etc/netplan/sbagliata.yaml; umount /mnt'
$L movemybox 2203 restore 127.0.0.1 --copy "$VECCHIA" 2>&1 | tee -a "$D/prova.log" | grep -E 'interrupted|complete'
$L spegni emergenza; $L avvia-nuova > /dev/null; ok "ripristinata la copia della 0.3.1, con la rete messa da parte allora"
[ "$(stato 2202)" = inactive ] || no "servizi: $(stato 2202)"; $L dentro 2202 'test -e /etc/movemybox/complete && test ! -e /etc/vps-trasloco'
adesso 2202 start $V; $L movemybox 2202 verify $V "$VECCHIA" 2>&1 | tee -a "$D/prova.log" | tail -4; grep -q 'Everything matches' "$D/prova.log" || no "non corrisponde"; $L spegni nuova

passo "tenendone una sola"; $L avvia-vecchia > /dev/null; adesso 2201 keep 1; adesso 2201 save $V; [ "$(etichette)" = "movemybox+good" ] || no "etichette: $(etichette)"; adesso 2201 check; ok "conta insieme vecchie e nuove: resta l'ultima, l'archivio è integro"
$L spegni vecchia; rm -rf "$D/prima"; passo "PROVA SUPERATA"
