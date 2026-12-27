// Le scene di schermate.sh: ognuna porta la pagina in un punto e la fotografa.
const { chromium } = require(process.env.PLAYWRIGHT), fs = require('fs');
const [, , url, fuori, ...volute] = process.argv, conf = f => `${process.env.CONF}/${f}`;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME }), errori = [];
  const contesto = await b.newContext({ locale: 'it-IT', viewport: { width: 1000, height: 820 }, deviceScaleFactor: 2 }), p = await contesto.newPage();
  p.setDefaultTimeout(60000); p.on('pageerror', e => errori.push(e.message)); p.on('console', m => m.type() === 'error' && errori.push(m.text()));
  const c = (t, tag = 'button') => p.click(`${tag}:has-text("${t}")`), vedi = t => p.waitForSelector(`text=${t}`);
  const password = async () => { await p.waitForSelector('.domanda input[type=password]'); await p.fill('.domanda input[type=password]', 'segreta'); await c('Continua'); };
  const va = async dove => { await p.goto(url + (dove ? '#' + dove : '')); await p.reload(); await p.waitForSelector('h1'); await p.waitForTimeout(500); };
  const foto = async (nome, tutta) => { await p.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); }); await p.waitForTimeout(900); await p.screenshot({ path: `${fuori}/${nome}.png`, fullPage: !!tutta }); console.log('foto ' + nome); };
  const ieri = new Date(new Date().setHours(13, 22, 40)) / 1000 - 86400; // come l'ultima copia di finto-comando.py
  const programmate = { attive: true, macchina: 'vps', ogni: 'settimana', giorno: (new Date().getDay() + 5) % 7, ora: '13:00', recupera: false, dal: 1, ultima: { esito: 'riuscita', quando: ieri, prevista: ieri, motivo: '' } };
  const scrivi = (f, d) => d ? fs.writeFileSync(conf(f), JSON.stringify(d)) : fs.rmSync(conf(f), { force: true });
  const aspetto = async t => { await p.evaluate(v => localStorage.setItem('tema', v), t); };
  // Il comando finto dura secondi: qui i tempi diventano quelli di una VPS vera. tratti: [fino al secondo, moltiplicato per].
  const stira = async tratti => {
    const f = t => { let da = 0, r = 0; for (const [fino, per] of tratti) { r += (Math.min(t, fino) - da) * per; if (t <= fino) break; da = fino; } return r; };
    await p.unrouteAll(); if (tratti) await p.route(/\/api\/(lavoro|stato|avvia)/, async strada => {
      const r = await strada.fetch(), d = await r.json(), l = 'lavoro' in d ? d.lavoro : d;
      if (l?.inizio) { const t = x => x && l.inizio + f(x - l.inizio); for (const x of l.righe) x.ora = t(x.ora); l.fine = t(l.fine); l.adesso = t(l.adesso); }
      await strada.fulfill({ response: r, json: d });
    });
  };
  const scene = {
    async inizio() { await p.setViewportSize({ width: 1000, height: 786 }); scrivi('programmate.json', programmate); await va(); await aspetto('chiaro'); await va(); await foto('inizio-chiaro'); await aspetto('scuro'); await va(); await foto('inizio-scuro'); await aspetto('chiaro'); await p.setViewportSize({ width: 1000, height: 820 }); },
    async novita() { await va(); await p.evaluate(() => dispatchEvent(new CustomEvent('aggiornamento', { detail: { stato: 'pronta', versione: '0.3.0' } }))); await foto('novita', true); },
    async trasloco1() { scrivi('trasloco.json', { modo: 'nuova', vecchia: 'vps', nuova: '203.0.113.7', passo: 'accendi', spenta: 1 }); await va('trasloco'); await foto('trasloco', true); scrivi('trasloco.json'); },
    async sposta() { await va('sposta'); await foto('sposta'); },
    async programmate() { await va('programmate'); await foto('programmate', true); },
    async trasloco() {
      scrivi('trasloco.json'); await va('trasloco'); await foto('trasloco-scelta');
      const t = { modo: 'nuova', vecchia: 'vps', nuova: '203.0.113.7', iniziato: 1 };
      for (const passo of ['prepara', 'copia', 'ripristina', 'accendi', 'verifica', 'dns', 'fine']) { scrivi('trasloco.json', { ...t, passo, ...(['prepara', 'copia'].includes(passo) ? {} : { spenta: 1 }) }); await va('trasloco'); await foto('trasloco-' + passo, true); }
      for (const passo of ['copia', 'sicuro', 'disdici']) { scrivi('trasloco.json', { modo: 'pausa', vecchia: 'vps', passo }); await va('trasloco'); await foto('pausa-' + passo, true); }
      scrivi('trasloco.json');
    },
    async giro() { // il trasloco intero, cliccando
      scrivi('trasloco.json'); await va('trasloco'); await c('Passare adesso', 'button.porta'); await p.fill('#indirizzo', '203.0.113.7'); await c('Controlla la macchina'); await c('È lei, continua'); await password();
      await vedi('La macchina va bene'); await foto('giro-1-controllo'); await c('Continua il trasloco'); await c('Fai la copia finale'); await vedi('resteranno spenti'); await foto('giro-2-domanda'); await c('Sì, fai la copia finale'); await password();
      await p.waitForSelector('.ora:has-text("Copia finale")'); await foto('giro-3-copia'); await vedi('Copia finale pronta'); await foto('giro-4-pronta'); await c('Continua il trasloco'); await vedi('Riscrive 203.0.113.7'); await c('Ripristina', '.corpo button'); await c('È lei, continua'); await password();
      await p.waitForSelector('.pericolosa'); await p.fill('.domanda input', '203.0.113.7'); await foto('conferma'); await c('Cancella e ripristina'); await vedi('VPS ripristinata'); await foto('giro-5-ripristinata'); await c('Continua il trasloco'); await p.click('.spunta'); await c('Accendi i servizi');
      await password(); await vedi('Servizi accesi'); await foto('giro-6-accesi'); await c('Continua il trasloco'); await c('Verifica', '.corpo button'); await password(); await p.waitForSelector('.elenco'); await foto('giro-7-verifica'); await c('Continua il trasloco'); await vedi('Ricontrolla'); await p.waitForTimeout(3000); await foto('giro-8-dns');
      await c('Continua', '.corpo button'); await c('Torna alla vecchia'); await p.click('dialog button:has-text("Riaccendi")'); await password(); await vedi('è di nuovo accesa'); await foto('giro-9-indietro'); await c('Continua il trasloco'); await vedi('Fai la copia finale'); scrivi('trasloco.json');
    },
    async salvataggio() { await stira([[3.5, 1.5], [9.2, 180], [11.3, 8], [1e6, 16]]); await va('salva'); await c('Comincia'); await c('Sì, salva tutto'); await password(); await p.waitForSelector('.avviso.ambra:has-text("fermi da")'); await p.waitForTimeout(3500); await foto("salvataggio"); await vedi('Copia pronta'); await foto('salvato'); await c('Torna all’inizio'); await vedi('Ultima copia'); await stira(); },
    async verifica() { await stira([[1e6, 21]]); await va('verifica'); await c('Verifica', 'form button'); await password(); await p.waitForSelector('.elenco'); await foto('verifica'); await c('Torna all’inizio'); await vedi('Ultima copia'); },
    async permesso() { scrivi('programmate.json'); await va('programmate'); await p.fill('#ora', '9.30'); await c('Attiva'); await password(); await vedi('Copie programmate attive'); await foto('permesso'); await c('Torna all’inizio'); await vedi('/Ogni domenica alle 09:30/'); await foto('dopo-permesso'); },
    async spostamento() { await va('sposta'); await p.fill('#nome-cartella', 'Copie della VPS'); await c('Sposta le copie'); await vedi('Copie spostate'); await foto('spostate'); await c('Torna all’inizio'); await vedi('Ultima copia'); },
  };
  for (const nome of volute.length ? volute : Object.keys(scene)) { console.log('- ' + nome); await scene[nome](); }
  if (errori.length) { console.log('ERRORI NELLA PAGINA: ' + errori.join('; ')); process.exitCode = 1; }
  await b.close();
})().catch(e => { console.log('NO ' + e.message.split('\n').slice(0, 5).join(' ')); process.exit(1); });
