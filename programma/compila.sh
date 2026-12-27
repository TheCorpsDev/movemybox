#!/usr/bin/env bash
# Prepara in dist/ le due versioni di MoveMyBox:
#   movemybox-comandi.tar.gz   solo comandi, per qualsiasi Ubuntu
#   MoveMyBox-installa.exe     il programma per Windows, con dentro lo stesso motore
# Si lancia da WSL. Per il programma servono su Windows: Rust (rustup, MSVC), Build
# Tools, Node. I sorgenti vengono copiati in %USERPROFILE%\movemybox-build.
# Con la chiave di firma in %USERPROFILE%\.tauri\movemybox.key scrive anche latest.json, che
# le copie installate leggono per aggiornarsi: vedi programma/RILASCIO.md.
#   programma/compila.sh [comandi]
set -Eeuo pipefail
cd "$(dirname "$0")/.."

versione=$(cat versione)
for f in programma/package.json programma/src-tauri/Cargo.toml; do
  grep -qE "^ *\"?version\"?[ :=]+\"$versione\"" "$f" || { echo "In $f la versione non è $versione: va cambiata insieme al file «versione»." >&2; exit 1; }
done

pacchetto() { # sempre uguale a parità di contenuto; i nomi di chi compila non finiscono dentro
  tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --exclude=__pycache__ "${@:2}" -cf - movemybox installa.sh versione lib interfaccia "${ALTRO[@]}" | gzip -9n > "$1"
}
mkdir -p dist
ALTRO=(README.md README.it.md LICENSE); pacchetto dist/movemybox-comandi.tar.gz --transform 's|^|movemybox/|'
echo "dist/movemybox-comandi.tar.gz"
[ "${1:-}" != comandi ] || exit 0

ALTRO=(); pacchetto programma/src-tauri/motore.tar.gz
cp interfaccia/pagina/{stile.css,onest.woff2,onest-licenza.txt,icona.svg} programma/pagina/

source programma/windows.sh
mkdir -p "$base"
rsync -a --delete --exclude node_modules --exclude /src-tauri/target --exclude /src-tauri/gen --exclude /src-tauri/Cargo.lock --exclude /package-lock.json programma/ "$base/"
for f in src-tauri/Cargo.lock package-lock.json; do [ ! -f "programma/$f" ] || cp "programma/$f" "$base/$f"; done
ps1 "$prepara_rust
  npm install --no-audit --no-fund
  if (\$LASTEXITCODE) { exit \$LASTEXITCODE }
  cargo test --release --manifest-path src-tauri/Cargo.toml
  if (\$LASTEXITCODE) { exit \$LASTEXITCODE }
  \$key = \$env:USERPROFILE + '\\.tauri\\movemybox.key'; \$firma = @()
  # La chiave non ha password: con CI Tauri non la chiede.
  if (Test-Path \$key) { \$env:TAURI_SIGNING_PRIVATE_KEY = \$key; \$env:CI = 'true'; \$firma = '--config', 'src-tauri/tauri.firma.conf.json' }
  npx tauri build @firma
  exit \$LASTEXITCODE
"
for f in src-tauri/Cargo.lock package-lock.json; do cp "$base/$f" "programma/$f"; done
fatto=$base/src-tauri/target/release/bundle/nsis/MoveMyBox_${versione}_x64-setup.exe
if strings -n 6 "$base/src-tauri/target/release/movemybox.exe" | grep -iF "\\users\\${casa##*\\}" | head -3 | grep .; then echo "Nell'eseguibile c'è il nome di chi compila." >&2; exit 1; fi
cp "$fatto" dist/MoveMyBox-installa.exe
echo "dist/MoveMyBox-installa.exe"
rm -f dist/latest.json
if [ "$fatto.sig" -nt "$fatto" ]; then
  python3 programma/latest-json.py "$versione" "$fatto.sig" > dist/latest.json
  echo "dist/latest.json"
fi
