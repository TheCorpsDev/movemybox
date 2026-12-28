#!/usr/bin/env python3
"""La finestra non aspetta di sapere quanto occupano le copie: lo chiede dopo, si conta una volta
sola e il numero resta scritto. Finge un disco lento. Quattro secondi, sul PC non cambia nulla.
Uso: laboratorio/prova-spazio.py"""
import importlib.util, json, os, sys, tempfile, threading, time
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
sys.dont_write_bytecode = True
ok = lambda testo: print("ok  ", testo)

with tempfile.TemporaryDirectory() as t:
    t = Path(t); copie = t / "copie"; conf = t / "conf"; conf.mkdir()
    os.environ.update(MOVEMYBOX_COPIE=str(copie), MOVEMYBOX_CHIAVE=str(conf / "chiave"), MOVEMYBOX_CONFIG_SSH=str(t / "ssh"),
                      MOVEMYBOX_COMANDO=str(RADICE / "laboratorio/finto-comando.py"), XDG_RUNTIME_DIR=str(t))
    (conf / "chiave").write_text("finta")

    def apri():  # come un programma appena avviato
        s = importlib.util.spec_from_file_location("server", RADICE / "interfaccia/server.py")
        m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m

    veloce, volte = os.walk, []
    def lento(dove): volte.append(dove); time.sleep(1.5); return veloce(dove)
    os.walk = lento

    m = apri(); assert m.spazio()["usati"] == 0 and not volte; ok("senza copie non c'è nulla da contare")
    for n in ("index", "snapshots", "data/00"): (copie / "vps" / n).mkdir(parents=True)
    (copie / "vps/config").write_bytes(b"x" * 100); (copie / "vps/data/00/pacco").write_bytes(b"x" * 5000)

    inizio = time.monotonic(); s = m.stato(); durata = time.monotonic() - inizio
    assert s["spazio"]["usati"] is None and s["spazio"]["liberi"] > 0 and not volte and durata < 1, (s["spazio"], durata); ok(f"la finestra ha la risposta in {durata * 1000:.0f} ms, senza contare")
    esiti = []; fili = [threading.Thread(target=lambda: esiti.append(m.occupati(aspetta=True))) for _ in range(3)]
    [f.start() for f in fili]; [f.join() for f in fili]
    assert esiti == [5100] * 3 and len(volte) == 1, (esiti, volte); ok("tre richieste insieme: contato una volta, totale giusto")
    assert m.stato()["spazio"]["usati"] == 5100 and apri().spazio()["usati"] == 5100 and len(volte) == 1; ok("alla prossima apertura il numero c'è già")

    time.sleep(0.02); (copie / "vps/snapshots/nuova").write_bytes(b"x" * 10); assert m.spazio()["usati"] is None; assert m.occupati(aspetta=True) == 5110; ok("dopo una copia nuova si riconta")
    (conf / "spazio.json").write_text("rotto"); assert m.spazio()["usati"] is None and m.occupati(aspetta=True) == 5110; json.loads((conf / "spazio.json").read_text()); ok("un file rovinato si riscrive")
print("PROVA SUPERATA")
