#!/usr/bin/env bash
# Gira come root sulla VPS da copiare. Lo lancia `movemybox save`.
# 1) copia tutto con i servizi accesi; 2) li ferma, copia solo ciò che è
# cambiato, li riaccende. La seconda copia è quella buona per il ripristino.
# Uso: salva.sh FILE_SEGRETI [completo|solo-caldo|trasloco]
#   trasloco: dopo la copia finale non li riaccende; decide il PC (vedi attesa.sh)
set -Eeuo pipefail
export LC_ALL=C

QUI=$(cd "$(dirname "$0")" && pwd)
SEGRETI=${1:?missing secrets file}
MODO=${2:-completo}
[ "$(id -u)" = 0 ] || { echo "Root permissions are required." >&2; exit 1; }

# Indirizzo e chiave della copia arrivano da un file in RAM, cancellato subito.
# shellcheck source=lib/comune.sh
. "$QUI/comune.sh"
leggi_segreti "$SEGRETI"
# Ripristinata e mai accesa, o lasciata spenta da un trasloco: la copia prenderebbe il posto
# di quella buona senza sapere quali servizi e container devono essere accesi.
[ ! -e /etc/movemybox/services-off ] && [ ! -e /etc/vps-trasloco/ripristino ] || { echo "MoveMyBox is keeping the services of this VPS off: start them, then make the copy again." >&2; exit 1; }
FERMO_MAX=${FERMO_MAX:-20}   # minuti massimi con i servizi spenti
ATTESA_MAX=${ATTESA_MAX:-120} # e, in un trasloco, in attesa che il PC rilegga la copia

INV=/var/lib/movemybox/inventory
UNIT_SICUREZZA=movemybox-restart
rm -rf /var/tmp/movemybox-cache.* /var/tmp/vps-trasloco-cache.*   # avanzi di un salvataggio ucciso
CACHE=$(mktemp -d /var/tmp/movemybox-cache.XXXXXX)
# Fino alla 0.3.1 i nomi sulla VPS erano altri. Se un salvataggio di allora è stato ucciso, il suo
# timer riaccenderebbe i servizi a metà della copia finale: lo si fa scattare adesso.
if systemctl is-active -q vps-trasloco-riaccendi.timer; then
  systemctl start vps-trasloco-riaccendi.service || true; systemctl stop vps-trasloco-riaccendi.timer || true
fi
ACCESE=()
ERANO_SU=(); A_MANO=()
PID_COPIA=""; PID_GUARDIA=""

dico() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

riaccendi() {
  [ "${#ACCESE[@]}" -gt 0 ] || return 0
  # Prima si riaccende e poi si scrive: se il collegamento è caduto, scrivere
  # fallisce e non deve fermare la riaccensione.
  set +e
  systemctl start "${ACCESE[@]}"
  # Senza «always» o «unless-stopped» Docker non li rialza da solo.
  [ "${#A_MANO[@]}" -eq 0 ] || docker start "${A_MANO[@]}" >/dev/null
  local spente=() u
  for u in "${ACCESE[@]}"; do systemctl is-active -q "$u" || spente+=("$u"); done
  if [ "${#spente[@]}" -gt 0 ]; then
    echo "WARNING: not started again: ${spente[*]}" >&2
  else
    systemctl stop "$UNIT_SICUREZZA.timer" 2>/dev/null
    systemctl reset-failed "$UNIT_SICUREZZA.service" 2>/dev/null
    dico "Services running again"; echo "${ACCESE[*]}"
    ACCESE=()
  fi
  set -e
}
controlla_container() { # aspetta che tornino su tutti quelli che c'erano prima
  [ "${#ERANO_SU[@]}" -gt 0 ] || return 0
  local c stato manca
  for _ in $(seq 36); do
    manca=()
    for c in "${ERANO_SU[@]}"; do
      stato=$(docker inspect --format '{{.State.Status}}{{if .State.Health}} {{.State.Health.Status}}{{end}}' "$c" 2>/dev/null) || true
      case $stato in running|"running healthy") ;; *) manca+=("$c: ${stato:-gone}");; esac
    done
    [ "${#manca[@]}" -gt 0 ] || { echo "Containers running again: ${#ERANO_SU[@]} of ${#ERANO_SU[@]}"; return 0; }
    sleep 5
  done
  echo "WARNING: after 3 minutes these are still not right:" >&2
  printf '  %s\n' "${manca[@]}" >&2
}
ferma_copia() {
  local p
  for p in "$PID_GUARDIA" "$PID_COPIA"; do [ -z "$p" ] || kill -9 "$p" 2>/dev/null || true; done
}
fine() {
  ferma_copia; riaccendi; rm -rf "$CACHE"
  case $QUI in /var/tmp/movemybox.*) rm -rf "$QUI";; esac
}
trap fine EXIT
trap 'exit 130' INT TERM HUP
trap '' PIPE   # collegamento caduto: non morire sul primo messaggio

ESCLUSI=(
  --exclude '/tmp/*' --exclude '/var/tmp/*'
  --exclude '/var/cache/apt/archives/*.deb'
  --exclude '/etc/movemybox' --exclude '/etc/vps-trasloco'   # appunti di un ripristino: valgono solo qui
  --exclude '/lost+found' --exclude '/boot/lost+found'
)
while read -r f; do ESCLUSI+=(--exclude "$f"); done \
  < <(swapon --show=NAME,TYPE --noheadings | awk '$2=="file"{print $1}')

DOVE=(/)
for p in /boot /boot/efi; do mountpoint -q "$p" && DOVE+=("$p"); done

