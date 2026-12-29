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
M=/mnt/movemybox
NUOVA=$QUI/network
# shellcheck source=lib/comune.sh
. "$QUI/comune.sh"

dico()   { printf '\n\033[1m== %s\033[0m\n' "$*"; }
errore() { echo "ERROR: $*" >&2; exit 1; }
val()    { sed -n "s/^$1=//p" "$INV/disk.txt" | head -1; }

[ "$(id -u)" = 0 ] || errore "root permissions are required."
for c in lsblk blkid mkfs.ext4 mount chroot findmnt od dd; do
  command -v "$c" >/dev/null || errore "the rescue system lacks the command $c."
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
[ "${#R[@]}" = 1 ] || errore "expected exactly one '$(val root_label)' partition, found ${#R[@]}. Install Ubuntu from the provider's panel first, then boot into rescue mode again."
P_ROOT=${R[0]}
DISCO=/dev/$(lsblk -nro PKNAME "$P_ROOT" | head -1)
P_BOOT=""; P_EFI=""
[ -n "$(val boot_label)" ] && P_BOOT=$(trova_partizione "$(val boot_label)" "$DISCO" | head -1)
[ -n "$(val efi_label)" ]  && P_EFI=$(trova_partizione "$(val efi_label)" "$DISCO" | head -1)
[ -z "$(val boot_label)" ] || [ -n "$P_BOOT" ] || errore "the '$(val boot_label)' partition is missing: install the same version of Ubuntu as the original VPS."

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
  [ "$(blkid -p -s UUID -o value "$1")" = "$2" ] || errore "cannot give $1 the identifier $2."
}

# Gli identificativi dei dischi che l'initramfs aspetta: se ne manca uno, la
# macchina resta ferma all'avvio. Con initramfs-tools (Ubuntu fino alla 25.04)
# non ci sono e l'elenco è vuoto.
attesi_all_avvio() {
  local i
  chroot "$M" sh -c 'command -v lsinitrd' >/dev/null 2>&1 || return 0
  for i in "$M"/boot/initrd.img-*; do
    chroot "$M" lsinitrd "${i#"$M"}" 2>/dev/null || echo "WARNING: cannot read ${i#"$M"}" >&2
  done | sed -n 's/.*devexists-.*by-uuid\\x2f\([0-9A-Fa-f-]*\)\.sh.*/\1/p' | sort -u
}

# --- protezioni: questo disco si può davvero cancellare? --------------------
if [ -n "$(lsblk -nro MOUNTPOINT "$DISCO" | tr -d '\n')" ]; then
  errore "disk $DISCO is in use: the machine is not in rescue mode."
fi
MIEI=$(ip -o addr show | awk '{split($4,a,"/"); print a[1]}')
while read -r ip; do
  if grep -qxF "$ip" <<<"$MIEI"; then
    errore "this machine has the address of the original VPS ($ip): stopping."
  fi
done < "$INV/ip.txt"

GRANDE=$(lsblk -bndo SIZE "$P_ROOT")
SERVONO=$(( $(val root_usati) + 2 * 1024 * 1024 * 1024 ))
[ "$GRANDE" -gt "$SERVONO" ] || errore "disk too small: at least $((SERVONO / 1000000000)) GB are needed."

