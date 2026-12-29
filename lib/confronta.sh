#!/usr/bin/env bash
# Confronta due inventari. Esce con 1 se manca qualcosa.
# Uso: confronta.sh PRIMA DOPO
set -uo pipefail
export LC_ALL=C
A=${1:?}; B=${2:?}; PROBLEMI=0
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
no() { printf '  \033[31m✗\033[0m %s\n' "$*"; PROBLEMI=$((PROBLEMI + 1)); }
nota() { printf '  \033[33m•\033[0m %s\n' "$*"; }

uguali() { # uguali NOME FILE [CAMPI]
  local nome=$1 f=$2 campi=${3:-}
  [ -e "$A/$f" ] || return 0
  if [ ! -e "$B/$f" ]; then no "$nome: not detected (is Docker off?)"; return 0; fi
  filtra() { if [ -n "$campi" ]; then cut -d'|' -f"$campi" "$1" | sort; else cat "$1"; fi; }
  local d; d=$(diff <(filtra "$A/$f") <(filtra "$B/$f"))
  if [ -z "$d" ]; then ok "$nome: $(wc -l < "$A/$f") of $(wc -l < "$A/$f")"
  else no "$nome: differences (< before, > after)"; grep '^[<>]' <<<"$d" | head -20 | sed 's/^/      /'; fi
}

uguali "Packages" packages.txt
uguali "Users" users.txt
uguali "Enabled services" units.txt
uguali "Firewall" firewall.txt
uguali "Listening ports" ports.txt
uguali "Docker images" images.txt
uguali "Volumes" volumes.txt
uguali "Docker networks" networks.txt
uguali "Containers (name, image, state)" containers.txt 1,2,3,4
uguali "Site responses" sites.txt

if [ -e "$A/databases.txt" ]; then
  uguali "Database tables" databases.txt 1,2,3
  cambiate=$(join -t$'\t' <(sed 's/|\([^|]*\)$/\t\1/' "$A/databases.txt" | sort) \
                          <(sed 's/|\([^|]*\)$/\t\1/' "$B/databases.txt" 2>/dev/null | sort) \
             | awk -F'\t' '$2!=$3{print $1": "$2" -> "$3}')
  vuote=$(grep -E ': [1-9][0-9]* -> 0$' <<<"$cambiate")
  righe=$(awk -F'|' '{s+=$NF} END{print s+0}' "$A/databases.txt")
  if [ -n "$vuote" ]; then no "Tables that are now empty:"; sed 's/^/      /' <<<"$vuote"; fi
  if [ -z "$cambiate" ]; then ok "Database rows: $righe, all the same"
  else nota "Rows changed in $(wc -l <<<"$cambiate") tables (normal where apps write by themselves):"; head -20 <<<"$cambiate" | sed 's/^/      /'; fi
  illeggibili=$(grep -c 'non leggibile' "$A/databases.txt")
  [ "$illeggibili" = 0 ] || nota "Databases not counted: $(awk -F'|' '/non leggibile/{print $1}' "$A/databases.txt" | tr '\n' ' ')"
fi

echo
if [ "$PROBLEMI" = 0 ]; then echo "Everything matches."; else echo "To look at: $PROBLEMI."; exit 1; fi
