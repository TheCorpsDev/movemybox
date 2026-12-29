#!/usr/bin/env bash
# Fotografa lo stato della macchina in file di testo ordinati, per confrontare
# la VPS di partenza con quella ripristinata. Legge soltanto, non cambia nulla.
# Uso: inventario.sh CARTELLA   (come root)
set -uo pipefail
export LC_ALL=C

DEST=${1:?Uso: inventario.sh CARTELLA}
mkdir -p "$DEST" && chmod 700 "$DEST"
rm -f "$DEST"/*.txt

campo_fs() { findmnt -nro "$2" --target "$1" 2>/dev/null | head -1; }

# --- sistema e dischi --------------------------------------------------------
{
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "sistema=$PRETTY_NAME"
  echo "nome=$(hostname)"
  echo "architettura=$(uname -m)"
  echo "kernel=$(uname -r)"
} > "$DEST/system.txt"

{
  if [ -d /sys/firmware/efi ]; then echo "avvio=uefi"; else echo "avvio=bios"; fi
  echo "machine_id=$(cat /etc/machine-id)"
  echo "root_uuid=$(campo_fs / UUID)"
  echo "root_label=$(blkid -s LABEL -o value "$(campo_fs / SOURCE)")"
  echo "root_fs=$(campo_fs / FSTYPE)"
  echo "root_usati=$(df -B1 --output=used / | tail -1 | tr -d ' ')"
  if mountpoint -q /boot; then
    echo "boot_uuid=$(campo_fs /boot UUID)"
    echo "boot_label=$(blkid -s LABEL -o value "$(campo_fs /boot SOURCE)")"
    echo "boot_fs=$(campo_fs /boot FSTYPE)"
  fi
  if mountpoint -q /boot/efi; then
    echo "efi_label=$(blkid -s LABEL -o value "$(campo_fs /boot/efi SOURCE)")"
    echo "efi_uuid=$(campo_fs /boot/efi UUID)"
  fi
  swapon --show=NAME,TYPE,SIZE --bytes --noheadings | awk '$2=="file"{print "swapfile="$1"\nswapfile_byte="$3}'
} > "$DEST/disk.txt"

ip -o addr show scope global | awk '$2!~/^(docker|br-|veth)/{split($4,a,"/"); print a[1]}' | sort > "$DEST/ip.txt"

# --- pacchetti, servizi, utenti, porte --------------------------------------
dpkg-query -W -f '${binary:Package} ${Version}\n' 2>/dev/null | sort > "$DEST/packages.txt"
systemctl list-unit-files --state=enabled --no-legend --plain | awk '{print $1}' | sort > "$DEST/units.txt"
getent passwd | cut -d: -f1,3,4,6,7 | sort > "$DEST/users.txt"
# Fuori le porte locali scelte a caso dai programmi: cambiano a ogni avvio.
read -r CASUALE_MIN CASUALE_MAX < /proc/sys/net/ipv4/ip_local_port_range
ss -tlnpH | awk -v a="$CASUALE_MIN" -v b="$CASUALE_MAX" '
  { n=split($4,x,":"); if ($4 ~ /^(127\.|\[::1\])/ && x[n]>=a && x[n]<=b && $0 !~ /docker-proxy/) next; print $4 }
' | sort -u > "$DEST/ports.txt"
command -v ufw >/dev/null && ufw status 2>/dev/null > "$DEST/firewall.txt"

# --- Docker ------------------------------------------------------------------
# Senza Docker acceso l'inventario finisce qui: chi confronta lo segnala.
docker info >/dev/null 2>&1 || exit 0

docker ps -aq | xargs -r docker inspect \
  --format '{{.Name}}|{{.Config.Image}}|{{.Image}}|{{.State.Status}}|{{.HostConfig.RestartPolicy.Name}}' \
  | sed 's#^/##' | sort > "$DEST/containers.txt"
docker images --no-trunc --format '{{.Repository}}:{{.Tag}}|{{.ID}}' | sort -u > "$DEST/images.txt"
docker volume ls -q | sort > "$DEST/volumes.txt"
docker network ls -q | xargs -r docker network inspect \
  --format '{{.Name}}|{{.Driver}}|{{range .IPAM.Config}}{{.Subnet}} {{end}}' | sort > "$DEST/networks.txt"

# --- righe di ogni tabella ---------------------------------------------------
# Le password restano dentro i container: qui non vengono né lette né stampate.
conta_postgres() {
  docker exec -i "$1" sh -s <<'SH' 2>/dev/null
U=${POSTGRES_USER:-postgres}
psql -XAtq -U "$U" -d postgres -c "SELECT datname FROM pg_database WHERE NOT datistemplate" </dev/null |
while read -r db; do
  psql -XAtq -F '|' -U "$U" -d "$db" -c "SELECT current_database(), schemaname||'.'||relname, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', schemaname, relname), false, true, '')))[1]::text FROM pg_stat_user_tables" </dev/null
done
SH
}

conta_mysql() {
  docker exec -i "$1" sh -s <<'SH' 2>/dev/null
C=$(command -v mysql || command -v mariadb) || exit 1
prova() { MYSQL_PWD="$2" "$C" -u"$1" -N -B -e 'SELECT 1' </dev/null >/dev/null 2>&1; }
if   prova root "${MYSQL_ROOT_PASSWORD:-${MARIADB_ROOT_PASSWORD:-}}"; then U=root; P="${MYSQL_ROOT_PASSWORD:-${MARIADB_ROOT_PASSWORD:-}}"
elif prova root ""; then U=root; P=""
elif prova "${MYSQL_USER:-x}" "${MYSQL_PASSWORD:-}"; then U=$MYSQL_USER; P=$MYSQL_PASSWORD
else exit 1; fi
export MYSQL_PWD="$P"
"$C" -u"$U" -N -B -r -e "SET SESSION group_concat_max_len=10000000; SELECT CONCAT('SELECT ''', table_schema, '|', table_name, '|'', COUNT(*) FROM \`', table_schema, '\`.\`', table_name, '\`;') FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema NOT IN ('mysql','sys','performance_schema','information_schema')" </dev/null \
  | "$C" -u"$U" -N -B | tr -d '\t'
SH
}

: > "$DEST/databases.txt"
for c in $(docker ps --format '{{.Names}}' | sort); do
  # Conta il processo in esecuzione, non il programma installato: altre immagini
  # (backup, monitoraggio) contengono Postgres o MariaDB senza avviarli.
  case $(docker top "$c" -eo pid,comm 2>/dev/null | awk '$2~/^(postgres|mysqld|mariadbd)$/{print $2; exit}') in
    postgres)        r=$(conta_postgres "$c");;
    mysqld|mariadbd) r=$(conta_mysql "$c");;
    *) continue;;
  esac
  if [ -n "$r" ]; then sed "s#^#$c|#" <<<"$r"; else echo "$c|?|non leggibile|0"; fi  # non tradurre: confronta.sh lo cerca anche nelle copie già fatte
done | sort > "$DEST/databases.txt"

# --- risposta dei siti -------------------------------------------------------
# Chiede ogni dominio al proxy di questa macchina, qualunque sia il DNS.
for c in $(docker ps --format '{{.Names}}|{{.Image}}' | awk -F'|' '/nginx-proxy-manager/{print $1}'); do
  docker exec "$c" sh -c 'grep -hE "^ *server_name " /data/nginx/proxy_host/*.conf' 2>/dev/null \
    | sed 's/^ *server_name *//; s/;.*//' | tr ' ' '\n' | grep -v '^\*' | sort -u
done | awk 'NF{print $1, "https", 443; print $1, "http", 80}' \
  | xargs -r -P 8 -L 1 sh -c 'echo "$0|$1|$(curl -sk -o /dev/null -m 10 -w "%{http_code}" --resolve "$0:$2:127.0.0.1" "$1://$0/" </dev/null)"' \
  | sort > "$DEST/sites.txt"
exit 0
