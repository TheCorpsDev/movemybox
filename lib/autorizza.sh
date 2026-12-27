#!/usr/bin/env bash
# Gira come root sulla VPS. Permette all'utente che si è collegato di lanciare, senza
# password, un solo comando: la copia programmata. Tutto ciò che quel comando usa sta
# in una cartella di root, che l'utente può leggere ma non cambiare.
# Uso: autorizza.sh metti IMPRONTA_CHIAVE VERSIONE | autorizza.sh togli
set -Eeuo pipefail
export LC_ALL=C
umask 022
QUI=$(cd "$(dirname "$0")" && pwd); D=/usr/local/lib/movemybox; S=/etc/sudoers.d/movemybox
[ "$(id -u)" = 0 ] || { echo "Servono i permessi di root." >&2; exit 1; }
if [ "$1" = togli ]; then rm -f "$S"; rm -rf "$D"; echo "Autorizzazione tolta: le copie programmate non possono più partire."; exit 0; fi

utente=${SUDO_USER:-root}
[[ "$utente" =~ ^[a-z_][a-z0-9_-]*$ ]] || { echo "Nome utente non gestito: $utente" >&2; exit 1; }
nuova=$(mktemp -d /usr/local/lib/.movemybox.XXXXXX); regola=$(mktemp /etc/sudoers.d/.movemybox.XXXXXX)  # con un punto nel nome sudo lo ignora
trap 'rm -rf "$nuova" "$regola"' EXIT
install -o root -g root -m 755 "$QUI"/{copia-programmata,salva.sh,inventario.sh,comune.sh,restic} "$nuova/"
printf '%s\n' "$2" | install -o root -g root -m 600 /dev/stdin "$nuova/impronta"
printf '%s\n' "$3" | install -o root -g root -m 644 /dev/stdin "$nuova/versione"
chmod 755 "$nuova"; rm -rf "$D"; mv -T "$nuova" "$D"
if [ "$utente" != root ]; then
  printf '# Messo da MoveMyBox, lo toglie «movemybox autorizza --togli»\n%s ALL=(root) NOPASSWD: %s/copia-programmata ""\n' "$utente" "$D" > "$regola"
  chmod 440 "$regola"; visudo -cqf "$regola" || { echo "sudo non accetta la regola: non ho cambiato nulla." >&2; rm -rf "$D"; exit 1; }
  mv "$regola" "$S"
fi
echo "Autorizzato: $utente può lanciare solo $D/copia-programmata"
