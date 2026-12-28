#!/usr/bin/env python3
"""Copia un archivio di copie in un'altra cartella. Gira sul PC. Se si interrompe,
la volta dopo riprende da dov'era. Non cancella nulla. Uso: sposta.py DA A"""
import os, shutil, sys, time
from pathlib import Path

da, a = map(Path, sys.argv[1:])
leggibile = lambda n: f"{n / 2**30:.3f} GiB"
sue = lambda dove: {f.name for f in (dove / "snapshots").glob("*")}
if sue(a) - sue(da): sys.exit("ERROR: that folder contains copies that are no longer here: choose another one.")

file = [(f.relative_to(da), f.stat().st_size) for f in da.rglob("*") if f.is_file() and f.relative_to(da).parts[0] != "locks"]
# Prima i dati, per ultimo ciò che li rende visibili: a metà non deve sembrare finita.
ordine = {"data": 0, "index": 1, "keys": 2, "snapshots": 3, "config": 4}
file.sort(key=lambda x: (ordine.get(x[0].parts[0], 0), x[0]))
manca = [(f, n) for f, n in file if not (a / f).exists() or (a / f).stat().st_size != n]
totale, servono = sum(n for _, n in file), sum(n for _, n in manca)
a.mkdir(parents=True, exist_ok=True)
if shutil.disk_usage(a).free < servono + 2**30: sys.exit(f"ERROR: not enough space: {leggibile(servono + 2**30)} needed.")
for nome in ("data", "index", "keys", "snapshots", "locks"): (a / nome).mkdir(exist_ok=True)

inizio, fatti, detto = time.time(), totale - servono, 0
for f, n in manca:
    arrivo, meta = a / f, a / f.parent / ".incoming"
    arrivo.parent.mkdir(parents=True, exist_ok=True)
    meta.with_name(".in-arrivo").unlink(missing_ok=True)  # il nome di prima, se si era interrotto allora
    meta.unlink(missing_ok=True); shutil.copyfile(da / f, meta); os.replace(meta, arrivo)
    fatti += n
    if time.time() - detto > 0.5 or fatti == totale:
        detto = time.time(); s = int(detto - inizio)
        print(f"\r\033[2K[{s // 60}:{s % 60:02}] {100 * fatti / max(totale, 1):.2f}%  {leggibile(fatti)} / {leggibile(totale)}", end="\r", flush=True)
print(f"\r\033[2KCopied {len(manca)} files, {leggibile(servono)}, in {int(time.time() - inizio)} seconds")
