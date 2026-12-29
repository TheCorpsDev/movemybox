#!/usr/bin/env python3
"""Interfaccia di MoveMyBox: una pagina servita solo a questo PC.

Non fa nulla di suo: lancia ./movemybox in un terminale finto, mostra ciò che
scrive e gli passa le risposte dell'utente. Le protezioni restano negli script.
Si avvia con `movemybox ui`. Basta Python, senza altri pacchetti.

Con `--programma` la pagina sta nella finestra di MoveMyBox per Windows: qui si
scrive una riga JSON per ogni novità e, quando stdin si chiude, si chiude tutto.
Così basta che il programma muoia, in qualsiasi modo, per non lasciare nulla.
"""
import codecs, fcntl, hashlib, hmac, json, os, pty, re, secrets, select, shutil, signal, struct
import subprocess, sys, termios, threading, time, urllib.request, webbrowser
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

QUI = Path(__file__).resolve().parent
COMANDO = os.environ.get("MOVEMYBOX_COMANDO", str(QUI.parent / "movemybox"))  # le prove ne usano uno finto
STRUMENTI = Path(os.environ.get("MOVEMYBOX_TOOLS") or os.environ.get("MOVEMYBOX_STRUMENTI") or QUI.parent / "tools")
CHIAVE_FISSA = os.environ.get("MOVEMYBOX_KEY") or os.environ.get("MOVEMYBOX_CHIAVE")
COPIE_FISSE = os.environ.get("MOVEMYBOX_COPIES") or os.environ.get("MOVEMYBOX_COPIE")
CONFIG_SSH = Path(os.environ.get("MOVEMYBOX_CONFIG_SSH", Path.home() / ".ssh/config"))
PORTA = int(os.environ.get("MOVEMYBOX_PORTA", 8750))
GETTONE = secrets.token_urlsafe(32)
PROGRAMMA = "--programma" in sys.argv[1:]
VERSIONE = (QUI.parent / "versione").read_text().strip()
APERTA = Path(os.environ.get("XDG_RUNTIME_DIR", "/tmp")) / f"movemybox-interfaccia-{os.getuid()}.json"

STATICI = {"/": ("index.html", "text/html; charset=utf-8"), "/stile.css": ("stile.css", "text/css; charset=utf-8"),
           "/app.js": ("app.js", "text/javascript; charset=utf-8"), "/lingue.js": ("lingue.js", "text/javascript; charset=utf-8"),
           "/icona.svg": ("icona.svg", "image/svg+xml"),
           "/onest.woff2": ("onest.woff2", "font/woff2")}

# Mai un trattino all'inizio: SSH lo prenderebbe per un'opzione.
MACCHINA = re.compile(r"(?:[A-Za-z0-9_][\w.-]{0,63}@)?[A-Za-z0-9][\w.:-]{0,252}")
CODICE = re.compile(r"[0-9a-f]{8,64}")

ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b[()][A-Z0-9]|\x1b[=>]")
ANSI_A_META = re.compile(r"\x1b(?:\[[0-9;?]*)?$")
AVANZAMENTO = re.compile(r"^\[(?:(\d+):)?(\d+):(\d+)\]\s+(?:([\d.]+)%\s+)?(.*)$")
QUANTITA = re.compile(r"([\d.]+) (B|[KMGT]iB)\b")
UNITA = {"B": 1, "KiB": 2**10, "MiB": 2**20, "GiB": 2**30, "TiB": 2**40}

DOMANDE = [  # ciò che gli script, sudo e SSH possono chiedere
    ("sudo", True, re.compile(r"^\[sudo[^\]]*\].*:\s*$")),
    ("password", True, re.compile(r"^.*'s password:\s*$")),
    ("frase", True, re.compile(r"^Enter passphrase for .*:\s*$")),
    ("impronta", False, re.compile(r"\(yes/no/\[fingerprint\]\)\?\s*$|^Please type 'yes', 'no' or the fingerprint:\s*$")),
    ("si", False, re.compile(r"^Type 'yes' to continue:\s*$")),
    ("indirizzo", False, re.compile(r"^To confirm, type the address of the new machine:\s*$")),
]


def racconta(**evento):  # al programma per Windows, se è lui ad averci aperto
    if not PROGRAMMA: return
    try: print(json.dumps(evento), flush=True)
    except (OSError, ValueError): pass  # il programma non c'è più: ci pensa la fine di stdin


# --- impostazioni: un file per cosa, nella cartella della chiave ---
# Fino alla 0.3.1 i nomi erano in italiano. La stessa ricerca sta in lib/nomi.sh.
DI_PRIMA = {"key": "chiave", "folder": "cartella", "keep": "tieni", "schedule.json": "programmate.json", "move.json": "trasloco.json", "space.json": "spazio.json"}


def piena(p):
    try: return p.stat().st_size > 0
    except OSError: return False


def conf():
    if CHIAVE_FISSA: return Path(CHIAVE_FISSA).parent
    nuova, prima = Path.home() / ".config/movemybox", Path.home() / ".config/vps-trasloco"
    for d in (nuova, prima):
        if piena(d / "key") or piena(d / "chiave"): return d
    return prima if prima.is_dir() and not nuova.is_dir() else nuova


