#!/usr/bin/env bash
# Banco di prova: finte VPS dentro QEMU, dentro un container.
# Uso dal PC: laboratorio/lab.sh COMANDO   (vedi in fondo)
set -Eeuo pipefail
QUI=$(cd "$(dirname "$0")" && pwd); RADICE=$(dirname "$QUI"); C=movemybox-lab

if [ ! -e /.dockerenv ]; then
  if [ "${1:-}" = guardia ]; then   # spegne la prova se il PC resta senza memoria
    poca=0
    while docker container inspect "$C" >/dev/null 2>&1; do
      libera=$(awk '/^MemAvailable/{print int($2/1024)}' /proc/meminfo)
      if [ "$libera" -lt 450 ]; then poca=$((poca + 1)); else poca=0; fi
      if [ "$poca" -ge 5 ]; then echo "memoria del PC a $libera MB: spengo la prova"; docker kill "$C"; exit 1; fi
      sleep 3
    done; exit 0
  fi
  if [ "${1:-}" = spegni-tutto ]; then docker rm -f "$C" >/dev/null 2>&1 || true; exit 0; fi
  if ! docker container inspect "$C" >/dev/null 2>&1; then
    docker build -q -t "$C" "$QUI" >/dev/null
    # Le copie vere, se ci sono, servono al ripristino di prova della VPS vera.
    vere=(); . "$RADICE/lib/nomi.sh"; copie=$(dove_copie "$(dove_conf)")
    [ "${VERA:-}" != si ] || vere=(-v "$copie:/vere/copie" -v "$(trova "$(dove_conf)" key):/vere/key:ro")
    [ -z "${LAB_COPIE:-}" ] || vere+=(-v "$LAB_COPIE:/disco")   # per provare con le copie su un altro disco
    docker run -d --name "$C" --memory "${LAB_RAM:-3300m}" --memory-swap "${LAB_RAM:-3300m}" "${vere[@]}" --device /dev/kvm --user "$(id -u):$(id -g)" \
      --group-add "$(stat -c %g /dev/kvm)" -e HOME=/tmp/casa -v "$RADICE:/w" -w /w "$C" sleep infinity >/dev/null
    docker exec "$C" mkdir -p /tmp/casa/.ssh
  fi
  exec docker exec -e FERMO_MAX="${FERMO_MAX:-}" -e FIRMWARE="${FIRMWARE:-}" -e VERA="${VERA:-}" -e RAM="${RAM:-}" -e SU_DISCO="${LAB_COPIE:+si}" "$C" bash /w/laboratorio/lab.sh "$@"
fi

D=/w/laboratorio/dati; cd "$D"
[ -e id ] || ssh-keygen -q -t ed25519 -N '' -f id
export MOVEMYBOX_COPIES=$D/copie MOVEMYBOX_KEY=$D/key MOVEMYBOX_YES=yes
if [ "${VERA:-}" = si ]; then export MOVEMYBOX_COPIES=/vere/copie MOVEMYBOX_KEY=/vere/key; fi
if [ "${SU_DISCO:-}" = si ]; then export MOVEMYBOX_COPIES="/disco/Copie VPS"; fi
O="-i $D/id -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR"
export MOVEMYBOX_SSH_OPTIONS=$O

mac() { echo "52:54:00:00:00:0${1##*.}"; } # ogni rete finta ha la sua scheda

seme() { # seme NOME RETE: dati iniziali di una macchina
  local rete=$2
  cat > "$1.user" <<Y
#cloud-config
hostname: $1
disable_root: false
users:
  - {name: ubuntu, shell: /bin/bash, sudo: "ALL=(ALL) NOPASSWD:ALL", ssh_authorized_keys: ["$(cat id.pub)"]}
  - {name: root, ssh_authorized_keys: ["$(cat id.pub)"]}
Y
  printf 'instance-id: %s\nlocal-hostname: %s\n' "$1" "$1" > "$1.meta"
  if [ "$rete" = dhcp ]; then cloud-localds "$1.seme" "$1.user" "$1.meta"; return; fi
  cat > "$1.rete" <<Y
version: 2
ethernets:
  scheda: {match: {macaddress: "$(mac "$rete")"}, addresses: [$rete.15/24], routes: [{to: default, via: $rete.2}], nameservers: {addresses: [$rete.3]}}
Y
  cloud-localds -N "$1.rete" "$1.seme" "$1.user" "$1.meta"
}

