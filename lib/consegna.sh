#!/usr/bin/env bash
# Fa l'inventario come root e lo rende leggibile a chi ha lanciato sudo, così la
# password si chiede una volta sola. Uso: consegna.sh CARTELLA
set -euo pipefail
bash "$(dirname "$0")/inventario.sh" "${1:?}"
chown -R "${SUDO_UID:-0}:${SUDO_GID:-0}" "$1"