def trova(nome):
    d = conf(); prima = d / DI_PRIMA[nome]
    return prima if prima.exists() and not (d / nome).exists() else d / nome


def chiave(): return Path(CHIAVE_FISSA) if CHIAVE_FISSA else trova("key")


def leggi(nome):
    try: dati = json.loads(trova(nome).read_text())
    except (OSError, ValueError): return {}
    return dati if isinstance(dati, dict) else {}


def scrivi(nome, dati):
    d = conf(); d.mkdir(parents=True, exist_ok=True)
    nuovo = d / f".{nome}.{secrets.token_hex(4)}"
    nuovo.write_text(json.dumps(dati, ensure_ascii=False)); os.replace(nuovo, d / nome)
    (d / DI_PRIMA[nome]).unlink(missing_ok=True)


def togli(nome):
    for n in (nome, DI_PRIMA[nome]): (conf() / n).unlink(missing_ok=True)


def cartella():
    """Dove stanno le copie: la può cambiare «movemybox move-copies» mentre siamo aperti."""
    if COPIE_FISSE: return Path(COPIE_FISSE)
    try: scelta = trova("folder").read_text().strip()
    except OSError: scelta = ""
    if scelta: return Path(scelta)
    nuova, prima = Path.home() / "movemybox-copies", Path.home() / "vps-copie"
    return prima if (prima / "vps/config").exists() and not (nuova / "vps/config").exists() else nuova


# Le azioni della pagina e i comandi che le fanno.
COMANDI = {"prepara": "setup", "controlla": "check", "salva": "save", "ripristina": "restore", "accendi": "start", "verifica": "verify",
           "autorizza": "authorize", "revoca": "authorize", "sposta": "move-copies"}


