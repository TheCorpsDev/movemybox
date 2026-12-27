#!/usr/bin/env bash
# Prova su Windows la finestra vera, con il comando finto: circa un minuto.
# Si vedono aprirsi e chiudersi alcune finestre di MoveMyBox: non toccarle.
#   programma/prova.sh [percorso Windows di movemybox.exe] [solo le prove con questo nel nome]
set -Eeuo pipefail
cd "$(dirname "$0")/.."
source programma/windows.sh
if windows /mnt/c/Windows/System32/tasklist.exe /fi 'IMAGENAME eq movemybox.exe' | grep -qi movemybox; then echo "MoveMyBox è aperto: chiudilo prima." >&2; exit 1; fi
if pgrep -f 'interfaccia/server.py' > /dev/null; then echo "MoveMyBox è aperto dal terminale: chiudilo prima." >&2; exit 1; fi
cp programma/prova.mjs "$base/"
exe=${1:-$lavori\\src-tauri\\target\\release\\movemybox.exe}
fuori "node \"$lavori\\prova.mjs\" ${MODO:-finestra} \"$exe\" \"$PWD\" $WSL_DISTRO_NAME \"$lavori\\foto\" \"${2:-}\" \"${SERVITA:-}\" ${VERSIONE:-}"
