#!/usr/bin/env python3
"""Imita ./movemybox per provare l'interfaccia in pochi secondi, senza macchine:
stesse scritte e stesse domande, nessuna azione. FINTO_PASSO = secondi per passo.
FINTO_GUASTO=si fa fallire l'azione a metà. FINTO_VECCHIO=si: la VPS ha ancora lo script
italiano, come quelle autorizzate alle copie programmate con una versione fino alla 0.2.0."""
import getpass, json, os, signal, sys, time
from datetime import datetime, timedelta
P = float(os.environ.get("FINTO_PASSO", 1)); GUASTO = os.environ.get("FINTO_GUASTO") == "si"
sulla_vps = lambda nuovo, vecchio: vecchio if os.environ.get("FINTO_VECCHIO") == "si" else nuovo
dire = lambda *r: print(*r, sep="\n", flush=True)
titolo = lambda t, u="== ": dire("", f"\033[1m{u}{t}\033[0m")
def barra(modello, giri=20, percento=True):
    for i in range(1, giri + 1):
        q = i / giri; s = int(q * 400)
        testo = modello.format(n=int(412380 * q), g=f"{18.500 * q:.3f}")
        print(f"\r\033[2K[{s // 60}:{s % 60:02}] " + (f"{q * 100:.2f}%  " if percento else "") + testo + "\r\n\r\033[2K/var/lib/docker/un/file\r\033[1A", end="", flush=True); time.sleep(P * 3 / giri)
    print("\r\033[2K", end="", flush=True)
def password(chiesta="[sudo: authenticate] Password: "):
    while getpass.getpass(chiesta) != "segreta": dire("sudo: Authentication failed, try again.")
signal.signal(signal.SIGINT, lambda *_: sys.exit(130)) # fermato: esce zitto, come il comando vero
a = sys.argv[1:]
if a[0] == "list":
    ieri = datetime.now().astimezone().replace(hour=13, minute=22, second=8) - timedelta(days=1)
    print(json.dumps([{"short_id": id, "time": (ieri - timedelta(days=g)).isoformat(), "hostname": "vmi0000001", "tags": ["movemybox", "good"], "summary": {"total_files_processed": f, "total_bytes_processed": b}}
                      for id, g, f, b in (("4f7c21ab", 0, 412380, 19864210432), ("a90e13d7", 7, 411906, 19731955712), ("1be5f0c2", 14, 409771, 19402817536))]))
elif a[0] == "keep": pass
elif a[0] == "move-copies":
    titolo(f"Copying to {a[1]}", ""); barra("{g} GiB / 18.500 GiB"); titolo("Reading the copies back in the new folder", ""); barra("{n} / 412380 packs"); titolo(f"The copies are now in {a[1]}", "")
elif a[0] == "authorize":
    time.sleep(P); password(); dire("Authorization removed: scheduled copies can no longer start." if "--remove" in a else "Authorized: ubuntu can run only /usr/local/lib/movemybox/scheduled-copy")
elif a[0] == "info": dire("copia=4f7c21ab", "sistema=Ubuntu 26.04.1 LTS", "nome=vmi0000001", "avvio=bios", "root_usati=24159191040", "ip=192.0.2.10", "container=18",
    *(f"sito={s}" for s in ("calendar.example.com", "cloud.example.com", "photos.example.com", "shop.example.com", "status.example.com")))
