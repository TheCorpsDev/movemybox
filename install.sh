#!/usr/bin/env bash
# Installs MoveMyBox in this user's folder, without privileges.
#   ./install.sh                    the engine and the 'movemybox' command: the terminal version
#   ./install.sh --engine           the engine only: the Windows program uses this at every start
#   ./install.sh --remove-command   removes only the command
#   ./install.sh --uninstall        removes everything, except the copies and their key
set -Eeuo pipefail
export LC_ALL=C  # l'ordine dei file, e quindi il nome della versione, non dipende dalla lingua

QUI=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
DATI=${XDG_DATA_HOME:-$HOME/.local/share}/movemybox
COMANDO=$HOME/.local/bin/movemybox
errore() { echo "ERROR: $*" >&2; exit 1; }
nostro() { [ -L "$COMANDO" ] && [[ "$(readlink "$COMANDO")" == "$DATI/"* ]]; }

motore() { # ogni versione ha la sua cartella: bash legge gli script mentre girano, e uno in uso non si tocca
  local id nuova collegamento
  id=$(cd "$QUI" && find movemybox install.sh versione lib interfaccia -type f ! -path '*/__pycache__/*' -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -c1-12)
  mkdir -p "$DATI/versioni" "$DATI/strumenti"
  if [ ! -d "$DATI/versioni/$id" ]; then
    nuova=$(mktemp -d "$DATI/versioni/.nuova.XXXXXX")
    (cd "$QUI" && tar -cf - --exclude=__pycache__ movemybox install.sh versione lib interfaccia) | tar -xf - -C "$nuova"
    chmod 755 "$nuova"
    # Due avvii insieme: vince il primo, il secondo ha preparato la stessa cosa.
    mv -T "$nuova" "$DATI/versioni/$id" 2>/dev/null || rm -rf "$nuova"
  fi
  touch "$DATI/versioni/$id"
  collegamento=$DATI/.attuale.$$; ln -s "versioni/$id" "$collegamento"; mv -T "$collegamento" "$DATI/attuale"
  find "$DATI/versioni" -mindepth 1 -maxdepth 1 -name '.nuova.*' -mmin +60 -exec rm -rf {} +
  # Restano le ultime tre, nel caso una più vecchia stia ancora lavorando.
  find "$DATI/versioni" -mindepth 1 -maxdepth 1 -type d ! -name '.*' -printf '%T@ %p\n' | sort -rn | tail -n +4 | cut -d' ' -f2- | xargs -r -d '\n' rm -rf
}

case ${1:-} in
  --engine) motore;;
  "")
    [ ! -e "$COMANDO" ] && [ ! -L "$COMANDO" ] || nostro || errore "$COMANDO already exists and does not belong to MoveMyBox: leaving it alone."
    motore; mkdir -p "$(dirname "$COMANDO")"; ln -sfn "$DATI/attuale/movemybox" "$COMANDO"
    echo "Installed. To begin: movemybox setup"
    case ":$PATH:" in *":$(dirname "$COMANDO"):"*) ;; *) echo "Open a new terminal first: this one does not see $(dirname "$COMANDO") yet.";; esac;;
  --remove-command) if nostro; then rm "$COMANDO"; fi;;
  --uninstall)
    if nostro; then rm "$COMANDO"; fi
    rm -rf "$DATI"
    echo "MoveMyBox removed. The copies stay in $(cat ~/.config/vps-trasloco/cartella 2>/dev/null || echo ~/vps-copie) and their key in ~/.config/vps-trasloco.";;
  *) sed -n '2,6s/^# \{0,1\}//p' "$0"; exit 1;;
esac
