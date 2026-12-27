#!/usr/bin/env bash
# Giro completo su VPS finte: crea, salva, ripristina, avvia, accende, verifica.
# Circa 7 minuti. Uso dal PC: laboratorio/prova-completa.sh
set -Eeuo pipefail
cd "$(dirname "$0")/.."
L=laboratorio/lab.sh; D=laboratorio/dati
passo() { printf '\n### %s (%s s)\n' "$*" "$SECONDS"; }
trap 'echo "PROVA FALLITA al secondo $SECONDS"' ERR
$L spegni-tutto; rm -rf "$D"/{copie,chiave} "$D"/{vecchia,nuova}.*
$L dentro 2201 true 2>/dev/null || true   # crea il container
$L guardia & trap 'kill %1 2>/dev/null || true' EXIT
passo "VPS vecchia"; $L vecchia > "$D/prova.log" 2>&1
passo "salva"; $L movemybox 2201 prepara >> "$D/prova.log" 2>&1
$L movemybox 2201 salva ubuntu@127.0.0.1 2>&1 | tee -a "$D/prova.log" | grep -E 'spenti per|di nuovo su|errors|pronta'
$L spegni vecchia
passo "VPS nuova, con partizione EFI diversa"; $L nuova 2>&1 | tail -1
passo "ripristina"; $L emergenza
$L movemybox 2203 ripristina 127.0.0.1 2>&1 | tee -a "$D/prova.log" | grep -E 'finished|identificativo|attesi|completato'
$L spegni emergenza
# Senza dischi attesi la prova non dimostrerebbe nulla sulla partizione EFI.
grep -qE "attesi all'avvio: [1-9]" "$D/prova.log" || { echo "PROVA FALLITA: l'avvio finto non aspetta nessun disco"; exit 1; }
passo "avvia"; $L avvia-nuova
[ "$($L dentro 2202 'systemctl is-active docker cron finto-aggiornatore | sort -u')" = inactive ] && echo "servizi in silenzio"
passo "accendi e verifica"; $L movemybox 2202 accendi ubuntu@127.0.0.1 | tail -5
$L movemybox 2202 verifica ubuntu@127.0.0.1
$L spegni nuova
passo "PROVA SUPERATA"
