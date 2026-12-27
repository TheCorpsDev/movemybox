#!/usr/bin/env bash
# Il primo avvio su un PC nuovo: crea in WSL una Ubuntu a parte («movemybox-prova»),
# vuota, la usa con il programma vero e alla fine la elimina. Scarica circa 150 MB.
# Non tocca le altre distribuzioni né le copie. Circa due minuti.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
N=movemybox-prova
source programma/windows.sh
wsl() { WSLENV=WSL_UTF8 WSL_UTF8=1 windows /mnt/c/Windows/System32/wsl.exe "$@" | tr -d '\r\0'; }
via() { wsl --unregister "$N" > /dev/null 2>&1 || true; rm -rf "$base/pc-nuovo"
  rmdir "$casa_wsl/AppData/Roaming/Microsoft/Windows/Start Menu/Programs/$N" 2> /dev/null || true; }
trap via EXIT; via
mkdir -p "$base/pc-nuovo"
c=$(docker create ubuntu:26.04); docker export "$c" -o "$base/pc-nuovo/ubuntu.tar"; docker rm "$c" > /dev/null
wsl --import "$N" "$lavori\\pc-nuovo\\disco" "$lavori\\pc-nuovo\\ubuntu.tar" > /dev/null
# L'immagine per container ha già un utente: quella che installa Windows no.
echo 'userdel -rf ubuntu 2> /dev/null; ! getent passwd ubuntu || echo "NO   l'"'"'utente è rimasto"' | wsl -d "$N" --exec sh -s
MODO=pc-nuovo WSL_DISTRO_NAME=$N programma/prova.sh "${1:-}"
