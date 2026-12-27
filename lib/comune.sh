# shellcheck shell=bash
# Pezzi usati da più script che girano come root sulle VPS.

leggi_segreti() { # leggi_segreti FILE: righe NOME=valore, prese come dati e mai eseguite
  local riga
  while IFS= read -r riga; do
    case ${riga%%=*} in
      RESTIC_REPOSITORY|RESTIC_PASSWORD|FERMO_MAX|COPIA|SEGNALE|ATTESA_MAX) printf -v "${riga%%=*}" '%s' "${riga#*=}";;
    esac
  done < "$1"
  rm -f "$1"
  export RESTIC_REPOSITORY RESTIC_PASSWORD
}

silenzia() { # silenzia RADICE: i servizi restano spenti, anche dopo un riavvio, finché non si lancia `movemybox accendi`
  local u; SILENZIATE=()
  while read -r u; do SILENZIATE+=("$u"); done < <(
    printf '%s\n' docker.service docker.socket cron.service
    [ -e "$1/usr/lib/systemd/system/certbot.timer" ] && echo certbot.timer
    find "$1/etc/systemd/system" -maxdepth 1 -type f \( -name '*.service' -o -name '*.timer' \) -printf '%f\n'
  )
  for u in "${SILENZIATE[@]}"; do
    mkdir -p "$1/etc/systemd/system/$u.d"
    printf '# Messo da MoveMyBox, lo toglie «movemybox accendi»\n[Unit]\nConditionPathExists=/etc/vps-trasloco/acceso\n' \
      > "$1/etc/systemd/system/$u.d/vps-trasloco.conf"
  done
}
