#!/usr/bin/env python3
"""Imita ./movemybox per provare l'interfaccia in pochi secondi, senza macchine:
stesse scritte e stesse domande, nessuna azione. FINTO_PASSO = secondi per passo.
FINTO_GUASTO=si fa fallire l'azione a metà."""
import getpass, json, os, sys, time
from datetime import datetime, timedelta
P = float(os.environ.get("FINTO_PASSO", 1)); GUASTO = os.environ.get("FINTO_GUASTO") == "si"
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
a = sys.argv[1:]
if a[0] == "elenco":
    ieri = datetime.now().astimezone().replace(hour=13, minute=22, second=8) - timedelta(days=1)
    print(json.dumps([{"short_id": id, "time": (ieri - timedelta(days=g)).isoformat(), "hostname": "vmi0000001", "tags": ["trasloco", "buona"], "summary": {"total_files_processed": f, "total_bytes_processed": b}}
                      for id, g, f, b in (("4f7c21ab", 0, 412380, 19864210432), ("a90e13d7", 7, 411906, 19731955712), ("1be5f0c2", 14, 409771, 19402817536))]))
elif a[0] == "tieni": pass
elif a[0] == "sposta":
    titolo(f"Copio in {a[1]}", ""); barra("{g} GiB / 18.500 GiB"); titolo("Rileggo le copie nella cartella nuova", ""); barra("{n} / 412380 packs"); titolo(f"Le copie ora stanno in {a[1]}", "")
elif a[0] == "autorizza":
    time.sleep(P); password(); dire("Autorizzazione tolta: le copie programmate non possono più partire." if "--togli" in a else "Autorizzato: ubuntu può lanciare solo /usr/local/lib/movemybox/copia-programmata")
elif a[0] == "scheda": dire("copia=4f7c21ab", "sistema=Ubuntu 26.04.1 LTS", "nome=vmi0000001", "avvio=bios", "root_usati=24159191040", "ip=192.0.2.10", "container=18",
    *(f"sito={s}" for s in ("agenda.example.com", "cloud.example.com", "foto.example.com", "negozio.example.com", "stato.example.com")))
elif a[0] == "salva":
    if "--solo-caldo" not in a and "--programmata" not in a:
        dire(f"Alla fine fermo tutti i servizi di {a[1]} per la copia finale: i siti")
        if input("Scrivi «si» per continuare: ") != "si": sys.exit("ERRORE: annullato.")
    time.sleep(P)
    if "--programmata" not in a: password()
    titolo("Copia a servizi accesi (i siti restano raggiungibili)")
    barra("{n} files {g} GiB, total 412380 files 18.500 GiB, 0 errors ETA 2:00"); dire("Files: 40 new", "snapshot 537e0531 saved", "Durata: 400 secondi")
    if "--solo-caldo" in a: titolo("Copia a servizi accesi salvata.", ""); sys.exit()
    titolo("Inventario prima della copia finale"); time.sleep(P); dire("  container.txt    44 righe")
    titolo("Fermo i servizi"); time.sleep(P); dire("Fermati: cron.service docker.socket docker.service")
    titolo("Copia finale a servizi spenti (al massimo 20 minuti)"); barra("{n} files {g} GiB, total 412380 files 18.500 GiB, 0 errors")
    if "--lascia-spenta" in a:
        titolo("Copia finale riuscita"); dire("I servizi restano spenti: aspetto che il PC rilegga la copia.")
        titolo("Rileggo la copia sul PC per controllarla", ""); barra("{n} / 412380 packs"); titolo("Copia 4f7c21ab pronta", "")
        if GUASTO: sys.exit(f"ERRORE: la copia è buona, ma i servizi di {a[1]} sono ripartiti: ciò che scrivono da adesso non è nella copia.")
        titolo("VPS di partenza lasciata spenta", ""); sys.exit()
    titolo("Servizi riaccesi"); dire("cron.service docker.service", "Servizi spenti per 162 secondi"); time.sleep(P); dire("Container di nuovo su: 34 su 34")
    if GUASTO: dire("La copia finale NON è riuscita (codice 1). I servizi sono stati riaccesi.", "ERRORE: salvataggio non riuscito. Se i servizi erano spenti, la VPS li riaccende da sola."); sys.exit(1)
    titolo("Copia finale riuscita"); titolo("Rileggo la copia sul PC per controllarla", ""); barra("{n} / 412380 packs"); dire("no errors were found"); titolo("Copia 4f7c21ab pronta", "")
