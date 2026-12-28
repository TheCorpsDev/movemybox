#!/usr/bin/env bash
# Installs MoveMyBox in this user's folder, without privileges.
#   ./install.sh                    the engine and the 'movemybox' command: the terminal version
#   ./install.sh --engine           the engine only: the Windows program uses this at every start
#   ./install.sh --remove-command   removes only the command
#   ./install.sh --uninstall        removes everything, except the copies and their key
set -Eeuo pipefail
export LC_ALL=C  # l'ordine dei file, e quindi il nome della versione, non dipende dalla lingua

QUI=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
# shellcheck source=lib/nomi.sh
. "$QUI/lib/nomi.sh"
COMANDO=$HOME/.local/bin/movemybox
errore() { echo "ERROR: $*" >&2; exit 1; }
nostro() { [ -L "$COMANDO" ] && [[ "$(readlink "$COMANDO")" == "$DATI/"* ]]; }

motore() { # ogni versione ha la sua cartella: bash legge gli script mentre girano, e uno in uso non si tocca
  local id nuova collegamento
  id=$(cd "$QUI" && find movemybox install.sh versione lib interfaccia -type f ! -path '*/__pycache__/*' -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -c1-12)
  mkdir -p "$DATI/versions"; [ -d "$DATI/strumenti" ] || mkdir -p "$DATI/tools"
  if [ ! -d "$DATI/versions/$id" ]; then
    nuova=$(mktemp -d "$DATI/versions/.new.XXXXXX")
    (cd "$QUI" && tar -cf - --exclude=__pycache__ movemybox install.sh versione lib interfaccia) | tar -xf - -C "$nuova"
    chmod 755 "$nuova"
    # Due avvii insieme: vince il primo, il secondo ha preparato la stessa cosa.
    mv -T "$nuova" "$DATI/versions/$id" 2>/dev/null || rm -rf "$nuova"
  fi
  touch "$DATI/versions/$id"
  collegamento=$DATI/.current.$$; ln -s "versions/$id" "$collegamento"; mv -T "$collegamento" "$DATI/current"
  if nostro; then ln -sfn "$DATI/current/movemybox" "$COMANDO"; fi
  if ! al_lavoro; then passa_ai_nomi_nuovi; fi
  find "$DATI/versions" -mindepth 1 -maxdepth 1 -name '.new.*' -mmin +60 -exec rm -rf {} +
  # Restano le ultime tre, nel caso una più vecchia stia ancora lavorando.
  find "$DATI/versions" -mindepth 1 -maxdepth 1 -type d ! -name '.*' -printf '%T@ %p\n' | sort -rn | tail -n +4 | cut -d' ' -f2- | xargs -r -d '\n' rm -rf
}

case ${1:-} in
  --engine) motore;;
  "")
    [ ! -e "$COMANDO" ] && [ ! -L "$COMANDO" ] || nostro || errore "$COMANDO already exists and does not belong to MoveMyBox: leaving it alone."
    motore; mkdir -p "$(dirname "$COMANDO")"; ln -sfn "$DATI/current/movemybox" "$COMANDO"
    echo "Installed. To begin: movemybox setup"
    case ":$PATH:" in *":$(dirname "$COMANDO"):"*) ;; *) echo "Open a new terminal first: this one does not see $(dirname "$COMANDO") yet.";; esac;;
  --remove-command) if nostro; then rm "$COMANDO"; fi;;
  --uninstall)
    if nostro; then rm "$COMANDO"; fi
    rm -rf "$DATI"
    echo "MoveMyBox removed. The copies stay in $(dove_copie "$(dove_conf)") and their key in $(dove_conf).";;
  *) sed -n '2,6s/^# \{0,1\}//p' "$0"; exit 1;;
esac
