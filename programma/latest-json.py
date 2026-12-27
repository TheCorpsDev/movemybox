#!/usr/bin/env python3
"""Scrive latest.json, il file che il programma installato legge per sapere se c'è una versione nuova.
Uso: latest-json.py VERSIONE FILE_SIG [INDIRIZZO]"""
import datetime, json, pathlib, sys

versione, firma = sys.argv[1], pathlib.Path(sys.argv[2]).read_text().strip()
# L'indirizzo è quello della versione precisa: la firma vale solo per quel file.
url = sys.argv[3] if len(sys.argv) > 3 else f"https://github.com/TheCorpsDev/movemybox/releases/download/v{versione}/MoveMyBox-installa.exe"
ora = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
print(json.dumps({"version": versione, "pub_date": ora, "platforms": {"windows-x86_64": {"signature": firma, "url": url}}}, indent=2))