elif a[0] == "ripristina":
    dire("ED25519 key fingerprint is: SHA256:Q2hpYXZlIGRpIHByb3ZhIGluIHVuIGxhYm9yYXRvcmlv")
    if input("Are you sure you want to continue connecting (yes/no/[fingerprint])? ") != "yes": sys.exit(1)
    password(f"root@{a[1]}'s password: "); titolo("Controllo la macchina nuova", ""); time.sleep(P)
    dire("Disco da riscrivere: /dev/sda (200G), ora contiene «vmi0000002»", "Avvio: BIOS, di partenza: BIOS", "Copia da rimettere: 4f7c21ab (vmi0000001)", "", "TUTTO il contenuto di quel disco verrà cancellato.")
    if "--solo-controllo" in a: dire("La macchina va bene. Non ho cambiato nulla."); sys.exit()
    if input("Per confermare riscrivi l'indirizzo della macchina nuova: ") != a[1]: sys.exit("ERRORE: annullato: l'indirizzo non corrisponde.")
    titolo("Preparo il disco /dev/sda"); time.sleep(P); titolo("Rimetto i file"); barra("{n} files/dirs {g} GiB, total 412380 files/dirs 18.500 GiB")
    dire("Summary: Restored 503118 files/dirs (17.912 GiB) in 8:02", "verifying files in /mnt/vps-trasloco"); barra("{n} / 410254 files verified")
    titolo("Adatto il sistema alla macchina nuova"); time.sleep(P); titolo("Rendo avviabile il disco"); time.sleep(P); titolo("Ripristino completato: riavvia la macchina normalmente")
elif a[0] == "accendi":
    password(); time.sleep(P); dire("Avviati: cron.service docker.service", "Aspetto che i container siano pronti (al massimo 5 minuti)…"); time.sleep(P)
    dire("grafana: Up 4 minutes (healthy)", "palestra_app: Exited (0) 2 weeks ago", "negozio_app: Up 4 minutes (healthy)", "portainer: Up 4 minutes", "agenda_web: Up 4 minutes (healthy)", "uptime-kuma: Up 4 minutes (healthy)", "agenda-vpn-1: Up 4 minutes (unhealthy)", "negozio-api-1: Up 4 minutes (healthy)")
elif a[0] == "verifica":
    password(); time.sleep(P); titolo("Confronto con la copia 4f7c21ab", "")
    v, x, n = "  \033[32m✓\033[0m ", "  \033[31m✗\033[0m ", "  \033[33m•\033[0m "
    dire(v + "Pacchetti: 618 su 618", v + "Servizi abilitati: 74 su 74", v + "Immagini Docker: 16 su 16", v + "Volumi: 12 su 12", (x + "Container (nome, immagine, stato): differenze (< prima, > dopo)\n      < portainer|portainer/portainer-ce|running" if GUASTO else v + "Container (nome, immagine, stato): 18 su 18"), v + "Risposta dei siti: 9 su 9", v + "Tabelle dei database: 46 su 46",
         n + "Righe cambiate in 2 tabelle (normale dove le app scrivono da sole):", "      negozio-db-1|negozio|public.visite: 3412 -> 3420", "      agenda-db-1|agenda|public.registro: 968 -> 971", "", "Da guardare: 1." if GUASTO else "Tutto corrisponde."); sys.exit(1 if GUASTO else 0)
elif a[0] == "controlla": barra("{n} / 412380 packs"); dire("no errors were found")
