// Le scene di schermate.sh: ognuna porta la pagina in un punto e la fotografa.
const { chromium } = require(process.env.PLAYWRIGHT), fs = require('fs'), lingua = process.env.LINGUA || 'en', I = require('./frasi.js')(lingua);
const [, , url, fuori, ...volute] = process.argv, conf = f => `${process.env.CONF}/${f}`;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME }), errori = [];
  const contesto = await b.newContext({ locale: lingua === 'it' ? 'it-IT' : 'en-GB', viewport: { width: 1000, height: 820 }, deviceScaleFactor: 2 }), p = await contesto.newPage();
  p.setDefaultTimeout(60000); p.on('pageerror', e => errori.push(e.message)); p.on('console', m => m.type() === 'error' && errori.push(m.text()));
  const c = (t, tag = 'button') => p.click(`${tag}:has-text("${I(t)}")`), vedi = t => p.waitForSelector(`text=${I(t)}`);
  const password = async () => { await p.waitForSelector('.domanda input[type=password]'); await p.fill('.domanda input[type=password]', 'segreta'); await c('Continue'); };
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
    async conta() { // disco lento: la pagina c'è già, il numero arriva dopo
      scrivi('spazio.json'); await p.route('**/api/occupati', async s => { await new Promise(r => setTimeout(r, 2500)); await s.continue().catch(() => {}); }); // la ricarica di va() annulla la prima
      await va(); await vedi('Counting how much space they take up in'); await foto('conta'); await vedi('They take up'); await p.unroute('**/api/occupati'); await va(); await vedi('They take up');
    },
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
      scrivi('trasloco.json'); await va('trasloco'); await c('Move to a new VPS now', 'button.porta'); await p.fill('#indirizzo', '203.0.113.7'); await c('Check the machine'); await c('That’s it, continue'); await password();
      await vedi('The machine is suitable'); await foto('giro-1-controllo'); await c('Continue the move'); await c('Make the final copy'); await vedi('will stop and stay off'); await foto('giro-2-domanda'); await c('Yes, make the final copy'); await password();
      await p.waitForSelector(`.ora:has-text("${I('Final copy')}")`); await foto('giro-3-copia'); await vedi('Final copy ready'); await foto('giro-4-pronta'); await c('Continue the move'); await vedi('Before erasing the disk'); await c('Restore', '.corpo button'); await c('That’s it, continue'); await password();
      await p.waitForSelector('.pericolosa'); await p.fill('.domanda input', '203.0.113.7'); await foto('conferma'); await c('Erase and restore'); await vedi('VPS restored'); await foto('giro-5-ripristinata'); await c('Continue the move'); await p.click('.spunta'); await c('Start the services');
      await password(); await vedi('Services started'); await foto('giro-6-accesi'); await c('Continue the move'); await c('Verify', '.corpo button'); await password(); await p.waitForSelector('.elenco'); await foto('giro-7-verifica'); await c('Continue the move'); await vedi('Check again'); await p.waitForTimeout(3000); await foto('giro-8-dns');
      await c('Continue', '.corpo button'); await c('Go back to the old one'); await p.click(`dialog button:has-text("${I('Start the old one again')}")`); await password(); await vedi('is on again'); await foto('giro-9-indietro'); await c('Continue the move'); await vedi('Make the final copy'); scrivi('trasloco.json');
    },
    async salvataggio() { await stira([[3.5, 1.5], [9.2, 180], [11.3, 8], [1e6, 16]]); await va('salva'); await c('Begin'); await c('Yes, save everything'); await password(); await p.waitForSelector(`.avviso.ambra:has-text("${I('The sites have been down for')}")`); await p.waitForTimeout(3500); await foto("salvataggio"); await vedi('Copy ready'); await foto('salvato'); await c('Back to home'); await vedi('Last copy'); await stira(); },
    async verifica() { await stira([[1e6, 21]]); await va('verifica'); await c('Verify', 'form button'); await password(); await p.waitForSelector('.elenco'); await foto('verifica'); await c('Back to home'); await vedi('Last copy'); },
    async ritorno() { // «Back to home» deve funzionare ogni volta, non solo la prima
      await va(); for (const volta of [1, 2, 3]) { await c('Check', '.righe button'); await c('Check', 'dialog button'); await vedi('The copies are intact'); await vedi('there are no errors'); if (volta === 1) { await c('Technical details', 'summary'); await foto('controllo', true); } await c('Back to home'); await vedi('Last copy'); if (new URL(p.url()).hash) throw Error('indirizzo sporco: ' + p.url()); }
    },
    async permesso() { scrivi('programmate.json'); await va('programmate'); await p.fill('#ora', '9.30'); await c('Turn on'); await password(); await vedi('Scheduled copies are on'); await foto('permesso'); await c('Back to home'); await vedi('Every Sunday at 09:30'); await foto('dopo-permesso'); },
    async spostamento() { await va('sposta'); await p.fill('#nome-cartella', 'Copies of the VPS'); await c('Move the copies'); await vedi('Copies moved'); await foto('spostate'); await c('Back to home'); await vedi('Last copy'); },
  };
  for (const nome of volute.length ? volute : Object.keys(scene)) { console.log('- ' + nome); await scene[nome](); }
  if (errori.length) { console.log('ERRORI NELLA PAGINA: ' + errori.join('; ')); process.exitCode = 1; }
  await b.close();
})().catch(e => { console.log('NO ' + e.message.split('\n').slice(0, 5).join(' ')); process.exit(1); });
