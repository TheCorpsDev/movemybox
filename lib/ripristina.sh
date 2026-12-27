#!/usr/bin/env bash
# Gira come root sulla VPS nuova, avviata in modalità di emergenza (rescue).
# Uso: ripristina.sh controlla CARTELLA_INVENTARIO
#      ripristina.sh esegui   CARTELLA_INVENTARIO FILE_SEGRETI
# Riusa le partizioni create dall'installazione di Ubuntu del provider e tiene
# la configurazione di rete della macchina nuova; tutto il resto è la copia.
set -Eeuo pipefail
export LC_ALL=C

QUI=$(cd "$(dirname "$0")" && pwd)
AZIONE=${1:?}; INV=${2:?}
M=/mnt/vps-trasloco
NUOVA=$QUI/rete-nuova
# shellcheck source=lib/comune.sh
. "$QUI/comune.sh"

dico()   { printf '\n\033[1m== %s\033[0m\n' "$*"; }
errore() { echo "ERRORE: $*" >&2; exit 1; }
val()    { sed -n "s/^$1=//p" "$INV/disco.txt" | head -1; }

[ "$(id -u)" = 0 ] || errore "servono i permessi di root."
for c in lsblk blkid mkfs.ext4 mount chroot findmnt od dd; do
  command -v "$c" >/dev/null || errore "nel sistema di emergenza manca il comando $c."
done

smonta() {
  local p
  for p in "$M/dev/pts" "$M/dev" "$M/proc" "$M/sys" "$M/boot/efi" "$M/boot" "$M"; do
    mountpoint -q "$p" 2>/dev/null && umount "$p"
  done
  return 0
}
trap smonta EXIT

# --- trova il disco da riscrivere -------------------------------------------
trova_partizione() { # trova_partizione ETICHETTA [DISCO]
  # Senza cache: subito dopo l'avvio quella di blkid può essere vecchia.
  local d
  for d in $(lsblk -nrpo NAME,TYPE ${2:+"$2"} | awk '$2=="part"{print $1}'); do
    [ "$(blkid -p -s LABEL -o value "$d" 2>/dev/null)" = "$1" ] && echo "$d"
  done
  return 0
}

mapfile -t R < <(trova_partizione "$(val root_label)")
[ "${#R[@]}" = 1 ] || errore "mi aspettavo una sola partizione «$(val root_label)», trovate ${#R[@]}. Installa prima Ubuntu dal pannello del provider, poi riavvia in emergenza."
P_ROOT=${R[0]}
DISCO=/dev/$(lsblk -nro PKNAME "$P_ROOT" | head -1)
P_BOOT=""; P_EFI=""
[ -n "$(val boot_label)" ] && P_BOOT=$(trova_partizione "$(val boot_label)" "$DISCO" | head -1)
[ -n "$(val efi_label)" ]  && P_EFI=$(trova_partizione "$(val efi_label)" "$DISCO" | head -1)
[ -z "$(val boot_label)" ] || [ -n "$P_BOOT" ] || errore "manca la partizione «$(val boot_label)»: installa la stessa versione di Ubuntu della VPS di partenza."

# Cambia l'identificativo di una partizione FAT scrivendolo dove sta: così non
# serve che il sistema di emergenza abbia gli strumenti per FAT.
imposta_id_fat() { # imposta_id_fat PARTIZIONE XXXX-XXXX
  local id=${2/-/} byte settore riserva dove=39 settori=(0)
  byte="\\x${id:6:2}\\x${id:4:2}\\x${id:2:2}\\x${id:0:2}"
  if [ "$(dd if="$1" bs=1 skip=82 count=5 2>/dev/null)" = FAT32 ]; then
    dove=67; riserva=$(od -An -tu2 -j50 -N2 "$1" | tr -d ' ')
    if [ "$riserva" -gt 0 ] && [ "$riserva" -lt 32 ]; then settori+=("$riserva"); fi
  fi
  for settore in "${settori[@]}"; do
    printf '%b' "$byte" | dd of="$1" bs=1 seek=$((settore * 512 + dove)) conv=notrunc 2>/dev/null
  done
  sync
  [ "$(blkid -p -s UUID -o value "$1")" = "$2" ] || errore "non riesco a dare a $1 l'identificativo $2."
}

