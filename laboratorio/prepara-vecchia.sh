#!/usr/bin/env bash
# Gira come root nella VPS finta «vecchia»: la riempie di cose difficili da copiare.
set -Eeuo pipefail
export DEBIAN_FRONTEND=noninteractive
touch /etc/cloud/cloud-init.disabled
echo "== swap"; fallocate -l 1G /swapfile; chmod 600 /swapfile; mkswap -q /swapfile; echo '/swapfile none swap sw 0 0' >> /etc/fstab; swapon /swapfile
echo "== docker"
install -d /etc/apt/keyrings; curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
. /etc/os-release
echo "deb [signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" > /etc/apt/sources.list.d/docker.list
apt-get update -qq; apt-get install -y -qq --no-install-recommends docker-ce docker-ce-cli containerd.io docker-compose-plugin acl attr >/dev/null
usermod -aG docker ubuntu

echo "== app"
mkdir -p /opt/apps/negozio /opt/apps/proxy
cat > /opt/apps/negozio/compose.yml <<'Y'
services:
  db:
    image: postgres:18-alpine
    restart: unless-stopped
    environment: {POSTGRES_USER: negozio, POSTGRES_PASSWORD: prova, POSTGRES_DB: negozio}
    volumes: [db:/var/lib/postgresql]
    healthcheck: {test: [CMD, pg_isready, -U, negozio], interval: 5s}
  mysql:
    image: mysql:8.0
    command: --innodb-buffer-pool-size=64M --performance-schema=OFF
    restart: unless-stopped
    environment: {MYSQL_ROOT_PASSWORD: prova, MYSQL_DATABASE: blog}
    volumes: [mysql:/var/lib/mysql]
    # Dalla rete: al primo avvio c'è un server provvisorio che risponde solo dal socket.
    healthcheck: {test: [CMD-SHELL, "mysqladmin ping -h127.0.0.1 -uroot -pprova"], interval: 5s, retries: 30}
  spento:
    image: alpine:3
    restart: unless-stopped
    command: sleep infinity
volumes: {db: {}, mysql: {}}
Y
# Un'immagine costruita qui, con file e cartelle cancellati da un livello
# all'altro: nei dischi di Docker diventano device e attributi speciali.
mkdir -p /opt/apps/proxy/build
cat > /opt/apps/proxy/build/Dockerfile <<'D'
FROM nginx:alpine
RUN mkdir -p /strati/a/b && echo uno > /strati/a/b/uno && echo due > /strati/due
RUN rm -r /strati/a && mkdir -p /strati/a && echo nuovo > /strati/a/nuovo && rm /strati/due
RUN mkdir -p /data/nginx/proxy_host && printf 'server {\n  listen 80;\n  server_name negozio.esempio.it;\n  location / { return 200 "ciao"; }\n}\n' > /data/nginx/proxy_host/1.conf && cp /data/nginx/proxy_host/1.conf /etc/nginx/conf.d/
D
cat > /opt/apps/proxy/compose.yml <<'Y'
services:
  npm:
    image: finto/nginx-proxy-manager:locale
    build: build
    restart: unless-stopped
    ports: ["80:80"]
Y
docker compose -f /opt/apps/proxy/compose.yml up -d --build --quiet-pull 2>&1 | tail -2
docker compose -f /opt/apps/negozio/compose.yml up -d --wait --quiet-pull 2>&1 | tail -3
docker stop -t 1 negozio-spento-1 >/dev/null
docker exec negozio-db-1 psql -q -U negozio -c "CREATE TABLE ordini AS SELECT g AS id, md5(g::text) AS nota FROM generate_series(1,50000) g; CREATE TABLE \"Nome Strano\"(x int); INSERT INTO \"Nome Strano\" VALUES (1),(2)"
docker exec -e MYSQL_PWD=prova negozio-mysql-1 mysql -uroot blog -e "CREATE TABLE articoli(id INT AUTO_INCREMENT PRIMARY KEY, t TEXT); INSERT INTO articoli(t) VALUES ('a'),('b'),('c')"

echo "== servizi scritti a mano"
cat > /etc/systemd/system/finto-aggiornatore.service <<'U'
[Unit]
After=docker.service
[Service]
ExecStart=/bin/sh -c 'while :; do date -Is >> /var/log/finto-aggiornatore.log; sleep 2; done'
Restart=always
[Install]
WantedBy=multi-user.target
U
printf '[Service]\nType=oneshot\nExecStart=/bin/sh -c "date -Is >> /var/log/finto-backup.log"\n' > /etc/systemd/system/finto-backup.service
printf '[Timer]\nOnCalendar=*:*:0/10\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/finto-backup.timer
systemctl daemon-reload; systemctl enable -q --now finto-aggiornatore.service finto-backup.timer
echo '* * * * * root date -Is >> /var/log/finto-cron.log' > /etc/cron.d/finto

echo "== file particolari"
D=/srv/particolari; mkdir -p "$D"; cd "$D"
echo ciao > normale; ln normale duro; ln -s /inesistente rotto; mkfifo coda; mknod disp c 0 0
echo x > "$(printf 'a capo\n e spazi èù')"; truncate -s 200M sparso; printf fine >> sparso
echo s > acl; setfacl -m u:daemon:rw acl; setfattr -n user.nota -v prova acl; setfattr -n trusted.nota -v segreta acl
cp /bin/true capace; setcap cap_net_raw+ep capace; cp /bin/true suid; chmod 4755 suid
echo u > altrui; chown 12345:54321 altrui; chmod 000 altrui; touch -d '2001-02-03 04:05:06.789' normale
echo "== avvio"
# Come dopo un aggiornamento del kernel su una VPS vera: da qui in poi l'avvio
# aspetta proprio le partizioni di questa macchina, EFI compresa.
update-initramfs -u -k all >/dev/null 2>&1
echo "dischi attesi: $(lsinitrd /boot/initrd.img | grep -c 'devexists-.*by-uuid')"
echo "== pronta"; docker ps -a --format '{{.Names}} {{.Status}}'