# Durante la fermata tiene d'occhio l'orologio e il collegamento col PC: restic
# da solo insisterebbe per molti minuti, con i siti spenti.
sorveglia() { # sorveglia PID
  local scadenza=$((SECONDS + FERMO_MAX * 60)) mancate=0
  while sleep 5; do
    # L'indirizzo contiene una password: passa da stdin, così non si vede in ps.
    if curl -s -o /dev/null -m 5 -K - <<<"url = \"${RESTIC_REPOSITORY#rest:}config\""; then mancate=0; else mancate=$((mancate + 1)); fi
    local motivo=""
    [ "$mancate" -lt 3 ] || motivo="The PC no longer responds"
    [ "$SECONDS" -lt "$scadenza" ] || motivo="More than $FERMO_MAX minutes"
    [ -n "$motivo" ] || continue
    # Prima si interrompe e poi si scrive: il terminale può non esserci più.
    kill -9 "$1" 2>/dev/null
    echo "$motivo: stopping the final copy." >&2
    return
  done
}

copia() { # copia live|final
  local esito=0
  "$QUI/restic" --cache-dir "$CACHE" backup --one-file-system \
    --tag movemybox --tag "$1" "${ESCLUSI[@]}" "${DOVE[@]}" &
  PID_COPIA=$!
  if [ "$1" = final ]; then sorveglia "$PID_COPIA" & PID_GUARDIA=$!; fi
  wait "$PID_COPIA" || esito=$?
  [ -z "$PID_GUARDIA" ] || kill "$PID_GUARDIA" 2>/dev/null || true
  PID_COPIA=""; PID_GUARDIA=""
  # 3 = qualche file non leggibile. A servizi accesi è normale (file che
  # spariscono durante la copia), a servizi spenti è un errore.
  if [ "$esito" = 3 ] && [ "$1" = live ]; then
    echo "Some files changed during the copy: the second pass picks them up."
    return 0
  fi
  return "$esito"
}

dico "Copying with the services running (the sites stay reachable)"
inizio=$SECONDS
copia live
echo "Duration: $((SECONDS - inizio)) seconds"
[ "$MODO" = solo-caldo ] && exit 0

dico "Inventory before the final copy"
rm -rf /var/lib/vps-trasloco   # quello di prima: due inventari nella stessa copia confonderebbero
bash "$QUI/inventario.sh" "$INV"
wc -l "$INV"/*.txt | sed '$d' | awk '{n=split($2,a,"/"); printf "  %-16s %s lines\n", a[n], $1}'

dico "Stopping the services"
# Le unità scritte a mano (non dai pacchetti) che ora sono attive, più Docker.
mapfile -t CANDIDATE < <(
  find /etc/systemd/system -maxdepth 1 -type f \( -name '*.timer' -o -name '*.service' \) -printf '%f\n' | sort
  printf '%s\n' cron.service docker.socket docker.service containerd.service
)
for u in "${CANDIDATE[@]}"; do
  if systemctl is-active -q "$u"; then ACCESE+=("$u"); fi
done
if docker info >/dev/null 2>&1; then
  mapfile -t ERANO_SU < <(docker ps --format '{{.Names}}' | sort)
  [ "${#ERANO_SU[@]}" -eq 0 ] || mapfile -t A_MANO < <(
    docker inspect --format '{{.HostConfig.RestartPolicy.Name}} {{.Name}}' "${ERANO_SU[@]}" \
      | awk '$1!="always" && $1!="unless-stopped"{sub("^/","",$2); print $2}')
fi
# Se questo script morisse, systemd riaccende tutto da solo dopo FERMO_MAX minuti.
systemctl reset-failed "$UNIT_SICUREZZA.service" 2>/dev/null || true
systemd-run --quiet --unit="$UNIT_SICUREZZA" --on-active="$((FERMO_MAX + 2))m" \
  systemctl start "${ACCESE[@]}"
inizio=$SECONDS
systemctl stop "${ACCESE[@]}"
echo "Stopped: ${ACCESE[*]}"
sync

dico "Final copy with the services stopped (at most $FERMO_MAX minutes)"
esito=0
copia final || esito=$?
if [ "$MODO" = trasloco ] && [ "$esito" = 0 ]; then
  # Restano spenti, ma non per sempre: attesa.sh li riaccende se il PC non conferma.
  # Se morisse anche lei, ci pensa il solito timer, che si rimanda oltre l'attesa.
  D=/run/movemybox; mkdir -p "$D"; chmod 755 "$D"
  cp "$QUI"/{attesa.sh,comune.sh} "$D/"; echo waiting > "$D/state"
  printf '%s\n' "${ACCESE[@]}" > "$D/services"; printf '%s\n' "${A_MANO[@]}" | sed '/^$/d' > "$D/containers"
  systemctl stop "$UNIT_SICUREZZA.timer"
  systemd-run --quiet --unit="$UNIT_SICUREZZA" --on-active="$((ATTESA_MAX + 5))m" systemctl start "${ACCESE[@]}"
  systemd-run --quiet --collect --unit=movemybox-wait bash "$D/attesa.sh" "${SEGNALE:?}" "$ATTESA_MAX"
  ACCESE=()
  dico "Final copy done"
  echo "The services stay off: waiting for the PC to read the copy back."
  exit 0
fi
riaccendi
echo "Services were off for $((SECONDS - inizio)) seconds"
controlla_container
if [ "$esito" != 0 ]; then
  echo "The final copy FAILED (code $esito). The services are running again." >&2
  exit "$esito"
fi
dico "Final copy done"