# Gli identificativi dei dischi che l'initramfs aspetta: se ne manca uno, la
# macchina resta ferma all'avvio. Con initramfs-tools (Ubuntu fino alla 25.04)
# non ci sono e l'elenco è vuoto.
attesi_all_avvio() {
  local i
  chroot "$M" sh -c 'command -v lsinitrd' >/dev/null 2>&1 || return 0
  for i in "$M"/boot/initrd.img-*; do
    chroot "$M" lsinitrd "${i#"$M"}" 2>/dev/null || echo "ATTENZIONE: non riesco a leggere ${i#"$M"}" >&2
  done | sed -n 's/.*devexists-.*by-uuid\\x2f\([0-9A-Fa-f-]*\)\.sh.*/\1/p' | sort -u
}

# --- protezioni: questo disco si può davvero cancellare? --------------------
if [ -n "$(lsblk -nro MOUNTPOINT "$DISCO" | tr -d '\n')" ]; then
  errore "il disco $DISCO è in uso: la macchina non è in modalità di emergenza."
fi
MIEI=$(ip -o addr show | awk '{split($4,a,"/"); print a[1]}')
while read -r ip; do
  if grep -qxF "$ip" <<<"$MIEI"; then
    errore "questa macchina ha l'indirizzo della VPS di partenza ($ip): mi fermo."
  fi
done < "$INV/ip.txt"

GRANDE=$(lsblk -bndo SIZE "$P_ROOT")
SERVONO=$(( $(val root_usati) + 2 * 1024 * 1024 * 1024 ))
[ "$GRANDE" -gt "$SERVONO" ] || errore "disco troppo piccolo: servono almeno $((SERVONO / 1000000000)) GB."

