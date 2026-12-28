#!/usr/bin/env python3
"""Lancia il salvataggio come farebbe una persona: vero terminale, password di
sudo, e un guasto a scelta mentre i servizi sono spenti. Dentro il container:
prova-terminale.py normale|ctrlc|collegamento|congelato|chiuso"""
import os, pty, re, select, signal, subprocess, sys, time

modo = sys.argv[1]
def dentro(cmd):
    return subprocess.run(["bash", "laboratorio/lab.sh", "dentro", "2201", cmd], capture_output=True, text=True, timeout=30).stdout.strip()
def uccidi(sig, modello):
    subprocess.run(["pkill", sig, "-f", modello])
SERVIZI = "systemctl is-active docker cron finto-aggiornatore finto-backup.timer | sort -u | xargs"

os.environ["FERMO_MAX"] = "2"
pid, fd = pty.fork()
if pid == 0:
    os.execvp("bash", ["bash", "laboratorio/lab.sh", "movemybox", "2201", "save", "ubuntu@127.0.0.1"])

testo, password, rotto, limite = "", 0, None, time.time() + 170
while time.time() < limite:
    pronto, _, _ = select.select([fd], [], [], 0.2)
    if pronto:
        try: dati = os.read(fd, 65536)
        except OSError: break
        if not dati: break
        testo += dati.decode(errors="replace")
    if len(re.findall(r"(?i)password[^\n]*: ?", testo)) > password:
        password += 1; time.sleep(0.3); os.write(fd, b"segreta\n")
    if rotto is None and "Final copy with the services stopped" in testo and modo != "normale":
        time.sleep(1.5); rotto = time.time()
        print("docker al momento del guasto:", dentro("systemctl is-active docker"))
        if modo == "ctrlc": os.write(fd, b"\x03")
        elif modo == "chiuso": os.close(fd); os.kill(pid, signal.SIGHUP); break
        elif modo == "congelato": uccidi("-STOP", "rest-server")
        elif modo == "collegamento":
            for m in ("movemybox save", "^ssh: .*movemybox", "rest-server"): uccidi("-9", m)
if modo == "normale":
    print("password chieste:", password, "| copia pronta:", bool(re.search(r"Copy \w+ is ready", testo)), "| container:", re.findall(r"Containers running again[^\r\n]*", testo), "|", re.findall(r"Services were off for[^\r\n]*", testo))
    rotto = time.time()
esito = "NO  "
while time.time() - rotto < 100:
    if dentro(SERVIZI) == "active": esito = "ok  "; break
    time.sleep(1)
print(f"{esito} {modo}: servizi accesi dopo {time.time() - rotto:.0f} secondi")
uccidi("-9", "rest-server")
time.sleep(4)
print("     resti sulla VPS:", dentro("pgrep -fc '[r]estic|[s]alva.sh'; ls /var/tmp /dev/shm | grep -c vps-trasloco; systemctl list-timers --all | grep -c vps-trasloco").split())
if esito != "ok  ": print(testo[-1500:]); sys.exit(1)
