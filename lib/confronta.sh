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
  if [ ! -e "$B/$f" ]; then no "$nome: non rilevati (Docker è spento?)"; return 0; fi
  filtra() { if [ -n "$campi" ]; then cut -d'|' -f"$campi" "$1" | sort; else cat "$1"; fi; }
  local d; d=$(diff <(filtra "$A/$f") <(filtra "$B/$f"))
  if [ -z "$d" ]; then ok "$nome: $(wc -l < "$A/$f") su $(wc -l < "$A/$f")"
  else no "$nome: differenze (< prima, > dopo)"; grep '^[<>]' <<<"$d" | head -20 | sed 's/^/      /'; fi
}

uguali "Pacchetti" pacchetti.txt
uguali "Utenti" utenti.txt
uguali "Servizi abilitati" unit.txt
uguali "Firewall" firewall.txt
uguali "Porte in ascolto" porte.txt
uguali "Immagini Docker" immagini.txt
uguali "Volumi" volumi.txt
uguali "Reti Docker" reti.txt
uguali "Container (nome, immagine, stato)" container.txt 1,2,3,4
uguali "Risposta dei siti" siti.txt

if [ -e "$A/database.txt" ]; then
  uguali "Tabelle dei database" database.txt 1,2,3
  cambiate=$(join -t$'\t' <(sed 's/|\([^|]*\)$/\t\1/' "$A/database.txt" | sort) \
                          <(sed 's/|\([^|]*\)$/\t\1/' "$B/database.txt" 2>/dev/null | sort) \
             | awk -F'\t' '$2!=$3{print $1": "$2" -> "$3}')
  vuote=$(grep -E ': [1-9][0-9]* -> 0$' <<<"$cambiate")
  righe=$(awk -F'|' '{s+=$NF} END{print s+0}' "$A/database.txt")
  if [ -n "$vuote" ]; then no "Tabelle che si sono svuotate:"; sed 's/^/      /' <<<"$vuote"; fi
  if [ -z "$cambiate" ]; then ok "Righe nei database: $righe, tutte uguali"
  else nota "Righe cambiate in $(wc -l <<<"$cambiate") tabelle (normale dove le app scrivono da sole):"; head -20 <<<"$cambiate" | sed 's/^/      /'; fi
  illeggibili=$(grep -c 'non leggibile' "$A/database.txt")
  [ "$illeggibili" = 0 ] || nota "Database non contati: $(awk -F'|' '/non leggibile/{print $1}' "$A/database.txt" | tr '\n' ' ')"
fi

echo
if [ "$PROBLEMI" = 0 ]; then echo "Tutto corrisponde."; else echo "Da guardare: $PROBLEMI."; exit 1; fi
