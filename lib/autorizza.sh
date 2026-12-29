#!/usr/bin/env bash
# Gira come root sulla VPS. Permette all'utente che si è collegato di lanciare, senza
# password, un solo comando: la copia programmata. Tutto ciò che quel comando usa sta
# in una cartella di root, che l'utente può leggere ma non cambiare.
# Uso: autorizza.sh metti IMPRONTA_CHIAVE VERSIONE | autorizza.sh togli
set -Eeuo pipefail
export LC_ALL=C
umask 022
QUI=$(cd "$(dirname "$0")" && pwd); D=/usr/local/lib/movemybox; S=/etc/sudoers.d/movemybox
[ "$(id -u)" = 0 ] || { echo "Root permissions are required." >&2; exit 1; }
if [ "$1" = togli ]; then rm -f "$S"; rm -rf "$D"; echo "Authorization removed: scheduled copies can no longer start."; exit 0; fi

utente=${SUDO_USER:-root}
[[ "$utente" =~ ^[a-z_][a-z0-9_-]*$ ]] || { echo "Unsupported user name: $utente" >&2; exit 1; }
nuova=$(mktemp -d /usr/local/lib/.movemybox.XXXXXX); regola=$(mktemp /etc/sudoers.d/.movemybox.XXXXXX)  # con un punto nel nome sudo lo ignora
trap 'rm -rf "$nuova" "$regola"' EXIT
install -o root -g root -m 755 "$QUI"/{salva.sh,inventario.sh,comune.sh,restic} "$nuova/"
install -o root -g root -m 755 "$QUI/copia-programmata" "$nuova/scheduled-copy"
printf '%s\n' "$2" | install -o root -g root -m 600 /dev/stdin "$nuova/fingerprint"
printf '%s\n' "$3" | install -o root -g root -m 644 /dev/stdin "$nuova/version"
chmod 755 "$nuova"; rm -rf "$D"; mv -T "$nuova" "$D"
if [ "$utente" != root ]; then
  printf '# Added by MoveMyBox, removed by "movemybox authorize HOST --remove"\n%s ALL=(root) NOPASSWD: %s/scheduled-copy ""\n' "$utente" "$D" > "$regola"
  chmod 440 "$regola"; visudo -cqf "$regola" || { echo "sudo does not accept the rule: nothing was changed." >&2; rm -rf "$D"; exit 1; }
  mv "$regola" "$S"
fi
echo "Authorized: $utente can run only $D/scheduled-copy"
