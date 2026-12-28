#!/usr/bin/env bash
# Gira come root sulla VPS ripristinata: toglie il blocco messo dal ripristino
# e avvia i servizi. Uso: accendi.sh
set -Eeuo pipefail
export LC_ALL=C
[ -e /etc/vps-trasloco/ripristino ] || { echo "The services of this machine are not being kept off by MoveMyBox." >&2; exit 1; }

mapfile -t BLOCCHI < <(find /etc/systemd/system -path '*.d/vps-trasloco.conf' | sort)
UNITA=()
for b in "${BLOCCHI[@]}"; do
  d=$(dirname "$b"); u=$(basename "$d" .d)
  rm -f "$b"; rmdir --ignore-fail-on-non-empty "$d"
  # Si avvia solo ciò che era abilitato, come farebbe un riavvio normale.
  [ "$(systemctl is-enabled "$u" 2>/dev/null)" = enabled ] && UNITA+=("$u")
done
mv /etc/vps-trasloco/ripristino "/etc/vps-trasloco/ripristino.$(date +%Y%m%d-%H%M%S)"
systemctl daemon-reload
[ "${#UNITA[@]}" -gt 0 ] && systemctl start "${UNITA[@]}"
echo "Started: ${UNITA[*]:-none}"

# Quelli che erano accesi ma che Docker non rialza da solo.
INV=/var/lib/vps-trasloco/inventario/container.txt
if [ -e "$INV" ]; then
  awk -F'|' '$4=="running" && $5!="always" && $5!="unless-stopped"{print $1}' "$INV" | xargs -r docker start >/dev/null
fi

echo "Waiting for the containers to be ready (at most 5 minutes)…"
for _ in $(seq 60); do
  attesa=$(docker ps --filter health=starting -q | wc -l)
  [ "$attesa" = 0 ] && break
  sleep 5
done
docker ps -a --format '{{.Names}}: {{.Status}}' | sort
