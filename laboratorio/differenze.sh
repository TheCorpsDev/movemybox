#!/usr/bin/env bash
# Gira nell'emergenza con attaccati sia il disco della vecchia sia quello della
# nuova: elenca OGNI differenza tra i due (contenuto, permessi, proprietari,
# date, collegamenti, ACL, attributi speciali di Docker).
set -Eeuo pipefail
DOVE=${1:-}   # per esempio /var/lib: senza, tutto il disco (qualche minuto)
vecchio=""; nuovo=""
for p in $(lsblk -nrpo NAME,TYPE | awk '$2=="part"{print $1}'); do
  [ "$(blkid -p -s LABEL -o value "$p")" = cloudimg-rootfs ] || continue
  mkdir -p /m; mount -o ro "$p" /m
  if [ -e /m/etc/vps-trasloco/completo ]; then nuovo=$p; else vecchio=$p; fi
  umount /m
done
echo "vecchio=$vecchio nuovo=$nuovo"
mkdir -p /nuovo; mount -o ro "$nuovo" /nuovo; mount -o ro "${nuovo%1}13" /nuovo/boot
mount -t tmpfs t /nuovo/mnt; mkdir /nuovo/mnt/v; mount -o ro "$vecchio" /nuovo/mnt/v; mount -o ro "${vecchio%1}13" /nuovo/mnt/v/boot
trap 'umount /nuovo/mnt/v/boot /nuovo/mnt/v /nuovo/mnt /nuovo/boot /nuovo' EXIT
# rsync arriva dal sistema ripristinato: l'emergenza potrebbe non averlo.
chroot /nuovo rsync -aHAXSnc --delete --itemize-changes --exclude=/mnt --exclude=/lost+found --exclude=/boot/lost+found "/mnt/v$DOVE/" "$DOVE/"
echo "file confrontati: $(find "/nuovo/mnt/v$DOVE" -xdev | wc -l)"