avvia() { # avvia NOME PORTA_SSH RETE ISOLATA(on|off) RAM DISCO... (il primo è quello d'avvio)
  local nome=$1 porta=$2 rete=$3 isolata=$4 ram=$5; shift 5
  local dischi=() i=0 d
  for d in "$@"; do dischi+=(-drive "file=$d,format=$([[ $d = *.seme ]] && echo raw || echo qcow2),if=none,id=d$i,discard=unmap,cache=none" -device "scsi-hd,drive=d$i,bootindex=$((i+1))"); i=$((i+1)); done
  # shellcheck disable=SC2086
  qemu-system-x86_64 -name "$nome" -machine q35,accel=kvm -cpu host -smp 2 -m "$ram" ${FIRMWARE:-} \
    -device virtio-scsi-pci "${dischi[@]}" \
    -netdev "user,id=n0,net=$rete.0/24,dhcpstart=$rete.15,restrict=$isolata,hostfwd=tcp:127.0.0.1:$porta-:22" \
    -device "virtio-net-pci,netdev=n0,mac=$(mac "$rete")" -display none -serial "file:$nome.console" -pidfile "$nome.pid" -daemonize
  attendi "$porta" || { tail -20 "$nome.console"; return 1; }
}
come_il_provider() { # rete statica su eth0 e niente nomi nuovi, come sulle VPS vere
  dentro "$1" "bash -s $2" <<'R'
set -e; cloud-init status --wait >/dev/null || true
rm -f /etc/netplan/*
cat > /etc/netplan/50-cloud-init.yaml <<Y
# rete della macchina $(hostname)
network:
  version: 2
  ethernets:
    eth0: {addresses: [$1.15/24], routes: [{to: default, via: $1.2}], nameservers: {addresses: [$1.3]}}
Y
chmod 600 /etc/netplan/*
echo 'GRUB_CMDLINE_LINUX="net.ifnames=0 biosdevname=0"' > /etc/default/grub.d/90-provider.cfg
update-grub 2>/dev/null
R
}
attendi() {
  local i
  for i in $(seq 60); do
    # shellcheck disable=SC2086
    ssh $O -o ConnectTimeout=2 -p "$1" root@127.0.0.1 true 2>/dev/null && { echo "raggiungibile dopo ~${i} tentativi"; return 0; }; sleep 1
  done; echo "non risponde"; return 1
}
spegni() { # spegne con garbo
  [ -e "$1.pid" ] || return 0
  # shellcheck disable=SC2086
  ssh $O -p "$2" root@127.0.0.1 poweroff 2>/dev/null || true
  for _ in $(seq 40); do kill -0 "$(cat "$1.pid" 2>/dev/null)" 2>/dev/null || { rm -f "$1.pid"; return 0; }; sleep 0.5; done
  kill "$(cat "$1.pid")"; rm -f "$1.pid"
}
# shellcheck disable=SC2086
dentro() { local p=$1; shift; ssh $O -p "$p" root@127.0.0.1 "$@"; }
movemybox() { local p=$1; shift; MOVEMYBOX_SSH_OPTIONS="$O -p $p" /w/movemybox "$@"; }

case ${1:-} in
  vecchia)     # crea e riempie la VPS di partenza
    rm -f vecchia.qcow2; qemu-img create -q -f qcow2 -b base.img -F qcow2 vecchia.qcow2 20G
    seme vecchia 10.0.2; avvia vecchia 2201 10.0.2 off 1000 vecchia.qcow2 vecchia.seme
    come_il_provider 2201 10.0.2; spegni vecchia 2201
    avvia vecchia 2201 10.0.2 off 1000 vecchia.qcow2
    dentro 2201 'bash -s' < /w/laboratorio/prepara-vecchia.sh;;
  nuova)       # crea la VPS di arrivo, appena installata dal provider
    rm -f nuova.qcow2; qemu-img create -q -f qcow2 -b base.img -F qcow2 nuova.qcow2 "${2:-30G}"
    seme nuova 10.0.3; avvia nuova 2202 10.0.3 off 700 nuova.qcow2 nuova.seme
    come_il_provider 2202 10.0.3; dentro 2202 'cat /etc/netplan/*.yaml; lsblk -o NAME,SIZE,LABEL'
    # Ogni installazione vera ha una partizione EFI con il suo identificativo.
    dentro 2202 'umount /boot/efi && fatlabel -i /dev/sda15 1234ABCD >/dev/null; blkid -p -s UUID -o value /dev/sda15'; spegni nuova 2202;;
  emergenza)   # avvia il sistema di emergenza con attaccato il disco della nuova
    rm -f emergenza.qcow2; qemu-img create -q -f qcow2 -b emergenza.img -F qcow2 emergenza.qcow2 6G
    seme emergenza dhcp; shift; avvia emergenza 2203 10.0.3 on "${RAM:-800}" emergenza.qcow2 emergenza.seme nuova.qcow2 "$@";;
  entra)       # dopo il ripristino della VPS vera: chiave di prova sul disco di prova
    dentro 2203 'set -e; p=$(lsblk -nrpo NAME,LABEL | awk "\$2==\"cloudimg-rootfs\"{print \$1}"); mount "$p" /mnt; mkdir -p -m 700 /mnt/root/.ssh; cat >> /mnt/root/.ssh/authorized_keys; chmod 600 /mnt/root/.ssh/authorized_keys; umount /mnt' < id.pub;;
  avvia-nuova) # avvia la VPS ripristinata, senza accesso a internet
    avvia nuova 2202 10.0.3 on "${2:-1000}" nuova.qcow2;;
  avvia-vecchia) avvia vecchia 2201 10.0.2 off 1000 vecchia.qcow2;;
  spegni) case $2 in vecchia) p=2201;; nuova) p=2202;; emergenza) p=2203;; esac; spegni "$2" "$p";;
  dentro) shift; dentro "$@";;
  movemybox) shift; movemybox "$@";;
  prima)       # prima PORTA COMANDO…: come «movemybox», ma con il motore di una versione passata, in dati/prima
    p=$2; shift 2; MOVEMYBOX_COPIE=$MOVEMYBOX_COPIES MOVEMYBOX_CHIAVE=$MOVEMYBOX_KEY MOVEMYBOX_SI=si MOVEMYBOX_STRUMENTI=/w/tools MOVEMYBOX_SSH_OPZIONI="$O -p $p" "$D/prima/movemybox" "$@";;
  *) grep -E '^  [a-z-]+\) ' "$0";;
esac