# La rete della macchina nuova si legge prima di cancellare qualunque cosa.
mkdir -p "$M" "$NUOVA"
mount -o ro "$P_ROOT" "$M"
NOME_TROVATO=$(cat "$M/etc/hostname" 2>/dev/null || true)
ID_TROVATO=$(cat "$M/etc/machine-id" 2>/dev/null || true)
# Se un ripristino si è interrotto, in etc/netplan può esserci già la rete della
# VPS vecchia: quella giusta è stata messa da parte subito dopo la formattazione.
# I secondi nomi sono quelli delle versioni fino alla 0.3.1.
MESSA_DA_PARTE=$M/etc/movemybox/network; FINITO=$M/etc/movemybox/complete
[ -d "$MESSA_DA_PARTE" ] || { MESSA_DA_PARTE=$M/etc/vps-trasloco/rete-nuova; FINITO=$M/etc/vps-trasloco/completo; }
if ls "$MESSA_DA_PARTE"/*.yaml >/dev/null 2>&1; then
  cp -a "$MESSA_DA_PARTE"/*.yaml "$NUOVA"/
  INTERROTTA=$([ -e "$FINITO" ] || echo si)
elif [ "$ID_TROVATO" != "$(val machine_id)" ]; then
  cp -a "$M"/etc/netplan/*.yaml "$NUOVA"/ 2>/dev/null || true
fi
umount "$M"
# Gli UUID dei dischi non bastano: due VPS nate dalla stessa immagine li hanno uguali.
[ "$ID_TROVATO" != "$(val machine_id)" ] || [ "${INTERROTTA:-}" = si ] || [ "${GIA_RIPRISTINATA:-}" = si ] \
  || errore "this same VPS is already on $DISCO (the original or an earlier restore). If it is a restore to redo, add --redo."
ls "$NUOVA"/*.yaml >/dev/null 2>&1 \
  || errore "cannot find the network configuration (netplan) of the new machine. Reinstall Ubuntu from the panel, boot it once, then go back to rescue mode."

if [ "$AZIONE" = controlla ]; then
  [ "${INTERROTTA:-}" != si ] || echo "An earlier restore was interrupted: starting over."
  echo "Disk to rewrite: $DISCO ($(lsblk -dnro SIZE "$DISCO")), now contains '${NOME_TROVATO:-unnamed}'"
  echo "Boot: $([ -d /sys/firmware/efi ] && echo UEFI || echo BIOS), original: $(val avvio | tr '[:lower:]' '[:upper:]')"
  exit 0
fi

# --- da qui in poi si scrive -------------------------------------------------
SEGRETI=${3:?missing secrets file}
leggi_segreti "$SEGRETI"
: "${COPIA:?missing copy code}"

dico "Preparing disk $DISCO"
# Stessi identificativi di prima: fstab, GRUB e initramfs restano validi.
mkfs.ext4 -q -F -U "$(val root_uuid)" -L "$(val root_label)" "$P_ROOT"
mount "$P_ROOT" "$M"
mkdir -p "$M/etc/movemybox/network"
cp -a "$NUOVA"/*.yaml "$M/etc/movemybox/network/"; sync
if [ -n "$P_BOOT" ]; then
  mkfs.ext4 -q -F -U "$(val boot_uuid)" -L "$(val boot_label)" "$P_BOOT"
  mkdir -p "$M/boot"; mount "$P_BOOT" "$M/boot"
fi
if [ -n "$P_EFI" ]; then
  mkdir -p "$M/boot/efi"; mount "$P_EFI" "$M/boot/efi"
  find "$M/boot/efi" -mindepth 1 -delete
fi

dico "Putting the files back"
# Il sistema di emergenza vive tutto in RAM: restic deve lasciarne libera un po'.
GOMEMLIMIT=$(awk '/^MemTotal/{print int($2 * 0.5)}' /proc/meminfo)KiB; export GOMEMLIMIT
CACHE=$M/.movemybox-cache; mkdir -p "$CACHE"
# /etc/movemybox: gli appunti di questo ripristino, che una copia fatta con lo script della 0.3.1 può avere.
"$QUI/restic" --cache-dir "$CACHE" --no-lock restore "$COPIA" --target "$M" --exclude /etc/movemybox --sparse --verify
rm -rf "$CACHE"

dico "Adapting the system to the new machine"
for d in proc sys dev run mnt media; do mkdir -p "$M/$d"; done
install -d -m 1777 "$M/tmp" "$M/var/tmp"
# Sotto /dev c'è un altro filesystem, quindi la copia non vede questi due.
[ -e "$M/dev/console" ] || mknod -m 600 "$M/dev/console" c 5 1
[ -e "$M/dev/null" ]    || mknod -m 666 "$M/dev/null" c 1 3

rm -f "$M"/etc/netplan/*.yaml "$M"/etc/netplan/*.yml
cp -a "$NUOVA"/*.yaml "$M/etc/netplan/"
chmod 600 "$M"/etc/netplan/*.yaml
echo "Network: kept the one of the new machine"
# Per cloud-init questa è una macchina mai vista: al primo avvio rifarebbe nome,
# chiavi SSH e rete.
if [ -d "$M/etc/cloud" ]; then touch "$M/etc/cloud/cloud-init.disabled"; echo "cloud-init: disabled"; fi

SWAP=$(val swapfile)
if [ -n "$SWAP" ]; then
  fallocate -l "$(val swapfile_byte | awk '{print $1 + 4096}')" "$M$SWAP"
  chmod 600 "$M$SWAP"; chroot "$M" mkswap -q "$SWAP" >/dev/null
  echo "Swap: recreated $SWAP"
fi

# I servizi restano spenti finché non si lancia `movemybox start`: con due VPS
# accese insieme, notifiche e lavori programmati partirebbero due volte.
silenzia "$M"
printf 'copy=%s\nrestored=%s\n' "$COPIA" "$(date -Is)" > "$M/etc/movemybox/services-off"
echo "Services: ${#SILENZIATE[@]} waiting for 'start'"

dico "Making the disk bootable"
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
    echo "EFI partition: original identifier $ID_EFI"
  fi
fi
PRESENTI=$(for p in $(lsblk -nrpo NAME,TYPE "$DISCO" | awk '$2=="part"{print $1}'); do blkid -p -s UUID -o value "$p" || true; done)
for id in "${ATTESI[@]}"; do
  grep -qxF "$id" <<<"$PRESENTI" || errore "the boot waits for disk $id, which is not here: the machine would not start."
done
if [ "${#ATTESI[@]}" -gt 0 ]; then echo "Disks expected at boot: ${#ATTESI[@]}, all present"
else echo "Disks expected at boot: none listed, check skipped"; fi
chroot "$M" update-grub 2>&1 | grep -vi 'os-prober' || true

touch "$M/etc/movemybox/complete"
sync; smonta; trap - EXIT
dico "Restore complete: reboot the machine normally"
