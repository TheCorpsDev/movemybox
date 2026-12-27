#!/usr/bin/env bash
# Tutto il giro dall'interfaccia, in un browser vero, contro VPS finte che
# chiedono password e impronte SSH come quelle vere. Circa 9 minuti.
# Uso dal PC: laboratorio/prova-interfaccia.sh
set -Eeuo pipefail
cd "$(dirname "$0")/.."
L=laboratorio/lab.sh; D=laboratorio/dati; C=movemybox-lab; PW=1.65.2
passo() { printf '\n### %s (%s s)\n' "$*" "$SECONDS"; }
trap 'echo "PROVA FALLITA al secondo $SECONDS"' ERR
browser() { # gira accanto al laboratorio: vede solo ciò che vedrebbe il PC
  docker run --rm --network "container:$C" --memory 900m -v "$PWD/laboratorio:/l:ro" -v "$PWD/$D:/d" -w /l \
    "mcr.microsoft.com/playwright:v$PW-noble" node prova-interfaccia.js "$@"
}
interfaccia() {
  docker exec -d -e MOVEMYBOX_SENZA_BROWSER=si -e XDG_RUNTIME_DIR=/tmp -e MOVEMYBOX_COPIE=/w/$D/copie -e MOVEMYBOX_CHIAVE=/w/$D/chiave \
    -e MOVEMYBOX_CONFIG_SSH=/w/$D/ssh -e MOVEMYBOX_SSH_OPZIONI="-F /w/$D/ssh" -e PYTHONDONTWRITEBYTECODE=1 "$C" \
    sh -c "exec ./movemybox interfaccia > $D/interfaccia.log 2>&1"
  for _ in $(seq 50); do grep -q 'http://' "$D/interfaccia.log" 2>/dev/null && return; sleep 0.2; done; cat "$D/interfaccia.log"; return 1
}
$L spegni-tutto; rm -rf "$D"/{copie,chiave,note,interfaccia.log,tieni,cartella,programmate.json,trasloco.json} "$D"/{vecchia,nuova}.*
if [ ! -d "$D/playwright" ]; then
  mkdir -p "$D/playwright"; curl -fsSL "https://registry.npmjs.org/playwright-core/-/playwright-core-$PW.tgz" | tar -xz -C "$D/playwright" --strip-components 1
fi
$L dentro 2201 true 2>/dev/null || true
$L guardia & trap 'kill %1 2>/dev/null || true' EXIT
# «emergenza» e «nuova» sono la stessa macchina allo stesso indirizzo, prima e
# dopo il riavvio: per SSH devono avere lo stesso nome, con chiavi diverse.
cat > "$D/ssh" <<Y
Host vecchia
  Port 2201
  User ubuntu
Host nuova
  Port 2202
  User ubuntu
  HostKeyAlias vps-nuova
Host emergenza
  Port 2203
  HostKeyAlias vps-nuova
  PubkeyAuthentication no
Host *
  HostName 127.0.0.1
  IdentityFile /w/$D/id
  UserKnownHostsFile /w/$D/note
Y
passo "VPS vecchia, con la password di sudo"; $L vecchia > "$D/prova.log" 2>&1
$L dentro 2201 'echo ubuntu:segreta | chpasswd; rm -f /etc/sudoers.d/90-cloud-init-users; usermod -aG sudo ubuntu'
passo "prima volta e salvataggio"; interfaccia; browser salva
passo "fermata a metà e programma ucciso"; browser ferma
browser uccidi & sleep 1; wait $!
docker exec "$C" pkill -9 -f interfaccia/server.py
for i in $(seq 60); do
  [ "$($L dentro 2201 'systemctl is-active docker cron finto-aggiornatore finto-backup.timer | sort -u' 2>/dev/null)" = active ] && { echo "ok   servizi riaccesi entro $((i * 2)) secondi dalla morte del programma"; break; }
  [ "$i" -lt 60 ] || { echo "NO   servizi ancora spenti"; exit 1; }; sleep 2
done
$L spegni vecchia
passo "VPS nuova in emergenza, con password"; $L nuova >> "$D/prova.log" 2>&1; $L emergenza
$L dentro 2203 'echo root:segreta | chpasswd; printf "PermitRootLogin yes\nPasswordAuthentication yes\n" > /etc/ssh/sshd_config.d/00-prova.conf; systemctl restart ssh'
passo "ripristino, fermato e rifatto"; rm -f "$D/interfaccia.log"; interfaccia; browser ripristina; $L spegni emergenza
passo "avvio, accensione e verifica"; $L avvia-nuova; browser accendi; $L spegni nuova
passo "PROVA SUPERATA"
