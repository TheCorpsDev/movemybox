// Usa l'interfaccia come farebbe una persona. Lo lancia prova-interfaccia.sh.
const { chromium } = require('/d/playwright'), fs = require('fs');
const ok = t => console.log('ok   ' + t);
(async () => {
  const url = fs.readFileSync('/d/interfaccia.log', 'utf8').match(/http:\S+/)[0], errori = [];
  const b = await chromium.launch(), p = await (await b.newContext({ locale: 'it-IT', viewport: { width: 1100, height: 900 } })).newPage();
  p.setDefaultTimeout(150000); p.on('pageerror', e => errori.push(e.message)); p.on('console', m => m.type() === 'error' && errori.push(m.text()));
  const c = (t, tag = 'button') => p.click(`${tag}:has-text("${t}")`), vedi = (t, ms) => p.waitForSelector(`text=${t}`, ms && { timeout: ms });
  const password = async v => { await p.waitForSelector('.domanda input[type=password]'); await p.fill('.domanda input[type=password]', v); await c('Continua'); };
  const impronta = async () => { await vedi('Impronta'); const i = await p.textContent('.domanda code'); if (!/^SHA256:\S{43}$/.test(i)) throw new Error('impronta strana: ' + i); await c('È lei, continua'); };
  const scegli = async m => p.click(`.scelta label:has-text("${m}")`);
  const comincia = async () => { await c('Salva', 'a.tasto'); await scegli('vecchia'); await c('Comincia'); await c('Sì, salva tutto'); };
  const casa = async () => { await c('Torna all’inizio'); await vedi('Ultima copia'); };
  await p.goto(url); await p.waitForSelector('h1');
  try {
    await ({
      async salva() {
        await c('Prepara MoveMyBox'); await vedi('Tutto pronto'); await c('Torna all’inizio'); await vedi('Nessuna copia'); ok('prima volta: strumenti e chiave');
        await comincia(); await impronta(); await password('sbagliata'); await vedi('La password non è giusta'); await password('segreta'); ok('impronta, password sbagliata e poi giusta');
        await vedi('Copia con i siti accesi'); await p.waitForSelector('.ora:has-text("siti accesi")'); await p.reload(); await p.waitForSelector('.passi .ora'); ok('pagina ricaricata a metà: il lavoro continua');
        await vedi('/siti sono fermi da/'); ok('avviso con i siti fermi'); await vedi('Copia pronta');
        console.log('     ' + await p.textContent('.gruppo .avviso')); const reg = await p.textContent('.registro'); if (reg.includes('segreta') || reg.includes('sbagliata')) throw new Error('password nel registro');
        ok('copia pronta, nessuna password nel registro'); await casa();
      },
      async ferma() {
        await comincia(); await password('segreta'); await vedi('/siti sono fermi da/'); await c('Ferma'); await p.click('dialog button:has-text("Ferma")'); await p.waitForSelector('h1:text-is("Fermato")', { timeout: 60000 });
        const testo = await p.textContent('.gruppo'); console.log('     ' + testo); if (!testo.includes('sono stati riaccesi')) throw new Error('siti non riaccesi'); ok('fermato con i siti spenti: riaccesi'); await casa();
      },
      async uccidi() { await comincia(); await password('segreta'); await vedi('/siti sono fermi da/'); ok('siti fermi, ora uccido il programma'); },
      async ripristina() {
        const via = async () => {
          await c('Ripristina', 'a'); console.log('     ' + await (await vedi('/su un disco di almeno/')).textContent()); await p.fill('#indirizzo', 'emergenza'); await c('Controlla la macchina'); await impronta(); };
        const cancella = async () => { await vedi('Questo disco verrà cancellato'); await p.fill('.domanda input', 'vecchia'); if (await p.isEnabled('button:has-text("Cancella e ripristina")')) throw new Error('indirizzo sbagliato accettato'); console.log('     ' + await p.textContent('.dati')); await p.fill('.domanda input', 'emergenza'); await c('Cancella e ripristina'); };
        await via(); await password('sbagliata'); await vedi('La password non è giusta'); await password('segreta'); await cancella(); ok('disco mostrato, indirizzo sbagliato rifiutato');
        await p.waitForSelector('.ora:has-text("Copia dei file") .corpo'); console.log('     avanzamento: ' + await p.textContent('.ora .corpo')); await c('Ferma'); await p.click('dialog button:has-text("Ferma")'); await p.waitForSelector('h1:text-is("Fermato")', { timeout: 40000 }); ok('ripristino fermato a metà'); await casa();
        await via(); await password('segreta'); await cancella(); await p.waitForSelector('.ora:has-text("Rilettura")'); await vedi('VPS ripristinata'); ok('rifatto subito dopo, riuscito');
      },
      async accendi() {
        await c('Accendi i servizi'); await scegli('nuova'); if (await p.isEnabled('form button[type=submit]')) throw new Error('si accende senza conferma'); await p.click('.spunta'); await c('Accendi i servizi');
        await impronta(); ok('stesso indirizzo, chiavi SSH di prima: nessun rifiuto'); await password('segreta'); await vedi('Servizi accesi'); console.log('     ' + await p.$$eval('.elenco li', e => e.map(x => x.textContent.replace(/(acceso|spento)/, ': $1')).join(', ')));
        await c('Verifica adesso'); await vedi('Verifica una VPS'); await scegli('nuova'); await c('Verifica'); await password('segreta'); await p.waitForSelector('h1:text-is("Tutto corrisponde")'); console.log('     ' + await p.$$eval('.elenco li', e => e.length) + ' confronti'); ok('tutto corrisponde');
      },
    })[process.argv[2]]();
    if (errori.length) throw new Error('errori nella pagina: ' + errori.join('; '));
  } catch (e) { console.log('NO   ' + e.message.split('\n').slice(0, 4).join(' ')); console.log((await p.textContent('.registro').catch(() => '')).slice(-1500)); await p.screenshot({ path: '/d/guasto.png', fullPage: true }).catch(() => {}); process.exitCode = 1; }
  await b.close();
})();
