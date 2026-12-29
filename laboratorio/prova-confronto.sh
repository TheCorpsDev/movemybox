#!/usr/bin/env bash
# Prova il confronto senza macchine: deve accorgersi di ciò che manca.
set -uo pipefail
QUI=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; ESITO=0
mkdir "$T/a"; cd "$T/a" || exit 1
printf 'bash 5\ncurl 8\n' > packages.txt; printf 'a.service\n' > units.txt
printf 'web|nginx|sha256:1|running|always\nold|nginx|sha256:1|exited|always\n' > containers.txt
printf 'v1\nv2\n' > volumes.txt; printf 'db|app|public.utenti|10\ndb|app|public.log|5\n' > databases.txt
printf 'sito.it|https|200\n' > sites.txt; printf 'nginx:1|sha256:1\n' > images.txt
prova() { # prova DESCRIZIONE ESITO_ATTESO TESTO_ATTESO MODIFICA
  rm -rf "$T/b"; cp -r "$T/a" "$T/b"; (cd "$T/b" && eval "$4")
  local out r; out=$(bash "$QUI/../lib/confronta.sh" "$T/a" "$T/b"); r=$?
  if [ "$r" = "$2" ] && grep -qF -- "$3" <<<"$out"; then echo "ok   $1"; else echo "NO   $1 (uscita $r)"; echo "$out"; ESITO=1; fi
}
prova "identiche"                0 "Everything matches"           "true"
prova "volume mancante"          1 "Volumes: differences"         "sed -i /v2/d volumes.txt"
prova "container spento"         1 "Containers"                  "sed -i 's/running/exited/' containers.txt"
prova "spento che si è acceso"   1 "Containers"                  "sed -i 's/exited/running/' containers.txt"
prova "tabella sparita"          1 "Database tables"             "sed -i /utenti/d databases.txt"
prova "tabella svuotata"         1 "now empty"                    "sed -i 's/utenti|10/utenti|0/' databases.txt"
prova "righe in più: solo nota"  0 "public.log: 5 -> 7"          "sed -i 's/log|5/log|7/' databases.txt"
prova "sito in errore"           1 "Site responses"              "sed -i 's/200/502/' sites.txt"
prova "Docker spento"            1 "not detected"                "rm containers.txt images.txt volumes.txt databases.txt sites.txt"
exit $ESITO
