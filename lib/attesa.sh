#!/usr/bin/env bash
# Gira come root sulla VPS di partenza, dopo la copia finale di un trasloco. I
# servizi sono fermi: aspetta di sapere dal PC se la copia, riletta, è buona.
#   good     i servizi restano spenti, anche dopo un riavvio
#   altro    li riaccende: anche se il PC non si fa più vivo, o se passa troppo tempo
# Uso: attesa.sh FILE_SEGNALE MINUTI_MASSIMI
set -uo pipefail
export LC_ALL=C
D=/run/movemybox
# shellcheck source=lib/comune.sh
. "$D/comune.sh"

riaccendi() {
  xargs -r systemctl start < "$D/services"
  xargs -r docker start < "$D/containers" > /dev/null
  echo on > "$D/state"; systemctl stop movemybox-restart.timer 2> /dev/null; exit 0
}
scade=$((SECONDS + $2 * 60))
while sleep 2; do
  # Il PC tocca questo file ogni 20 secondi: se smette, o se il file sparisce, non c'è più.
  battito=$(stat -c %Y "$1" 2> /dev/null) || riaccendi
  if [ "$(head -c 4 "$1" 2> /dev/null)" = good ]; then
    silenzia ""
    mkdir -p /etc/movemybox; printf 'left_off=%s\n' "$(date -Is)" > /etc/movemybox/services-off
    systemctl daemon-reload; systemctl stop movemybox-restart.timer 2> /dev/null
    echo off > "$D/state"; exit 0
  fi
  if [ $(($(date +%s) - battito)) -gt 180 ] || [ "$SECONDS" -gt "$scade" ]; then riaccendi; fi
done
