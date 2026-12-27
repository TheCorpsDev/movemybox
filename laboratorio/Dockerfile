# Banco di prova: QEMU gira qui dentro, così sul PC non si installa niente.
FROM ubuntu:26.04
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      qemu-system-x86 qemu-utils ovmf cloud-image-utils openssh-client openssl python3 curl bzip2 shellcheck ca-certificates \
 && rm -rf /var/lib/apt/lists/*
