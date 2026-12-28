// Usa l'interfaccia come farebbe una persona. Lo lancia prova-interfaccia.sh.
const { chromium } = require('/d/playwright'), fs = require('fs');
const ok = t => console.log('ok   ' + t);
(async () => {
  const url = fs.readFileSync('/d/interfaccia.log', 'utf8').match(/http:\S+/)[0], errori = [];
  const b = await chromium.launch(), p = await (await b.newContext({ locale: 'en-GB', viewport: { width: 1100, height: 900 } })).newPage();
  p.setDefaultTimeout(150000); p.on('pageerror', e => errori.push(e.message)); p.on('console', m => m.type() === 'error' && errori.push(m.text()));
  const c = (t, tag = 'button') => p.click(`${tag}:has-text("${t}")`), vedi = (t, ms) => p.waitForSelector(`text=${t}`, ms && { timeout: ms });
  const password = async v => { await p.waitForSelector('.domanda input[type=password]'); await p.fill('.domanda input[type=password]', v); await c('Continue'); };
  const impronta = async () => { await vedi('Fingerprint'); const i = await p.textContent('.domanda code'); if (!/^SHA256:\S{43}$/.test(i)) throw new Error('impronta strana: ' + i); await c('That’s it, continue'); };
  const scegli = async m => p.click(`.scelta label:has-text("${m}")`);
  const comincia = async () => { await c('Save', 'a.tasto'); await scegli('vecchia'); await c('Begin'); await c('Yes, save everything'); };
  const casa = async () => { await c('Back to home'); await vedi('Last copy'); };
  await p.goto(url); await p.waitForSelector('h1');
  try {
    await ({
      async salva() {
        await c('Set up MoveMyBox'); await vedi('All set'); await c('Back to home'); await vedi('No copy of your VPS'); ok('prima volta: strumenti e chiave');
        await comincia(); await impronta(); await password('sbagliata'); await vedi('The password is wrong'); await password('segreta'); ok('impronta, password sbagliata e poi giusta');
        await vedi('Copy with the sites up'); await p.waitForSelector('.ora:has-text("sites up")'); await p.reload(); await p.waitForSelector('.passi .ora'); ok('pagina ricaricata a metà: il lavoro continua');
        await vedi('/sites have been down for/'); ok('avviso con i siti fermi'); await vedi('Copy ready');
        console.log('     ' + await p.textContent('.gruppo .avviso')); const reg = await p.textContent('.registro'); if (reg.includes('segreta') || reg.includes('sbagliata')) throw new Error('password nel registro');
        ok('copia pronta, nessuna password nel registro'); await casa();
      },
      async ferma() {
        await comincia(); await password('segreta'); await vedi('/sites have been down for/'); await c('Stop'); await p.click('dialog button:has-text("Stop")'); await p.waitForSelector('h1:text-is("Stopped")', { timeout: 60000 });
        const testo = await p.textContent('.gruppo'); console.log('     ' + testo); if (!testo.includes('are up again')) throw new Error('siti non riaccesi'); ok('fermato con i siti spenti: riaccesi'); await casa();
      },
      async uccidi() { await comincia(); await password('segreta'); await vedi('/sites have been down for/'); ok('siti fermi, ora uccido il programma'); },
      async ripristina() {
        const via = async () => {
          await c('Restore', 'a'); console.log('     ' + await (await vedi('/on a disk of at least/')).textContent()); await p.fill('#indirizzo', 'emergenza'); await c('Check the machine'); await impronta(); };
        const cancella = async () => { await vedi('This disk will be erased'); await p.fill('.domanda input', 'vecchia'); if (await p.isEnabled('button:has-text("Erase and restore")')) throw new Error('indirizzo sbagliato accettato'); console.log('     ' + await p.textContent('.dati')); await p.fill('.domanda input', 'emergenza'); await c('Erase and restore'); };
        await via(); await password('sbagliata'); await vedi('The password is wrong'); await password('segreta'); await cancella(); ok('disco mostrato, indirizzo sbagliato rifiutato');
        await p.waitForSelector('.ora:has-text("Copying the files") .corpo'); console.log('     avanzamento: ' + await p.textContent('.ora .corpo')); await c('Stop'); await p.click('dialog button:has-text("Stop")'); await p.waitForSelector('h1:text-is("Stopped")', { timeout: 40000 }); ok('ripristino fermato a metà'); await casa();
        await via(); await password('segreta'); await cancella(); await p.waitForSelector('.ora:has-text("Reading every file back")'); await vedi('VPS restored'); ok('rifatto subito dopo, riuscito');
      },
      async accendi() {
        await c('Start the services'); await scegli('nuova'); if (await p.isEnabled('form button[type=submit]')) throw new Error('si accende senza conferma'); await p.click('.spunta'); await c('Start the services');
        await impronta(); ok('stesso indirizzo, chiavi SSH di prima: nessun rifiuto'); await password('segreta'); await vedi('Services started'); console.log('     ' + await p.$$eval('.elenco li', e => e.map(x => x.textContent.replace(/(on|off|still)( |$)/, ': $1$2')).join(', ')));
        await c('Verify now'); await vedi('Verify a VPS'); await scegli('nuova'); await c('Verify'); await password('segreta'); await p.waitForSelector('h1:text-is("Everything matches")'); console.log('     ' + await p.$$eval('.elenco li', e => e.length) + ' confronti'); ok('tutto corrisponde');
      },
    })[process.argv[2]]();
    if (errori.length) throw new Error('errori nella pagina: ' + errori.join('; '));
  } catch (e) { console.log('NO   ' + e.message.split('\n').slice(0, 4).join(' ')); console.log((await p.textContent('.registro').catch(() => '')).slice(-1500)); await p.screenshot({ path: '/d/guasto.png', fullPage: true }).catch(() => {}); process.exitCode = 1; }
  await b.close();
})();
