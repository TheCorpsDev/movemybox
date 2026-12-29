// Prova la finestra vera, su Windows, dalla porta di debug di WebView2: niente tasti
// simulati. Il motore gira in WSL con il comando finto e cartelle usa e getta, quindi
// non tocca né VPS né copie. Lo lancia prova.sh.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// modo: finestra, pc-nuovo o installer. solo: le prove che hanno questo nel nome.
const [modo, exe, progetto, distro, foto, solo = "", servita, versione] = process.argv.slice(2);
const PORTA = 9344, sleep = ms => new Promise(f => setTimeout(f, ms)), ok = t => console.log("ok   " + t);
const cartella = mkdtempSync(join(tmpdir(), "movemybox-prova-"));
mkdirSync(foto, { recursive: true });
const wsl = riga => { try { return execFileSync("wsl.exe", ["-d", distro, "--exec", "bash", "-s"], { input: riga + "\n", windowsHide: true }).toString().trim(); } catch (e) { return e.stdout?.toString().trim() ?? ""; } };
const L = wsl("d=$(mktemp -d /tmp/movemybox-prova.XXXXXX); mkdir -p $d/copie/vps; touch $d/copie/vps/config; echo finta > $d/key; printf 'Host vps\\n  HostName 192.0.2.10\\nHost nuova\\n  HostName 192.0.2.20\\n' > $d/ssh; echo $d");
assert.match(L, /^\/tmp\/movemybox-prova\.\w+$/);
const vivi = () => wsl(`for p in $(pgrep -f 'server.py --programma|finto-comando.py'); do grep -qz '^MOVEMYBOX_KEY=${L}/key$' /proc/$p/environ 2>/dev/null && tr '\\0' ' ' < /proc/$p/cmdline && echo; done`).split("\n").filter(Boolean);

