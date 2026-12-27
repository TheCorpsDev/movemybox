# Gira dentro WSL, mandato riga per riga a «bash -s». Dopo lo script, dalla
# stessa linea arrivano i byte del motore; poi la linea resta aperta finché vive
# il programma. Sta in una funzione perché bash la legga tutta prima di partire, e
# finisce sempre con exit: dopo, bash leggerebbe come comandi i byte del motore.
parte() {
  local c manca="" t dati
  if [ "$(id -u)" = 0 ] && ! getent passwd | awk -F: '$3 >= 1000 && $3 < 60000 { n = 1 } END { exit !n }'; then
    echo '{"evento":"manca","tipo":"utente"}'; exit
  fi
  for c in python3 ssh curl openssl bunzip2 flock setsid tar gzip sha256sum; do command -v "$c" > /dev/null || manca="$manca $c"; done
  [ -z "$manca" ] || { echo "{\"evento\":\"manca\",\"tipo\":\"pezzi\",\"cosa\":\"${manca# }\"}"; exit; }
  t=$(mktemp -d) || exit 1
  # shellcheck disable=SC2064
  trap "rm -rf '$t'" EXIT
  { head -c "$1" | tar -xzf - -C "$t"; } || exit 1
  bash "$t/installa.sh" --motore < /dev/null || exit 1
  rm -rf "$t"
  dati=${XDG_DATA_HOME:-$HOME/.local/share}/movemybox
  export MOVEMYBOX_PORTA=$2 MOVEMYBOX_ORARIO=${3:-no}
  exec "$dati/attuale/movemybox" interfaccia --programma
}
