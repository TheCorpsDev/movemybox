#!/usr/bin/env bash
# Rompe apposta il salvataggio mentre i servizi sono spenti: devono ripartire.
# Uso (dentro il container): prova-guasti.sh collegamento|congelato|ucciso
set -uo pipefail
cd /w || exit 1
L="bash laboratorio/lab.sh"
export FERMO_MAX=1
$L movemybox 2201 salva ubuntu@127.0.0.1 > /tmp/guasto.log 2>&1 &
for _ in $(seq 120); do grep -q '^Fermati' /tmp/guasto.log && break; sleep 0.5; done
grep '^Fermati' /tmp/guasto.log || { echo "mai arrivato alla fermata"; tail -5 /tmp/guasto.log; exit 1; }
sleep 1
echo "docker durante la copia: $($L dentro 2201 systemctl is-active docker)"
inizio=$SECONDS
if [ "$1" = collegamento ]; then
  pkill -9 -f 'movemybox salva'; pkill -9 -f '^ssh: .*movemybox'; pkill -9 rest-server
  echo "collegamento e PC spariti"
elif [ "$1" = congelato ]; then
  pkill -STOP rest-server; echo "PC congelato"; trap 'pkill -9 rest-server' EXIT
else
  $L dentro 2201 'pkill -9 -f salva.sh; pkill -9 restic'; echo "script ucciso sulla VPS"
fi
for _ in $(seq 100); do
  [ "$($L dentro 2201 'systemctl is-active docker cron finto-aggiornatore finto-backup.timer | sort -u' 2>/dev/null)" = active ] \
    && { echo "ok   servizi riaccesi dopo $((SECONDS - inizio)) secondi"; exit 0; }
  sleep 2
done
echo "NO   servizi ancora spenti"; exit 1
