#!/usr/bin/env bash
# Fotografa l'interfaccia con dati inventati: nessuna VPS, nessuna copia, nessun file di questo PC.
# Il motore gira con una home finta e con dischi di Windows finti, montati solo per lui.
# Uso: [LINGUA=it] laboratorio/schermate.sh CARTELLA [SCENA…]   (senza scene: tutte)
set -Eeuo pipefail
cd "$(dirname "$0")/.."
FUORI=$(realpath -m "${1:?Uso: schermate.sh CARTELLA [SCENA…]}"); shift; mkdir -p "$FUORI"
export CHROME=${CHROME:-$(find ~/.cache/ms-playwright -name chrome-headless-shell -type f | sort | tail -1)} PLAYWRIGHT=$PWD/laboratorio/dati/playwright
[ -x "$CHROME" ] && [ -d "$PLAYWRIGHT" ] || { echo "Serve il browser delle prove: lancia prima laboratorio/prova-interfaccia.sh, e «npx playwright install chromium-headless-shell»." >&2; exit 1; }
CASA=$(mktemp -d /var/tmp/movemybox-schermate.XXXXXX); mkfifo "$CASA/vita"
trap 'exec 8>&- || true; wait 2>/dev/null; rm -rf "$CASA"' EXIT
C=$CASA/casa/.config/vps-trasloco; mkdir -p "$C" "$CASA/casa/.ssh" "$CASA/strumenti"
echo finta > "$C/chiave"; echo '/mnt/d/VPS copies' > "$C/cartella"
printf 'Host vps\n  HostName 192.0.2.10\n  User ubuntu\n' > "$CASA/casa/.ssh/config"
printf '#!/bin/sh\n' | tee "$CASA/strumenti/restic" > "$CASA/strumenti/rest-server"; chmod +x "$CASA"/strumenti/*
# shellcheck disable=SC2016
unshare --user --map-root-user --mount bash -c '
  mount -t tmpfs tmpfs /mnt; mkdir /mnt/c /mnt/d
  mount -t tmpfs -o size=118g tmpfs /mnt/c; mount -t tmpfs -o size=1740g tmpfs /mnt/d
  mkdir -p /mnt/c/Windows "/mnt/d/VPS copies/vps/data" "/mnt/d/VPS copies/vps/index" "/mnt/d/VPS copies/vps/snapshots"
  for f in notepad.exe explorer.exe; do printf "#!/bin/sh\n" > /mnt/c/Windows/$f; chmod +x /mnt/c/Windows/$f; done
  echo x > "/mnt/d/VPS copies/vps/config"; truncate -s 8600000000 "/mnt/d/VPS copies/vps/data/a"
  export HOME=$1/casa MOVEMYBOX_COMANDO=$PWD/laboratorio/finto-comando.py MOVEMYBOX_STRUMENTI=$1/strumenti MOVEMYBOX_SENZA_BROWSER=si PYTHONDONTWRITEBYTECODE=1 FINTO_PASSO=${FINTO_PASSO:-2}
  exec python3 interfaccia/server.py --programma' _ "$CASA" < "$CASA/vita" > "$CASA/detto" 2> "$CASA/errori" &
exec 8> "$CASA/vita"
for _ in $(seq 50); do grep -q '"aperta"' "$CASA/detto" 2>/dev/null && break; sleep 0.1; done
INDIRIZZO=$(grep -o 'http://[^"]*' "$CASA/detto" | head -1) || { cat "$CASA/errori"; exit 1; }
CONF=$C node laboratorio/schermate.js "$INDIRIZZO" "$FUORI" "$@" || { cat "$CASA/errori"; exit 1; }