# La rete della macchina nuova si legge prima di cancellare qualunque cosa.
mkdir -p "$M" "$NUOVA"
mount -o ro "$P_ROOT" "$M"
NOME_TROVATO=$(cat "$M/etc/hostname" 2>/dev/null || true)
ID_TROVATO=$(cat "$M/etc/machine-id" 2>/dev/null || true)
# Se un ripristino si è interrotto, in etc/netplan può esserci già la rete della
# VPS vecchia: quella giusta è stata messa da parte subito dopo la formattazione.
if ls "$M"/etc/vps-trasloco/rete-nuova/*.yaml >/dev/null 2>&1; then
  cp -a "$M"/etc/vps-trasloco/rete-nuova/*.yaml "$NUOVA"/
  INTERROTTA=$([ -e "$M/etc/vps-trasloco/completo" ] || echo si)
elif [ "$ID_TROVATO" != "$(val machine_id)" ]; then
  cp -a "$M"/etc/netplan/*.yaml "$NUOVA"/ 2>/dev/null || true
fi
umount "$M"
# Gli UUID dei dischi non bastano: due VPS nate dalla stessa immagine li hanno uguali.
[ "$ID_TROVATO" != "$(val machine_id)" ] || [ "${INTERROTTA:-}" = si ] || [ "${GIA_RIPRISTINATA:-}" = si ] \
  || errore "su $DISCO c'è già questa stessa VPS (l'originale o un ripristino precedente). Se è un ripristino da rifare, aggiungi --rifai."
ls "$NUOVA"/*.yaml >/dev/null 2>&1 \
  || errore "non trovo la configurazione di rete (netplan) della macchina nuova. Reinstalla Ubuntu dal pannello, avviala una volta, poi torna in emergenza."

if [ "$AZIONE" = controlla ]; then
  [ "${INTERROTTA:-}" != si ] || echo "Un ripristino precedente si è interrotto: riparto da capo."
  echo "Disco da riscrivere: $DISCO ($(lsblk -dnro SIZE "$DISCO")), ora contiene «${NOME_TROVATO:-senza nome}»"
  echo "Avvio: $([ -d /sys/firmware/efi ] && echo UEFI || echo BIOS), di partenza: $(val avvio | tr '[:lower:]' '[:upper:]')"
  exit 0
fi

# --- da qui in poi si scrive -------------------------------------------------
SEGRETI=${3:?manca il file dei segreti}
leggi_segreti "$SEGRETI"
: "${COPIA:?manca il codice della copia}"

dico "Preparo il disco $DISCO"
# Stessi identificativi di prima: fstab, GRUB e initramfs restano validi.
mkfs.ext4 -q -F -U "$(val root_uuid)" -L "$(val root_label)" "$P_ROOT"
mount "$P_ROOT" "$M"
mkdir -p "$M/etc/vps-trasloco/rete-nuova"
cp -a "$NUOVA"/*.yaml "$M/etc/vps-trasloco/rete-nuova/"; sync
if [ -n "$P_BOOT" ]; then
  mkfs.ext4 -q -F -U "$(val boot_uuid)" -L "$(val boot_label)" "$P_BOOT"
  mkdir -p "$M/boot"; mount "$P_BOOT" "$M/boot"
fi
if [ -n "$P_EFI" ]; then
  mkdir -p "$M/boot/efi"; mount "$P_EFI" "$M/boot/efi"
  find "$M/boot/efi" -mindepth 1 -delete
fi

dico "Rimetto i file"
# Il sistema di emergenza vive tutto in RAM: restic deve lasciarne libera un po'.
GOMEMLIMIT=$(awk '/^MemTotal/{print int($2 * 0.5)}' /proc/meminfo)KiB; export GOMEMLIMIT
CACHE=$M/.vps-trasloco-cache; mkdir -p "$CACHE"
"$QUI/restic" --cache-dir "$CACHE" --no-lock restore "$COPIA" --target "$M" --sparse --verify
rm -rf "$CACHE"

dico "Adatto il sistema alla macchina nuova"
for d in proc sys dev run mnt media; do mkdir -p "$M/$d"; done
install -d -m 1777 "$M/tmp" "$M/var/tmp"
# Sotto /dev c'è un altro filesystem, quindi la copia non vede questi due.
[ -e "$M/dev/console" ] || mknod -m 600 "$M/dev/console" c 5 1
[ -e "$M/dev/null" ]    || mknod -m 666 "$M/dev/null" c 1 3

rm -f "$M"/etc/netplan/*.yaml "$M"/etc/netplan/*.yml
cp -a "$NUOVA"/*.yaml "$M/etc/netplan/"
chmod 600 "$M"/etc/netplan/*.yaml
echo "Rete: tenuta quella della macchina nuova"
# Per cloud-init questa è una macchina mai vista: al primo avvio rifarebbe nome,
# chiavi SSH e rete.
if [ -d "$M/etc/cloud" ]; then touch "$M/etc/cloud/cloud-init.disabled"; echo "cloud-init: disattivato"; fi

SWAP=$(val swapfile)
if [ -n "$SWAP" ]; then
  fallocate -l "$(val swapfile_byte | awk '{print $1 + 4096}')" "$M$SWAP"
  chmod 600 "$M$SWAP"; chroot "$M" mkswap -q "$SWAP" >/dev/null
  echo "Swap: ricreato $SWAP"
fi

# I servizi restano spenti finché non si lancia `movemybox accendi`: con due VPS
# accese insieme, notifiche e lavori programmati partirebbero due volte.
silenzia "$M"
printf 'copia=%s\nripristinata=%s\n' "$COPIA" "$(date -Is)" > "$M/etc/vps-trasloco/ripristino"
echo "Servizi: ${#SILENZIATE[@]} in attesa di «accendi»"

dico "Rendo avviabile il disco"
for d in dev proc sys; do mount --bind "/$d" "$M/$d"; done
# Avvio BIOS: il codice di GRUB sta fuori dai file, va riscritto. Per l'avvio
# UEFI bastano i file della partizione EFI, già rimessi dalla copia.
if [ -d "$M/usr/lib/grub/i386-pc" ]; then
  chroot "$M" grub-install --target=i386-pc "$DISCO"
fi
mapfile -t ATTESI < <(attesi_all_avvio)
if [ -n "$P_EFI" ]; then
  ID_EFI=$(val efi_uuid)
  # Le prime copie non lo annotavano: lo dice l'initramfs.
  [ -n "$ID_EFI" ] || ID_EFI=$(printf '%s\n' "${ATTESI[@]}" | grep -xE '[0-9A-F]{4}-[0-9A-F]{4}' | head -1 || true)
  if [ -n "$ID_EFI" ] && [ "$(blkid -p -s UUID -o value "$P_EFI")" != "$ID_EFI" ]; then
    umount "$M/boot/efi"; imposta_id_fat "$P_EFI" "$ID_EFI"; mount "$P_EFI" "$M/boot/efi"
    echo "Partizione EFI: identificativo originale $ID_EFI"
  fi
fi
PRESENTI=$(for p in $(lsblk -nrpo NAME,TYPE "$DISCO" | awk '$2=="part"{print $1}'); do blkid -p -s UUID -o value "$p" || true; done)
for id in "${ATTESI[@]}"; do
  grep -qxF "$id" <<<"$PRESENTI" || errore "l'avvio aspetta il disco $id, che qui non c'è: la macchina non partirebbe."
done
if [ "${#ATTESI[@]}" -gt 0 ]; then echo "Dischi attesi all'avvio: ${#ATTESI[@]}, tutti presenti"
else echo "Dischi attesi all'avvio: nessuno indicato, controllo saltato"; fi
chroot "$M" update-grub 2>&1 | grep -vi 'os-prober' || true

touch "$M/etc/vps-trasloco/completo"
sync; smonta; trap - EXIT
dico "Ripristino completato: riavvia la macchina normalmente"