class Lavoro:
    """Un comando in corso. Vive nel server: la pagina si può chiudere e riaprire."""

    def __init__(self, azione, argomenti, macchina, alla_fine=None, trasloco=None):
        self.id, self.azione, self.macchina = secrets.token_hex(4), azione, macchina
        self.solo_caldo, self.programmata = "--live-only" in argomenti, "--scheduled" in argomenti
        self.lascia_spenta, self.controllo = "--leave-off" in argomenti, "--check-only" in argomenti
        self.trasloco, self._alla_fine = trasloco, alla_fine
        self.inizio, self.fine, self.codice, self.fermato = time.time(), None, None, False
        self.righe, self.avanzamento, self.domanda, self.versione = [], None, None, 0
        self.novita = threading.Condition()
        self._segreti, self._chieste, self._testo, self._barra, self._raccontato = [], {}, "", False, None
        self._decodifica = codecs.getincrementaldecoder("utf-8")("replace")
        self._fd, schiavo = pty.openpty()
        fcntl.ioctl(schiavo, termios.TIOCSWINSZ, struct.pack("HHHH", 50, 200, 0, 0))
        # setsid dà al comando un terminale suo: SSH e sudo chiedono lì le password,
        # e se questo programma muore il comando riceve la chiusura del terminale.
        self._processo = subprocess.Popen(["setsid", "--ctty", COMANDO, *argomenti], stdin=schiavo, stdout=schiavo,
                                          stderr=schiavo, env={**os.environ, "TERM": "xterm"})
        os.close(schiavo)
        with self.novita: self._avvisa()
        threading.Thread(target=self._leggi, daemon=True).start()

    # --- lettura del terminale ---
    def _leggi(self):
        ultimo = time.time()
        while True:
            pronto, _, _ = select.select([self._fd], [], [], 0.15)
            if pronto:
                try: dati = os.read(self._fd, 65536)
                except OSError: break
                if not dati: break
                ultimo = time.time()
                with self.novita: self._ricevi(self._decodifica.decode(dati))
            else:
                with self.novita: self._cerca_domanda(time.time() - ultimo)
                # Conta la fine del comando, non quella del terminale: la connessione
                # SSH condivisa può tenerlo aperto un po' di più.
                if self._processo.poll() is not None: break
        self._processo.wait()
        with self.novita:
            if self._testo.strip(): self._riga(self._testo)
            self.codice, self.fine, self.domanda = self._processo.returncode, time.time(), None
            self._segreti.clear()
            if self._alla_fine: self._alla_fine(self)
            self._avvisa()
        os.close(self._fd)

    def _ricevi(self, testo):
        self._testo += testo
        while (m := re.search(r"[\r\n]", self._testo)):
            riga, resto = self._testo[:m.start()], self._testo[m.end():]
            if m.group() == "\r" and not resto and not AVANZAMENTO.match(ANSI.sub("", riga)): break  # forse arriva \n
            self._testo = resto
            self._riga(riga)

    def _riga(self, grezza):
        titolo = grezza.lstrip().startswith("\x1b[1m")
        riga = ANSI.sub("", grezza).rstrip()
        for s in self._segreti: riga = riga.replace(s, "[hidden]")
        if (m := AVANZAMENTO.match(riga)):
            self._barra = True
            return self._avanza(m)
        if not riga.strip(): return
        if self._barra and riga.startswith("/"): return  # file che restic sta leggendo ora
        self._barra = False
        if self.domanda and self.domanda["testo"] == riga.strip(): return
        self.righe.append({"ora": time.time(), "titolo": titolo, "testo": riga.removeprefix("== ") if titolo else riga})
        if titolo: self.avanzamento = None
        self._avvisa()

    def _avanza(self, m):
        resto = m[5]
        if re.search(r"index files loaded|snapshots$", resto): return
        secondi = int(m[1] or 0) * 3600 + int(m[2]) * 60 + int(m[3])
        byte = [float(n) * UNITA[u] for n, u in QUANTITA.findall(resto)]
        percento = float(m[4]) if m[4] else (100 * byte[0] / byte[1] if len(byte) > 1 and byte[1] else None)
        self.avanzamento = {"percento": percento, "secondi": secondi, "verifica": "verified" in resto,
                            "fatti": byte[0] if len(byte) > 1 else None, "totale": byte[1] if len(byte) > 1 else None}
        self._avvisa()

    def _cerca_domanda(self, silenzio):
        if self.domanda or ANSI_A_META.search(self._testo): return
        testo = ANSI.sub("", self._testo).strip()
        if not testo or AVANZAMENTO.match(testo): return
        for tipo, segreta, modello in DOMANDE:
            if modello.search(testo): break
        else:
            if silenzio < 15 or not testo.endswith((":", "?")): return
            tipo, segreta = "altro", False
        volte = self._chieste[tipo] = self._chieste.get(tipo, 0) + 1
        self.domanda = {"n": sum(self._chieste.values()), "tipo": tipo, "segreta": segreta, "testo": testo, "di_nuovo": volte > 1}
        self._testo = ""
        self._avvisa()

    def _avvisa(self):
        self.versione += 1
        self.novita.notify_all()
        ora = "finito" if self.fine else "domanda" if self.domanda else "corre"
        if ora != self._raccontato: self._raccontato = ora; racconta(evento="lavoro", stato=ora)

    # --- comandi dalla pagina ---
    def rispondi(self, n, testo):
        with self.novita:
            if not self.domanda or self.domanda["n"] != n: return False
            if self.domanda["segreta"] and testo: self._segreti.append(testo)
            self.domanda = None
            self._avvisa()
        os.write(self._fd, testo.encode() + b"\n")
        return True

    def ferma(self):  # come Ctrl+C nel terminale: gli script sanno rimettere tutto a posto
        with self.novita:
            if self.fine: return
            self.fermato = True; self.domanda = None
            self._avvisa()
        os.write(self._fd, b"\x03")

    def chiudi_terminale(self):  # come chiudere la finestra: la VPS riaccende da sola i servizi
        if self.fine is None:
            try: os.killpg(self._processo.pid, signal.SIGHUP)
            except ProcessLookupError: pass

    def descrivi(self, da=0):
        return {"id": self.id, "azione": self.azione, "macchina": self.macchina, "solo_caldo": self.solo_caldo, "programmata": self.programmata,
                "lascia_spenta": self.lascia_spenta, "controllo": self.controllo, "trasloco": self.trasloco, "inizio": self.inizio, "fine": self.fine,
                "codice": self.codice, "fermato": self.fermato, "versione": self.versione, "adesso": time.time(),
                "avanzamento": self.avanzamento, "domanda": self.domanda, "da": da, "righe": self.righe[da:]}


lavoro, serratura, schede = None, threading.Lock(), {}


def chiedi_al_comando(*argomenti):
    r = subprocess.run([COMANDO, *argomenti], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=60)
    if r.returncode: raise RuntimeError((r.stderr.strip().splitlines() or ["the command failed"])[-1].removeprefix("ERROR: "))
    return r.stdout


def strumenti():
    return all((STRUMENTI / nome).exists() for nome in ("restic", "rest-server"))


def copie():
    if not (cartella() / "vps/config").exists() or not chiave().exists() or not strumenti(): return []
    elenco = json.loads(chiedi_al_comando("list", "--json")) or []
    return [{"codice": c["short_id"], "quando": c["time"], "nome": c["hostname"], "buona": bool({"good", "buona"} & set(c.get("tags") or [])),
             "file": c.get("summary", {}).get("total_files_processed"), "byte": c.get("summary", {}).get("total_bytes_processed")}
            for c in sorted(elenco, key=lambda c: c["time"], reverse=True)]


def scheda(codice):
    if codice not in schede:
        dati = {"ip": [], "sito": []}
        for riga in chiedi_al_comando("info", codice).splitlines():
            nome, _, valore = riga.partition("=")
            if nome in ("ip", "sito"): dati[nome].append(valore)
            elif valore: dati[nome] = valore
        schede[codice] = dati
    return schede[codice]