async function finche(cosa, guarda, secondi = 25) {
  for (const inizio = Date.now(); Date.now() - inizio < secondi * 1000; await sleep(120)) { const t = await Promise.resolve().then(guarda).catch(() => null); if (t) return t; }
  throw new Error("non succede: " + cosa);
}
function ambiente({ lingua = "en-GB", ...altro } = {}) { // la finestra prende la lingua da Windows: qui la si sceglie
  const web = { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORTA} --lang=${lingua}`, WEBVIEW2_USER_DATA_FOLDER: join(cartella, "webview") };
  if (modo !== "finestra" && !altro.finto) return { ...process.env, ...web, MOVEMYBOX_DISTRO: distro };
  const linux = { MOVEMYBOX_COMANDO: `${progetto}/laboratorio/finto-comando.py`, MOVEMYBOX_COPIES: `${L}/copie`, MOVEMYBOX_KEY: `${L}/key`, MOVEMYBOX_CONFIG_SSH: `${L}/ssh`, MOVEMYBOX_TOOLS: `${progetto}/tools`,
    XDG_DATA_HOME: `${L}/dati`, PYTHONDONTWRITEBYTECODE: "1", FINTO_PASSO: "0.7", ...altro }; delete linux.finto; delete linux.MOVEMYBOX_DISTRO;
  return { ...process.env, ...linux, WSLENV: Object.keys(linux).join(":"), MOVEMYBOX_DISTRO: distro, ...web, ...(altro.MOVEMYBOX_DISTRO && { MOVEMYBOX_DISTRO: altro.MOVEMYBOX_DISTRO }) };
}
async function apri(altro, ...argomenti) {
  const figlio = spawn(exe, argomenti, { env: ambiente(altro) }); let chiuso = false; figlio.on("exit", () => { chiuso = true; });
  const scheda = await finche("la finestra", async () => (await (await fetch(`http://127.0.0.1:${PORTA}/json`)).json()).find(t => t.type === "page"), 60);
  const presa = new WebSocket(scheda.webSocketDebuggerUrl); await new Promise((f, no) => { presa.onopen = f; presa.onerror = no; });
  const attese = new Map(), errori = []; let n = 0;
  presa.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.method === "Runtime.exceptionThrown") errori.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); attese.get(m.id)?.(m.result ?? {}); };
  const chiama = (method, params = {}) => new Promise(f => { attese.set(++n, f); presa.send(JSON.stringify({ id: n, method, params })); });
  const js = async expression => { const { result, exceptionDetails } = await chiama("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text); return result?.value; };
  await chiama("Runtime.enable"); await chiama("Page.enable");
  const vedi = (testo, s) => finche(`a schermo «${testo}»`, () => js(`document.body.innerText.includes(${JSON.stringify(testo)})`), s);
  const clic = testo => finche(`il pulsante «${testo}»`, () => js(`(() => { const zona = document.querySelector('dialog[open]') || document, b = [...zona.querySelectorAll('button, a, summary')].find(e => !e.disabled && e.innerText.trim().startsWith(${JSON.stringify(testo)})); b?.click(); return !!b; })()`));
  const scatta = async nome => { await sleep(450); const { data } = await chiama("Page.captureScreenshot", { format: "png" }); writeFileSync(join(foto, nome + ".png"), Buffer.from(data, "base64")); };
  const chiudi = premiX;
  const salva = async () => { await clic("Save"); await clic("Begin"); await clic("Yes, save everything"); await password(); };
  const password = () => finche("la password", () => js(`(() => { const c = document.querySelector('.domanda input[type=password]'); if (!c) return false; c.value = 'segreta'; c.form.requestSubmit(); return true; })()`));
  const chiude = async () => { const t = Date.now(); chiudi(); await finche("si chiude", () => chiuso, 10).catch(async e => { throw new Error(`${e.message}; finestra ${comeSta()}, dialogo ${await f_js("document.querySelector('dialog').open")}, a schermo: ${(await f_js("location.href + ' ' + document.body.innerText")).slice(0, 300)}; si chiude dopo? ${await finche("dopo", () => chiuso, 20).then(() => "sì, " + (Date.now() - t) + " ms", () => "no")}`); }); };
  const f_js = e => Promise.race([js(e), sleep(3000).then(() => "NON RISPONDE")]);
  return { figlio, chiuso: () => chiuso, chiude, js, vedi, clic, scatta, chiudi, salva, password, errori, uccidi: () => execFileSync("taskkill", ["/f", "/pid", String(figlio.pid)], { stdio: "ignore" }) };
}

const ps = riga => execFileSync("powershell.exe", ["-NoProfile", "-Command", riga + "; exit 0"], { windowsHide: true }).toString().trim();
// La finestra vera, per titolo: di «MoveMyBox» Windows ne vede altre, nascoste, e taskkill a volte chiude quelle.
const allaFinestra = cosa => ps(`Add-Type -Name F -Namespace M -MemberDefinition '[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h); [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);'; $h = [M.F]::FindWindow('Tauri Window', 'MoveMyBox'); ${cosa}`);
const comeSta = () => allaFinestra("\"$h $([M.F]::IsIconic($h)) $([M.F]::IsWindowVisible($h))\""); // «ridotta visibile»
const premiX = () => allaFinestra("$null = [M.F]::PostMessage($h, 16, 0, 0)");
// Un orario già salvato, passato da «fa» minuti.
const orario = (fa, altro = {}) => {
  const t = new Date(Date.now() - fa * 60000), ora = t.toTimeString().slice(0, 5);
  wsl(`cat > ${L}/schedule.json <<'X'\n${JSON.stringify({ attive: true, macchina: "vps", ogni: "giorno", giorno: 6, ora, recupera: false, dal: 1, ...altro })}\nX`);
};
const programmate = () => JSON.parse(wsl(`cat ${L}/schedule.json`) || "{}");

const PROVE = {
  async "si apre sulla copia, con la pagina giusta"() {
    const t = Date.now(), f = await apri(); await f.vedi("Last copy"); console.log(`     pronta in ${((Date.now() - t) / 1000).toFixed(1)} s, ${await f.js("innerWidth + ' x ' + innerHeight")}`); assert.equal(await f.js("innerWidth > innerHeight && document.documentElement.scrollWidth <= innerWidth"), true);
    assert.match(await f.js("location.href"), /^http:\/\/127\.0\.0\.1:87\d\d\/$/); await f.scatta("inizio"); await f.clic("How it works"); await f.vedi("Compares the new VPS"); await f.scatta("come-funziona");
    const esito = await f.js("(async () => { try { await window.__TAURI__.core.invoke('installa_pezzi'); return 'ESEGUITO'; } catch (e) { return 'rifiutato: ' + e; } })()"); assert.match(esito, /^rifiutato/); console.log("     " + esito.slice(0, 110)); ok("la pagina del motore non può dare ordini al programma");
    await f.js("void (location.href = 'https://example.com/')"); await sleep(1500); assert.match(await f.js("location.href"), /^http:\/\/127\.0\.0\.1/); ok("la finestra non esce verso altri siti");
    const secondo = spawn(exe, [], { env: ambiente() }); await finche("la seconda copia si chiude", () => secondo.exitCode !== null, 15); assert.equal(f.chiuso(), false); ok("aperto due volte: resta una finestra sola");
    assert.equal(vivi().length, 1); await f.chiude(); await finche("il motore si chiude", () => !vivi().length, 10); assert.deepEqual(f.errori, []);
  },
  async "chiudere durante un salvataggio chiede conferma, poi mette a posto"() {
    const f = await apri(); await f.salva(); await f.vedi("the PC stays awake"); await f.scatta("salvataggio"); await f.vedi("The sites have been down for");
    f.chiudi(); await f.vedi("Stop everything and close?"); await f.scatta("chiusura"); assert.equal(f.chiuso(), false); await f.clic("Continue"); await sleep(400); assert.equal(f.chiuso(), false); assert.equal(vivi().length > 1, true);
    f.chiudi(); await f.vedi("Stop everything and close?"); await f.clic("Stop and close"); await finche("si chiude da solo", f.chiuso, 15); await finche("nulla resta acceso", () => !vivi().length, 10); assert.deepEqual(f.errori, []);
  },
  async "si chiude subito, ogni volta, anche dopo un lavoro finito"() {
    const tempi = [];
    for (let i = 0; i < 5; i++) {
      const f = await apri({ FINTO_PASSO: "0.05" }); await f.salva(); await f.vedi("Copy ready"); if (i % 2) await f.clic("Back to home");
      const t = Date.now(); f.chiudi(); await finche(`si chiude, giro ${i + 1}`, f.chiuso, 20); tempi.push(((Date.now() - t) / 1000).toFixed(1)); await finche("porta libera", async () => !(await fetch(`http://127.0.0.1:${PORTA}/json`).then(() => true, () => false)), 15);
    }
    console.log("     secondi: " + tempi.join(", "));
  },
  async "programma ucciso a metà: in Ubuntu non resta nulla"() {
    const f = await apri({ FINTO_PASSO: "6" }); await f.salva(); await finche("il lavoro è partito", () => vivi().some(r => r.includes("finto-comando"))); f.uccidi();
    const t = Date.now(); await finche("il motore se ne accorge", () => !vivi().length, 15); console.log(`     tutto chiuso entro ${((Date.now() - t) / 1000).toFixed(1)} s`);
  },
  async "apre da Windows la cartella delle copie e la chiave"() {
    const nome = L.split("/").pop();
    const f = await apri(); await f.vedi("Last copy"); const apre = n => f.js(`[...document.querySelectorAll('.righe button, .fascia button')].filter(b => b.innerText === 'Open')[${n}].click()`); await apre(0); // poi si chiude solo la finestra aperta da qui
    await finche("la cartella", () => ps(`$n = 0; (New-Object -ComObject Shell.Application).Windows() | ? { $_.LocationURL -like '*${nome}*' } | % { $n++; $_.Quit() }; $n`) === "1", 20);
    if (ps("(Get-Process notepad -EA SilentlyContinue | measure).Count") === "0") {
      await apre(1);
      await finche("il blocco note", () => /\bkey\b/.test(ps("(Get-Process notepad -EA SilentlyContinue).MainWindowTitle")), 20); ps("Get-Process notepad | ? { $_.MainWindowTitle -match '^\\*?key\\b' } | % { $null = $_.CloseMainWindow() }");
    } else console.log("     Blocco note era già aperto: chiave non provata");
    await f.chiude(); assert.deepEqual(f.errori, []);
  },
  async "copie programmate: si attivano dalla pagina, dando il permesso"() {
    wsl(`rm -f ${L}/schedule.json`); const f = await apri(); await f.vedi("A copy starts only when you make one"); await f.clic("Scheduled copies"); await f.vedi("If the PC is off at that time?"); await f.scatta("programmate");
    await f.js("(() => { const o = document.querySelector('#ora'); o.value = '25'; o.dispatchEvent(new Event('input')); })()"); assert.equal(await f.js("document.querySelector('form [type=submit]').disabled"), true);
    await f.js("(() => { const o = document.querySelector('#ora'); o.value = '9.30'; o.dispatchEvent(new Event('input')); })()"); await f.clic("Turn on"); await f.password(); await f.vedi("Scheduled copies are on"); await f.clic("Back to home"); await f.vedi("Every Sunday at 09:30");
    const p = programmate(); assert.deepEqual([p.attive, p.ora, p.giorno, p.recupera], [true, "09:30", 6, false]); await f.chiude(); assert.deepEqual(f.errori, []);
  },
  async "all'ora prevista: parte ridotta, non chiede nulla, si chiude da sola"() {
    orario(2); const f = await apri({}, "--programmata"); await f.vedi("Scheduled copy in progress"); console.log("     " + comeSta() + " " + await f.js("document.visibilityState")); assert.match(comeSta(), /True True$/); await finche("si chiude da sola", f.chiuso, 40).catch(async e => { throw new Error(`${e.message}; finestra ${comeSta()}, a schermo ${await f.js("document.querySelector('h1').innerText")}, ultima ${JSON.stringify(programmate().ultima)}`); }); const u = programmate().ultima; assert.equal(u.esito, "riuscita"); await finche("nulla resta acceso", () => !vivi().length, 10);
    const altra = spawn(exe, ["--programmata"], { env: ambiente() }); await finche("un secondo lancio per la stessa ora non fa nulla e si chiude", () => altra.exitCode !== null, 40); assert.equal(programmate().ultima.quando, u.quando);
  },
  async "all'ora prevista con la finestra aperta: parte lì, e la finestra resta"() {
    orario(1); const f = await apri(); await f.vedi("Last copy"); const altra = spawn(exe, ["--programmata"], { env: ambiente() }); await finche("il secondo si chiude", () => altra.exitCode !== null, 15);
    await f.vedi("Scheduled copy in progress"); await f.scatta("programmata"); await f.vedi("Copy ready", 60); await sleep(1500); assert.equal(f.chiuso(), false); await f.chiude(); assert.deepEqual(f.errori, []);
  },
  async "all'ora prevista con MoveMyBox aperto anche dal terminale: la copia si fa lo stesso"() {
    const terminale = spawn("wsl.exe", ["-d", distro, "--exec", "bash", "-c", `cd ${progetto} && exec python3 interfaccia/server.py`], { env: { ...ambiente({ MOVEMYBOX_SENZA_BROWSER: "si" }) } }); let detto = ""; terminale.stdout.on("data", d => { detto += d; }); await finche("quello del terminale", () => detto.includes("/entra/"), 15);
    orario(4); let f = await apri({}, "--programmata"); await f.vedi("Scheduled copy in progress"); await finche("si chiude da sola", f.chiuso, 60); assert.equal(programmate().ultima.esito, "riuscita"); ok("aperto dall'orario, accanto a quello del terminale");
    orario(5); f = await apri(); await f.vedi("Last copy"); const altra = spawn(exe, ["--programmata"], { env: ambiente() }); await finche("il secondo si chiude", () => altra.exitCode !== null, 15); await f.vedi("Scheduled copy in progress"); await f.vedi("Copy ready", 60); assert.equal(programmate().ultima.esito, "riuscita"); await f.chiude();
    assert.equal(terminale.exitCode, null); wsl(`for p in $(pgrep -f 'interfaccia/server.py$'); do grep -qz '^MOVEMYBOX_KEY=${L}/key$' /proc/$p/environ && kill $p; done`); await finche("quello del terminale si chiude", () => terminale.exitCode !== null, 10); assert.deepEqual(f.errori, []);
  },
  async "se la copia programmata fallisce lo dice, e la finestra resta"() {
    orario(3); const f = await apri({ FINTO_GUASTO: "si" }, "--programmata"); await f.vedi("The copy failed", 60); await sleep(1500); assert.equal(f.chiuso(), false); assert.equal(programmate().ultima.esito, "fallita"); console.log("     " + comeSta()); await f.chiude();
  },
  async "cerca una versione nuova"() {
    const f = await apri(); await finche("la risposta", () => js_versione(f), 40); console.log("     " + await js_versione(f)); await f.clic("Check now"); await finche("la risposta", () => js_versione(f), 40); await f.chiude(); assert.deepEqual(f.errori, []);
  },
  async "in italiano, se Windows è in italiano"() {
    const f = await apri({ lingua: "it-IT", FINTO_PASSO: "0.3" }); await f.vedi("Ultima copia: ieri alle"); await f.scatta("italiano"); assert.equal(await f.js("document.documentElement.lang"), "it");
    await f.clic("Salva di nuovo"); await f.clic("Comincia"); await f.clic("Sì, salva tutto"); await f.password(); await f.vedi("I siti sono fermi da"); f.chiudi(); await f.vedi("Fermare tutto e chiudere?"); await f.clic("Continua"); await f.vedi("Copia pronta", 40); await f.clic("Torna all’inizio");
    await f.clic("Verifica"); await f.clic("Verifica"); await f.password(); await f.vedi("Pacchetti: 618 su 618"); await f.scatta("italiano-verifica"); await f.chiude(); assert.deepEqual(f.errori, []);
    const g = await apri({ lingua: "it-IT", MOVEMYBOX_DISTRO: "non-esiste" }); await g.vedi("MoveMyBox non è partito"); await g.vedi("Riprova"); await g.chiude();
  },
  async "se il motore muore lo dice, e si riapre"() {
    const f = await apri(); await f.vedi("Last copy"); wsl(`for p in $(pgrep -f 'server.py --programma'); do grep -qz '^MOVEMYBOX_KEY=${L}/key$' /proc/$p/environ && kill -9 $p; done`);
    await f.vedi("MoveMyBox has stopped").catch(async e => { throw new Error(`${e.message}; vivi ${vivi().length}, a ${await f.js("location.href + ' ' + document.body.innerText.slice(0, 80)")}`); }); await f.scatta("fermato"); await f.clic("Open again"); await f.vedi("Last copy"); await f.chiude();
  },
  async "se Ubuntu non parte, spiega e lascia riprovare"() {
    const f = await apri({ MOVEMYBOX_DISTRO: "non-esiste" }); await f.vedi("MoveMyBox did not start"); await f.vedi("Try again"); console.log("     " + (await f.js("document.querySelector('.registro')?.innerText")).split("\n")[0]); await f.scatta("non-parte"); // il messaggio è di WSL
    await f.chiude();
  },
};
// Un PC nuovo: Ubuntu appena creata, senza utente, programmi, chiavi. La prepara prova-pc-nuovo.sh.
const PC_NUOVO = {
  async "Ubuntu senza utente: dice di aprirla dal menu Start"() {
    const f = await apri(); await f.vedi("One last Ubuntu step is missing"); await f.scatta("nuovo-utente");
    wsl("useradd -m -s /bin/bash -G sudo prova; printf '[user]\\ndefault=prova\\n' > /etc/wsl.conf"); execFileSync("wsl.exe", ["--terminate", distro], { windowsHide: true });
    await f.clic("Try again"); await f.vedi("Some programs are missing"); await f.scatta("nuovo-pezzi"); ok("creato l'utente, si accorge di cosa manca");
    await f.clic("Install"); await f.vedi("Installing what is missing"); await f.vedi("Put your VPS in a box", 150); await f.scatta("nuovo-inizio"); ok("installa da solo ciò che manca e va avanti");
    await f.clic("Set up MoveMyBox"); await f.vedi("All set", 90); await f.vedi("Save the key in your password manager now"); await f.scatta("nuovo-pronto"); assert.equal(wsl("stat -c '%a %U' ~/.config/movemybox/key"), "600 prova"); ok("strumenti scaricati e chiave creata");
    await f.clic("Back to home"); await f.vedi("No copy of your VPS"); await f.clic("Save the VPS"); await f.vedi("Which machine?"); assert.equal(await f.js("[...document.querySelectorAll('.scelta')].filter(e => e.closest('form') && e.offsetParent).length + ' ' + !!document.querySelector('form input[type=text]').offsetParent"), "0 true"); await f.scatta("nuovo-salva"); ok("senza configurazione SSH chiede solo l'indirizzo");
    await f.chiude(); assert.deepEqual(f.errori, []);
  },
};
// Il programma installato, con le copie vere di chi prova: guarda soltanto. Lo prepara prova-installer.sh.
const INSTALLER = {
  async "programma installato: trova la copia che c'è già"() {
    const f = await apri(); await f.vedi("the copies and the key you already have stay where they are"); await f.scatta("installato-prima-volta");
    await f.clic("Set up MoveMyBox"); await f.vedi("The copies and the key you had stayed where they were", 90); await f.clic("Back to home"); await f.vedi("Last copy"); console.log("     " + await f.js("document.querySelector('h1').innerText")); await f.scatta("installato-inizio");
    await f.clic("Add"); await f.vedi("In Ubuntu you can type"); assert.match(wsl("bash -lc 'command -v movemybox && movemybox list'"), /\.local\/bin\/movemybox[^]*buona/); await f.clic("Remove"); await f.vedi("Optional"); assert.equal(wsl("ls ~/.local/bin/movemybox 2>/dev/null"), ""); ok("il comando nel terminale si aggiunge, vede la stessa copia, si toglie");
    await f.chiude(); assert.deepEqual(f.errori, []);
  },
  async "l'orario arriva a Windows, si cambia, si toglie"() { // qui con dati finti
    const attivita = () => ps("$t = Get-ScheduledTask MoveMyBox -EA SilentlyContinue; if ($t) { \"$($t.Triggers[0].StartBoundary.Substring(11)) $($t.Triggers[0].DaysOfWeek) $($t.Settings.StartWhenAvailable) $($t.Actions[0].Arguments)\" }");
    orario(600, { ora: "13:00", ogni: "settimana" }); let f = await apri({ finto: true }); await f.vedi("Every Sunday at 13:00"); await finche("l'attività", () => attivita() === "13:00:00 1 False --programmata", 20); console.log("     " + attivita());
    await f.clic("Scheduled copies"); await f.js("document.querySelector('input[name=ogni][value=giorno]').click(); document.querySelector('input[name=recupera][value=si]').click()"); await f.clic("Save"); await f.password().catch(() => {}); await finche("cambia", () => /^13:00:00\s+True/.test(attivita()), 30); console.log("     " + attivita());
    await f.chiude(); assert.deepEqual(f.errori, []); ok("l'orario è nell'Utilità di pianificazione");
    // Lanciata da Windows vede la configurazione vera, dove non c'è alcun orario: non fa nulla, si toglie e si chiude.
    if (wsl("cat ~/.config/movemybox/schedule.json ~/.config/vps-trasloco/programmate.json 2>/dev/null")) return console.log("     hai già un orario vero: lancio da Windows non provato");
    ps("Start-ScheduledTask MoveMyBox"); const c = () => ps("(Get-Process movemybox -EA SilentlyContinue | measure).Count") !== "0"; await finche("Windows lo lancia", c, 15); await finche("si chiude da solo", () => !c(), 60); const t = Date.now(); await finche("attività tolta", () => attivita() === "", 60); console.log(`     tolta dopo ${((Date.now() - t) / 1000).toFixed(1)} s`); ok("lanciato da Windows senza orario: si chiude e toglie l'attività");
    f = await apri({ finto: true }); await finche("rimessa", () => attivita() !== "", 20); await f.chiude(); // la toglierà la disinstallazione
  },
};
function js_versione(f) { return f.js("(t => /latest version|not installed|is out/.test(t) && t)(document.querySelector('#versione').innerText)"); }
// La versione vecchia, installata, con un server di qui al posto di GitHub. La prepara prova-aggiornamento.sh.
const AGGIORNAMENTO = {
  async "firma sbagliata rifiutata, poi si aggiorna, si riapre e tiene l'orario"() {
    const numero = () => ps(`(Get-Item '${exe}').VersionInfo.ProductVersion`), aperti = () => ps("(Get-Process movemybox -EA SilentlyContinue).Id"), orologio = () => ps("(Get-ScheduledTask MoveMyBox -EA SilentlyContinue).Description");
    assert.equal(numero(), "0.0.9"); orario(600, { ora: "04:44", ogni: "settimana" }); // aperto come dall'orario, il caso più scomodo
    const f = await apri({ finto: true }); await f.vedi(`Version ${versione} is out`, 40); await f.scatta("nuova-versione"); await finche("l'orario", orologio, 20); const prima = orologio(); console.log("     " + prima);
    await f.clic("Update"); await f.vedi("The new version could not be downloaded", 60); console.log("     " + (await f.js("document.querySelector('#versione').innerText")).split("\n")[1]); assert.equal(numero(), "0.0.9"); ok("file con la firma sbagliata: rifiutato, resta la vecchia");
    wsl(`cp ${servita}/buona.json ${servita}/latest.json`); await f.clic("Check now"); await f.vedi(`Version ${versione} is out`, 40); await f.clic("Update"); await finche("il programma si chiude", f.chiuso, 60);
    // Riaperta dall'installer legge la configurazione vera: l'orario di prova va guardato prima che lo tolga.
    await finche("la versione nuova, con l'orario", () => ps(`if ((Get-Item '${exe}').VersionInfo.ProductVersion -eq '${versione}') { (Get-ScheduledTask MoveMyBox -EA SilentlyContinue).Description }`) === prima, 60);
    await finche("si riapre", aperti, 40); await sleep(6000); const id = aperti(); assert.match(id, /^\d+$/); ok("aggiornato alla " + numero() + ", riaperto, orario conservato");
    execFileSync("taskkill", ["/pid", id], { stdio: "ignore" }); await finche("si chiude", () => !aperti(), 20);
  },
};
let guasti = 0;
for (const [nome, prova] of Object.entries({ finestra: PROVE, "pc-nuovo": PC_NUOVO, installer: INSTALLER, aggiornamento: AGGIORNAMENTO }[modo]).filter(([nome]) => nome.includes(solo))) {
  try { await prova(); ok(nome); } catch (e) { guasti++; console.log(`NO   ${nome}: ${e.message}`); try { execFileSync("taskkill", ["/f", "/fi", `PID gt 0`, "/fi", `IMAGENAME eq movemybox.exe`], { stdio: "ignore" }); } catch {} }
  await finche("porta di debug libera", async () => !(await fetch(`http://127.0.0.1:${PORTA}/json`).then(() => true, () => false)), 15).catch(() => {});
}
wsl(`rm -rf ${L} 2> /dev/null`); await sleep(500); try { rmSync(cartella, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch {}
console.log(guasti ? `PROVA FALLITA: ${guasti}` : "PROVA SUPERATA"); process.exit(guasti ? 1 : 0);