elif a[0] == "save":
    if "--live-only" not in a and "--scheduled" not in a:
        dire(f"At the end all the services of {a[1]} are stopped for the final copy: the sites")
        if input("Type 'yes' to continue: ") != "yes": sys.exit("ERROR: cancelled.")
    time.sleep(P)
    if "--scheduled" not in a: password()
    titolo(sulla_vps("Copying with the services running (the sites stay reachable)", "Copia a servizi accesi (i siti restano raggiungibili)"))
    barra("{n} files {g} GiB, total 412380 files 18.500 GiB, 0 errors ETA 2:00"); dire("Files: 40 new", "snapshot 537e0531 saved", "Duration: 400 seconds")
    if "--live-only" in a: titolo("Copy with the services running saved.", ""); sys.exit()
    titolo(sulla_vps("Inventory before the final copy", "Inventario prima della copia finale")); time.sleep(P); dire("  containers.txt    44 lines")
    titolo(sulla_vps("Stopping the services", "Fermo i servizi")); time.sleep(P); dire("Stopped: cron.service docker.socket docker.service")
    titolo(sulla_vps("Final copy with the services stopped (at most 20 minutes)", "Copia finale a servizi spenti (al massimo 20 minuti)")); barra("{n} files {g} GiB, total 412380 files 18.500 GiB, 0 errors")
    if "--leave-off" in a:
        titolo("Final copy done"); dire("The services stay off: waiting for the PC to read the copy back.")
        titolo("Reading the copy back on the PC to check it", ""); barra("{n} / 412380 packs"); titolo("Copy 4f7c21ab is ready", "")
        if GUASTO: sys.exit(f"ERROR: the copy is good, but the services of {a[1]} have started again: what they write from now on is not in the copy.")
        titolo("Original VPS left off", ""); sys.exit()
    titolo(sulla_vps("Services running again", "Servizi riaccesi")); dire("cron.service docker.service", sulla_vps("Services were off for 162 seconds", "Servizi spenti per 162 secondi")); time.sleep(P); dire(sulla_vps("Containers running again: 34 of 34", "Container di nuovo su: 34 su 34"))
    if GUASTO: dire(sulla_vps("The final copy FAILED (code 1). The services are running again.", "La copia finale NON è riuscita (codice 1). I servizi sono stati riaccesi."), "ERROR: the save failed. If the services were off, the VPS starts them again by itself."); sys.exit(1)
    titolo(sulla_vps("Final copy done", "Copia finale riuscita")); titolo("Reading the copy back on the PC to check it", ""); barra("{n} / 412380 packs"); dire("no errors were found"); titolo("Copy 4f7c21ab is ready", "")
elif a[0] == "restore":
    dire("ED25519 key fingerprint is: SHA256:Q2hpYXZlIGRpIHByb3ZhIGluIHVuIGxhYm9yYXRvcmlv")
    if input("Are you sure you want to continue connecting (yes/no/[fingerprint])? ") != "yes": sys.exit(1)
    password(f"root@{a[1]}'s password: "); titolo("Checking the new machine", ""); time.sleep(P)
    dire("Disk to rewrite: /dev/sda (200G), now contains 'vmi0000002'", "Boot: BIOS, original: BIOS", "Copy to restore: 4f7c21ab (vmi0000001)", "", "EVERYTHING on that disk will be erased.")
    if "--check-only" in a: dire("The machine is suitable. Nothing was changed."); sys.exit()
    if input("To confirm, type the address of the new machine: ") != a[1]: sys.exit("ERROR: cancelled: the address does not match.")
    titolo("Preparing disk /dev/sda"); time.sleep(P); titolo("Putting the files back"); barra("{n} files/dirs {g} GiB, total 412380 files/dirs 18.500 GiB")
    dire("Summary: Restored 503118 files/dirs (17.912 GiB) in 8:02", "verifying files in /mnt/movemybox"); barra("{n} / 410254 files verified")
    titolo("Adapting the system to the new machine"); time.sleep(P); titolo("Making the disk bootable"); time.sleep(P); titolo("Restore complete: reboot the machine normally")
elif a[0] == "start":
    password(); time.sleep(P); dire("Started: cron.service docker.service", "Waiting for the containers to be ready (at most 5 minutes)…"); time.sleep(P)
    dire("grafana: Up 4 minutes (healthy)", "gym_app: Exited (0) 2 weeks ago", "shop_app: Up 4 minutes (healthy)", "portainer: Up 4 minutes", "calendar_web: Up 4 minutes (healthy)", "uptime-kuma: Up 4 minutes (healthy)", "calendar-vpn-1: Up 4 minutes (unhealthy)", "shop-api-1: Up 4 minutes (healthy)")
elif a[0] == "verify":
    password(); time.sleep(P); titolo("Comparing with copy 4f7c21ab", "")
    v, x, n = "  \033[32m✓\033[0m ", "  \033[31m✗\033[0m ", "  \033[33m•\033[0m "
    dire(v + "Packages: 618 of 618", v + "Enabled services: 74 of 74", v + "Docker images: 16 of 16", v + "Volumes: 12 of 12", (x + "Containers (name, image, state): differences (< before, > after)\n      < portainer|portainer/portainer-ce|running" if GUASTO else v + "Containers (name, image, state): 18 of 18"), v + "Site responses: 9 of 9", v + "Database tables: 46 of 46",
         n + "Rows changed in 2 tables (normal where apps write by themselves):", "      shop-db-1|shop|public.visits: 3412 -> 3420", "      calendar-db-1|calendar|public.log: 968 -> 971", "", "To look at: 1." if GUASTO else "Everything matches."); sys.exit(1 if GUASTO else 0)
elif a[0] == "check": barra("{n} / 412380 packs"); dire("no errors were found")