def macchine():
    """I nomi di ~/.ssh/config, con l'indirizzo a cui portano adesso."""
    try: testo = CONFIG_SSH.read_text()
    except OSError: return []
    nomi = [n for r in re.findall(r"(?im)^\s*Host\s+(.+)$", testo) for n in r.split() if MACCHINA.fullmatch(n)]
    trovate = []
    for nome in dict.fromkeys(nomi):
        r = subprocess.run(["ssh", "-F", str(CONFIG_SSH), "-G", nome], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
        indirizzo = re.search(r"(?m)^hostname (.+)$", r.stdout)
        trovate.append({"nome": nome, "indirizzo": indirizzo[1] if indirizzo else ""})
    return trovate


conta_uno = threading.Lock()


def occupati(aspetta=False):
    """Quanti byte occupano le copie. Contare i file su un disco di Windows dura secondi: il numero resta
    scritto, e si rifà solo se le copie sono cambiate. Senza «aspetta», None vuol dire che va contato."""
    copie_in = cartella()
    def noto(): return d.get("usati") if (d := leggi("space.json")).get("segno") == segno else None
    try: segno = [str(copie_in), *(os.stat(copie_in / "vps" / n).st_mtime_ns for n in ("index", "snapshots"))]
    except OSError: return 0
    if (usati := noto()) is not None or not aspetta: return usati
    with conta_uno:
        if (usati := noto()) is not None: return usati  # lo ha appena contato un'altra richiesta
        usati = 0
        for dove, _, nomi in os.walk(copie_in):
            for nome in nomi:
                try: usati += os.lstat(os.path.join(dove, nome)).st_size
                except OSError: pass  # i blocchi di restic vanno e vengono
        try: scrivi("space.json", {"segno": segno, "usati": usati})
        except OSError: pass
    return usati


def spazio():
    # Dentro WSL lo spazio libero vero è quello del disco di Windows.
    copie_in = cartella(); dove = copie_in if copie_in.exists() else Path.home()
    liberi, disco = shutil.disk_usage(dove).free, lettera(copie_in)
    if not disco and Path("/mnt/c/Windows").exists():
        su_c = shutil.disk_usage("/mnt/c").free
        if su_c < liberi: liberi, disco = su_c, "C:"
    return {"usati": occupati(), "liberi": liberi, "disco": disco}


def lettera(p):
    m = re.match(r"/mnt/([a-z])(/|$)", str(p))
    return m[1].upper() + ":" if m else ""


def dischi():
    """I dischi di Windows collegati adesso, con lo spazio libero."""
    trovati = []
    for d in sorted(Path("/mnt").glob("[a-z]")):
        try:
            if os.path.ismount(d) and (s := shutil.disk_usage(d)).total: trovati.append({"nome": lettera(d), "liberi": s.free, "totale": s.total})
        except OSError: pass
    return trovati


def breve(p):
    if (l := lettera(p)): return l + (str(p)[6:].replace("/", "\\") or "\\")
    return str(p).replace(str(Path.home()), "~", 1)


def quante():
    try: n = trova("keep").read_text().strip()
    except OSError: n = ""
    return int(n) if re.fullmatch(r"[1-9]\d{0,2}", n) else 0  # 0: tutte


def stato():
    copie_in = cartella()
    collegata = not lettera(copie_in) or os.path.ismount(f"/mnt/{str(copie_in)[5]}")
    return {"copie": copie(), "macchine": macchine(), "spazio": spazio(), "cartella": breve(copie_in), "collegata": collegata,
            "sparita": collegata and not COPIE_FISSE and trova("folder").exists() and not (copie_in / "vps/config").exists(),
            "fissa": bool(COPIE_FISSE), "dischi": dischi(), "tieni": quante(), "versione": VERSIONE,
            "programmate": descrivi_programmate(), "trasloco": leggi("move.json") or None,
            "chiave": {"percorso": breve(chiave()), "esiste": chiave().exists()}, "strumenti": strumenti(), "config": breve(CONFIG_SSH),
            "programma": PROGRAMMA, "windows": bool(windows("notepad.exe")), "comando": comando_nel_terminale(),
            "lavoro": lavoro.descrivi() if lavoro else None}


# --- cose del PC: file da aprire in Windows, comando nel terminale ---
def windows(nome):
    # Si passa da /init: a volte WSL perde la registrazione dei programmi di
    # Windows, e lanciarli da soli fallirebbe.
    return shutil.which(nome, path="/mnt/c/Windows:/mnt/c/windows") if Path("/init").exists() else None


def lancia_windows(nome, *argomenti):
    subprocess.run(["/init", windows(nome), nome, *argomenti], cwd="/mnt/c", timeout=15, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def mostra(cosa):
    """Apre in Windows una di queste cose, e nient'altro."""
    nome, dove = {"chiave": ("notepad.exe", chiave()), "config": ("notepad.exe", CONFIG_SSH), "copie": ("explorer.exe", cartella())}.get(cosa, (None, None))
    if not nome or not windows(nome): raise ValueError("This cannot be opened from here.")
    if not dove.exists(): raise ValueError(f"{breve(dove)} does not exist.")
    percorso = subprocess.run(["wslpath", "-w", str(dove)], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10, check=True).stdout.strip()
    # Blocco note resta aperto finché serve: qui non si aspetta che si chiuda.
    threading.Thread(target=apri_in_windows, args=(nome, percorso), daemon=True).start()


def apri_in_windows(nome, percorso):
    try: lancia_windows(nome, percorso)
    except (OSError, subprocess.SubprocessError): pass


INSTALLA = QUI.parent / "install.sh"


def comando_nel_terminale():
    """Se «movemybox» si può scrivere in un terminale. None: questa copia non è installata."""
    dati = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "movemybox"
    if dati not in QUI.parents: return None
    c = Path.home() / ".local/bin/movemybox"
    return c.is_symlink() and os.readlink(c).startswith(f"{dati}/")


def cambia_comando(attivo):
    r = subprocess.run([str(INSTALLA), *([] if attivo else ["--remove-command"])], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=30)
    if r.returncode: raise ValueError((r.stderr.strip().splitlines() or ["That did not work."])[-1].removeprefix("ERROR: "))


# --- copie programmate: l'orario lo tiene Windows, ma se è il momento lo si decide qui ---
def impronta_chiave():
    try: return hashlib.sha256(chiave().read_text().strip().encode()).hexdigest()[:16]
    except OSError: return ""


def occorrenza(p, adesso, passo):
    """L'ultimo orario previsto (passo -1) o il prossimo (passo 1)."""
    ora, minuto = map(int, p["ora"].split(":"))
    t = adesso.replace(hour=ora, minute=minuto, second=0, microsecond=0)
    while (t > adesso if passo < 0 else t <= adesso) or (p["ogni"] == "settimana" and t.weekday() != p["giorno"]): t += timedelta(days=passo)
    return t


def valide(p):
    return (p.get("ogni") in ("giorno", "settimana") and p.get("giorno") in range(7) and isinstance(p.get("ora"), str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", p["ora"])
            and isinstance(p.get("recupera"), bool) and isinstance(p.get("macchina"), str) and MACCHINA.fullmatch(p["macchina"]))


def descrivi_programmate():
    p = leggi("schedule.json")
    if not valide(p): return None
    d = {k: p.get(k) for k in ("attive", "macchina", "ogni", "giorno", "ora", "recupera", "ultima")}
    return {**d, "autorizzata": autorizzata(p), "prossima": occorrenza(p, datetime.now(), 1).timestamp() if p.get("attive") else None}


def autorizzata(p, macchina=None):
    return p.get("autorizzata") == {"macchina": macchina or p.get("macchina"), "chiave": impronta_chiave()}


def orario_a_windows(p):  # il programma mette o toglie l'attività pianificata
    racconta(evento="programmate", **{k: p.get(k) for k in ("attive", "ogni", "giorno", "ora", "recupera")})


def programma_copie(dati):
    """Salva l'orario. Se la VPS non ha ancora dato il permesso, prima lo chiede: la password la scrive l'utente."""
    p = leggi("schedule.json")
    if dati.get("attive") is not True:
        if p: scrivi("schedule.json", p := {**p, "attive": False}); orario_a_windows(p)
        return None
    nuove = {k: dati.get(k) for k in ("macchina", "ogni", "giorno", "ora", "recupera")}
    if not valide(nuove): raise ValueError("This schedule is not valid.")
    p = {**p, **nuove, "attive": autorizzata(p, nuove["macchina"]), "dal": time.time()}
    scrivi("schedule.json", p)
    if p["attive"]: orario_a_windows(p); return None
    return avvia({"azione": "autorizza", "macchina": p["macchina"]})


def dopo_il_permesso(l):
    p = leggi("schedule.json")
    if l.codice != 0 or p.get("macchina") != l.macchina: return
    p.update(autorizzata={"macchina": l.macchina, "chiave": impronta_chiave()}, attive=True, dal=time.time())
    scrivi("schedule.json", p); orario_a_windows(p)


def parte_programmata():
    """Chiamata dal programma quando Windows lo lancia all'orario. Un lancio fuori orario non fa nulla."""
    global lavoro
    def non_parte(motivo, annota=True):
        if annota: scrivi("schedule.json", {**p, "ultima": {"prevista": quando.timestamp(), "quando": time.time(), "esito": "saltata", "motivo": motivo}})
        racconta(evento="programmata", esito="saltata", motivo=motivo if annota else "")
    p, adesso = leggi("schedule.json"), datetime.now()
    if not valide(p) or not p.get("attive"): return non_parte("", False)
    # L'orologio di WSL può restare un po' indietro rispetto a quello di Windows.
    quando = occorrenza(p, adesso + timedelta(minutes=10), -1)
    if quando.timestamp() < p.get("dal", 0) or (p.get("ultima") or {}).get("prevista", 0) >= quando.timestamp(): return non_parte("", False)
    if not p["recupera"] and adesso - quando > timedelta(minutes=15): return non_parte("The PC was off at that time.")
    with serratura:
        if lavoro and lavoro.fine is None: return non_parte("Another job was already running.")
        scrivi("schedule.json", {**p, "ultima": {"prevista": quando.timestamp(), "quando": time.time(), "esito": "in corso"}})
        lavoro = Lavoro("salva", ["save", p["macchina"], "--scheduled"], p["macchina"], fine_programmata)
    racconta(evento="programmata", esito="partita", motivo="")


def fine_programmata(l):
    errore = next((r["testo"].removeprefix("ERROR: ") for r in reversed(l.righe) if r["testo"].startswith("ERROR: ")), "")
    esito = "riuscita" if l.codice == 0 else "fermata" if l.fermato else "fallita"
    p = leggi("schedule.json"); p.setdefault("ultima", {}).update(esito=esito, quando=time.time(), motivo=errore)
    scrivi("schedule.json", p); racconta(evento="programmata", esito=esito, motivo=errore)


# --- trasloco guidato: a che punto siamo resta scritto, perché dura più di una seduta ---
PASSI = {"nuova": ["prepara", "copia", "ripristina", "accendi", "verifica", "dns", "fine"], "pausa": ["copia", "sicuro", "disdici"],
         "riprendi": ["prepara", "ripristina", "accendi", "verifica", "dns", "fine"]}


def cambia_trasloco(dati):
    t = leggi("move.json")
    if dati.get("finito") is True: togli("move.json"); return
    if "modo" in dati:
        if dati["modo"] not in PASSI: raise ValueError("Unknown kind of move.")
        t = {"modo": dati["modo"], "passo": PASSI[dati["modo"]][0], "iniziato": time.time()}
    if not t: raise ValueError("There is no move in progress.")
    if "vecchia" in dati:
        if not isinstance(dati["vecchia"], str) or not MACCHINA.fullmatch(dati["vecchia"]): raise ValueError("This address is not valid.")
        t["vecchia"] = dati["vecchia"]
    if "nuova" in dati:
        if not isinstance(dati["nuova"], str) or not re.fullmatch(r"[A-Za-z0-9][\w.:-]{0,252}", dati["nuova"]): raise ValueError("This address is not valid.")
        t["nuova"] = dati["nuova"]
    if "passo" in dati:
        if dati["passo"] not in PASSI[t["modo"]]: raise ValueError("Unknown step.")
        t["passo"] = dati["passo"]
    scrivi("move.json", t)


def avanza_trasloco(passo):
    def fatto(l):
        t = leggi("move.json")
        if l.codice != 0 or not t: return
        if passo == "indietro": t.pop("spenta", None); scrivi("move.json", {**t, "passo": "copia"}); return
        if t["passo"] != passo: return
        passi = PASSI[t["modo"]]; t["passo"] = passi[passi.index(passo) + 1]
        if passo == "copia":  # l'indirizzo si annota adesso: dopo, quel nome porterà alla nuova
            t["spenta"] = time.time(); t["da"] = next((m["indirizzo"] for m in macchine() if m["nome"] == l.macchina), l.macchina.split("@")[-1])
        scrivi("move.json", t)
    return fatto


def dns(copia, nuova):
    """Dove portano adesso i siti della copia, secondo il DNS di questo PC."""
    s = scheda(copia)
    def guarda(nome):
        r = subprocess.run(["getent", "ahostsv4", nome], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15)
        ip = sorted({riga.split()[0] for riga in r.stdout.splitlines() if riga.strip()})
        return {"sito": nome, "ip": ip, "dove": "nessuno" if not ip else "nuova" if nuova in ip else "vecchia" if set(ip) & set(s["ip"]) else "altrove"}
    with ThreadPoolExecutor(8) as p: return list(p.map(guarda, s["sito"]))


def avvia(dati):
    """Traduce la richiesta della pagina in argomenti. Mai una riga di shell."""
    global lavoro
    azione, macchina, copia = dati.get("azione"), str(dati.get("macchina") or "").strip(), dati.get("copia")
    if azione not in COMANDI: raise ValueError("unknown action")
    argomenti, alla_fine = [COMANDI[azione]], None
    if azione in ("salva", "ripristina", "accendi", "verifica", "autorizza", "revoca"):
        if not MACCHINA.fullmatch(macchina): raise ValueError("This address is not valid.")
        argomenti.append(macchina)
    else: macchina = ""
    if copia is not None:
        if not isinstance(copia, str) or not CODICE.fullmatch(copia): raise ValueError("invalid copy code")
        if azione == "ripristina": argomenti += ["--copy", copia]
        if azione == "verifica": argomenti.append(copia)
    if azione == "ripristina" and dati.get("rifai") is True: argomenti.append("--redo")
    if azione == "ripristina" and dati.get("controllo") is True: argomenti.append("--check-only")
    if azione == "salva" and dati.get("solo_caldo") is True: argomenti.append("--live-only")
    if azione == "salva" and dati.get("lascia_spenta") is True: argomenti.append("--leave-off")
    if azione == "autorizza": alla_fine = dopo_il_permesso
    if azione == "revoca":
        argomenti.append("--remove")
        def alla_fine(l):
            p = leggi("schedule.json")
            if l.codice == 0 and p: p.pop("autorizzata", None); scrivi("schedule.json", {**p, "attive": False}); orario_a_windows({**p, "attive": False})
    if azione == "sposta":
        disco, nome = str(dati.get("disco") or ""), str(dati.get("nome") or "").strip()
        if not re.fullmatch(r"[A-Z]:", disco) or not re.fullmatch(r"[^\\/:*?\"<>|\x00-\x1f]{1,80}", nome) or nome.strip(". ") != nome: raise ValueError("This name cannot be used for a folder.")
        argomenti.append(f"{disco}\\{nome}")
    if azione in ("accendi", "verifica") and dati.get("indirizzo"):
        if not isinstance(dati["indirizzo"], str) or not re.fullmatch(r"[A-Za-z0-9][\w.:-]{0,252}", dati["indirizzo"]): raise ValueError("This address is not valid.")
        argomenti += ["--address", dati["indirizzo"]]
    trasloco = dati.get("trasloco") if dati.get("trasloco") in ("prepara", "copia", "ripristina", "accendi", "verifica", "indietro") else None
    if trasloco: alla_fine = avanza_trasloco(trasloco)
    with serratura:
        if lavoro and lavoro.fine is None: raise ValueError("A job is already running.")
        lavoro = Lavoro(azione, argomenti, macchina, alla_fine, trasloco)
    return lavoro.descrivi()


class Richiesta(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version, sys_version = "MoveMyBox", ""

    def log_message(self, *_): pass

    def _rispondi(self, codice, corpo, tipo="application/json; charset=utf-8"):
        if not isinstance(corpo, bytes): corpo = json.dumps(corpo).encode()
        self.send_response(codice)
        for nome, valore in {
            "Content-Type": tipo, "Content-Length": str(len(corpo)), "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cross-Origin-Resource-Policy": "same-origin",
            "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; "
                                       "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        }.items(): self.send_header(nome, valore)
        try: self.end_headers(); self.wfile.write(corpo)
        except ConnectionError: self.close_connection = True  # pagina chiusa o ricaricata nel frattempo

    def _ammessa(self):
        # Un sito malevolo può puntare il suo nome a 127.0.0.1: qui si vedrebbe il
        # nome sbagliato. Il gettone lo conosce solo la pagina aperta dal comando.
        ospiti = {f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        if self.headers.get("Host") not in ospiti: return False
        origine = self.headers.get("Origin")
        if (self.command == "POST" or origine) and origine not in {f"http://{o}" for o in ospiti}: return False
        if not self.path.startswith("/api/"): return True
        return hmac.compare_digest(self.headers.get("X-MoveMyBox", "").encode(), GETTONE.encode())

    def do_GET(self):
        if not self._ammessa(): return self._rispondi(403, {"errore": "Access not allowed."})
        url = urlsplit(self.path); chiesto = {k: v[0] for k, v in parse_qs(url.query).items()}
        if url.path.startswith("/entra/"): url = url._replace(path="/")
        if url.path in STATICI:
            nome, tipo = STATICI[url.path]
            return self._rispondi(200, (QUI / "pagina" / nome).read_bytes(), tipo)
        try:
            if url.path == "/api/stato": return self._rispondi(200, stato())
            if url.path == "/api/occupati": return self._rispondi(200, {"usati": occupati(aspetta=True)})
            if url.path == "/api/scheda" and CODICE.fullmatch(chiesto.get("copia", "")): return self._rispondi(200, scheda(chiesto["copia"]))
            if url.path == "/api/dns" and CODICE.fullmatch(chiesto.get("copia", "")): return self._rispondi(200, dns(chiesto["copia"], chiesto.get("nuova", "")))
            if url.path == "/api/lavoro": return self._rispondi(200, self._novita(chiesto))
        except (RuntimeError, OSError, ValueError, subprocess.SubprocessError) as e: return self._rispondi(500, {"errore": str(e)})
        self._rispondi(404, {"errore": "Page not found."})

    def _novita(self, chiesto):  # aspetta qualcosa di nuovo, al massimo 20 secondi
        l = lavoro
        if not l: return None
        if chiesto.get("id") != l.id: return l.descrivi()
        with l.novita:
            l.novita.wait_for(lambda: l.versione != int(chiesto.get("versione", -1)), timeout=20)
            return l.descrivi(max(0, int(chiesto.get("da", 0))))

    def do_POST(self):
        global lavoro
        lunghezza = int(self.headers.get("Content-Length") or 0)
        if not self._ammessa() or lunghezza > 10000:
            self.close_connection = True
            return self._rispondi(403, {"errore": "Access not allowed."})
        try:
            dati = json.loads(self.rfile.read(lunghezza) or b"{}")
            if not isinstance(dati, dict): raise ValueError("invalid request")
            if self.path == "/api/avvia": return self._rispondi(200, avvia(dati))
            if self.path == "/api/rispondi":
                testo = dati.get("testo")
                if not isinstance(testo, str) or len(testo) > 1000 or re.search(r"[\x00-\x1f\x7f]", testo): raise ValueError("Invalid answer.")
                if not lavoro or not lavoro.rispondi(dati.get("n"), testo): raise ValueError("The question is no longer waiting for an answer.")
                return self._rispondi(200, {})
            if self.path == "/api/ferma":
                if lavoro: lavoro.ferma()
                return self._rispondi(200, {})
            if self.path == "/api/mostra": mostra(dati.get("cosa")); return self._rispondi(200, {})
            if self.path == "/api/comando": cambia_comando(dati.get("attivo") is True); return self._rispondi(200, {})
            if self.path == "/api/programmate": return self._rispondi(200, {"lavoro": programma_copie(dati)})
            if self.path == "/api/trasloco": cambia_trasloco(dati); return self._rispondi(200, {})
            if self.path == "/api/tieni":
                if dati.get("quante") not in range(100): raise ValueError("Invalid number.")
                chiedi_al_comando("keep", str(dati["quante"] or "all")); return self._rispondi(200, {})
            if self.path == "/api/aggiorna" and PROGRAMMA:
                if dati.get("installa") is True and lavoro and lavoro.fine is None: raise ValueError("A job is running: update when it has finished.")
                racconta(evento="aggiorna", installa=dati.get("installa") is True); return self._rispondi(200, {})
            if self.path == "/api/spegni" and PROGRAMMA:
                threading.Thread(target=spegni, daemon=True).start()
                return self._rispondi(200, {})
            if self.path == "/api/chiudi":
                with serratura:
                    if lavoro and lavoro.fine: lavoro = None
                return self._rispondi(200, {})
        except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as e: return self._rispondi(400, {"errore": str(e)})
        self._rispondi(404, {"errore": "Page not found."})


def spegni():
    """Chiusura chiesta dalla finestra: prima il lavoro in corso rimette tutto a posto."""
    if lavoro and lavoro.fine is None:
        lavoro.ferma()
        with lavoro.novita: lavoro.novita.wait_for(lambda: lavoro.fine, timeout=60)
    racconta(evento="chiusa")
    os.kill(os.getpid(), signal.SIGTERM)


def finche_vive():  # il programma tiene aperta questa linea, e la usa per dire che è l'ora di una copia
    try:
        for riga in sys.stdin.buffer:
            if riga.strip() == b"programmata": parte_programmata()
    except (OSError, ValueError): pass
    os.kill(os.getpid(), signal.SIGTERM)


def apri_browser(indirizzo):
    if PROGRAMMA or os.environ.get("MOVEMYBOX_SENZA_BROWSER"): return
    try:
        if windows("explorer.exe"): lancia_windows("explorer.exe", indirizzo)
        else: webbrowser.open(indirizzo)
    except (OSError, subprocess.SubprocessError): pass  # l'indirizzo è già scritto nel terminale


def gia_aperta():
    try:
        dati = json.loads(APERTA.read_text())
        chiesta = urllib.request.Request(f"http://127.0.0.1:{int(dati['porta'])}/api/lavoro", headers={"X-MoveMyBox": dati["gettone"]})
        urllib.request.urlopen(chiesta, timeout=2)
        return f"http://127.0.0.1:{int(dati['porta'])}/entra/{dati['gettone']}"
    except (OSError, ValueError, KeyError): return None


def main():
    # All'ora di una copia serve un motore proprio: quello aperto dal terminale non sente il programma.
    orario = PROGRAMMA and os.environ.get("MOVEMYBOX_ORARIO") == "si"
    altra = gia_aperta()
    for _ in range(15):  # se è di un programma appena chiuso, sta finendo
        if not PROGRAMMA or not altra: break
        time.sleep(0.1); altra = gia_aperta()
    if (indirizzo := altra) and not orario:
        if PROGRAMMA: return racconta(evento="aperta", indirizzo=indirizzo, altrui=True)
        print(f"MoveMyBox is already open: {indirizzo}"); return apri_browser(indirizzo)
    for porta in range(PORTA, PORTA + 20):
        try: server = ThreadingHTTPServer(("127.0.0.1", porta), Richiesta); break
        except OSError: continue
    else: sys.exit("ERROR: no free port for the interface.")
    server.daemon_threads = True
    indirizzo = f"http://127.0.0.1:{porta}/entra/{GETTONE}"
    if not altra:
        APERTA.unlink(missing_ok=True)
        with os.fdopen(os.open(APERTA, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f: json.dump({"porta": porta, "gettone": GETTONE}, f)
    if not PROGRAMMA:
        print(f"MoveMyBox is open in the browser. If it does not open by itself, go to:\n\n  {indirizzo}\n\n"
              "Keep this window open while you use it. To close: Ctrl+C.", flush=True)
    for s in (signal.SIGTERM, signal.SIGHUP): signal.signal(s, lambda *_: sys.exit(0))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    if PROGRAMMA: threading.Thread(target=finche_vive, daemon=True).start()
    racconta(evento="aperta", indirizzo=indirizzo, altrui=False)
    if PROGRAMMA: orario_a_windows(leggi("schedule.json"))
    apri_browser(indirizzo)
    avvisato = False
    try:
        while True:
            try: time.sleep(3600)
            except KeyboardInterrupt:
                if not (lavoro and lavoro.fine is None) or avvisato: break
                avvisato = True
                print("\nA job is running. Press Ctrl+C again to stop it and close.", flush=True)
    finally:
        if not altra: APERTA.unlink(missing_ok=True)
        if lavoro: lavoro.chiudi_terminale()
        if not PROGRAMMA: print("\nMoveMyBox closed.", flush=True)


if __name__ == "__main__":
    main()
