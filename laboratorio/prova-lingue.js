// Le due lingue della finestra, senza aprirla: ogni frase del codice ha la sua traduzione, nessuna avanza,
// i pezzi che cambiano sono gli stessi, e i messaggi tradotti del motore esistono davvero. Un secondo.
//   node laboratorio/prova-lingue.js
const fs = require('fs'), path = require('path'), vm = require('vm');
process.chdir(path.join(__dirname, '..'));
const leggi = f => fs.readFileSync(f, 'utf8'), guai = [], ok = t => console.log('ok   ' + t);
const apri = lingua => vm.runInNewContext(leggi('interfaccia/pagina/lingue.js') + ';({ T, traduci, frase, ITALIANO, MOTORE, LUOGO })', { navigator: { language: lingua }, document: { documentElement: {} } });
const it = apri('it-IT'), en = apri('en-US');

function frasi(src) { // le chiavi dei T`…`, anche uno dentro l'altro
  const trovate = [];
  const salta = i => { // da dopo l'accento grave a dopo quello che chiude; torna la chiave e dove finisce
    let chiave = '', n = 0;
    while (src[i] !== '`') {
      if (src[i] === '\\') { chiave += src[i + 1]; i += 2; }
      else if (src.startsWith('${', i)) { chiave += `{${n++}}`; i = codice(i + 2); }
      else chiave += src[i++];
    }
    return [chiave, i + 1];
  };
  const codice = (i, fino = '}') => {
    for (let aperte = 0; i < src.length;) {
      if (src[i] === '`') { const mia = src[i - 1] === 'T' && !/[\w$]/.test(src[i - 2]), [chiave, fine] = salta(i + 1); if (mia) trovate.push(chiave); i = fine; continue; }
      if (src[i] === "'") { do i += src[i] === '\\' ? 2 : 1; while (src[i] !== "'"); i++; continue; }
      if (src.startsWith('//', i) && /[\s;]/.test(src[i - 1] || ' ')) { i = src.indexOf('\n', i); continue; }
      if (src[i] === '/' && /[(,=:[!&|?]\s*$/.test(src.slice(Math.max(0, i - 3), i))) { let dentro = false; do { if (src[i] === '\\') i++; else if (src[i] === '[') dentro = true; else if (src[i] === ']') dentro = false; i++; } while (src[i] !== '/' || dentro); i++; continue; }
      if (src[i] === '{') aperte++;
      if (src[i] === '}' && fino && !aperte--) return i + 1;
      i++;
    }
    return i;
  };
  codice(0, ''); return trovate;
}
const pezzi = s => (s.match(/\{\d\}/g) || []).sort().join();
const usate = new Set(['interfaccia/pagina/app.js', 'programma/pagina/avvio.js'].flatMap(f => frasi(leggi(f))));
if (usate.size < 300) guai.push(`trovate solo ${usate.size} frasi: la ricerca non funziona`);
for (const f of usate) if (!(f in it.ITALIANO)) guai.push('senza traduzione: ' + f);
for (const f in it.ITALIANO) if (!usate.has(f)) guai.push('non si usa più: ' + f);
for (const [a, b] of [...Object.entries(it.ITALIANO), ...Object.entries(it.MOTORE)]) if (pezzi(a) !== pezzi(b)) guai.push('pezzi diversi: ' + a);
ok(`${usate.size} frasi della finestra`);

// Il motore scrive solo in inglese: se una sua frase cambia, qui la traduzione non la riconoscerebbe più.
const tutti = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile()).map(f => path.join(dir, f.name));
const motore = ['movemybox', 'install.sh', 'interfaccia/server.py', ...tutti('lib'), ...tutti('programma/src-tauri/src')].map(leggi).join('\n');
for (const f in it.MOTORE) for (const p of f.split(/\{\d\}/)) {
  const [nome, resto] = /^[A-Z][^:]*: /.test(p) && !motore.includes(p) ? [p.slice(0, p.indexOf(':')), p.slice(p.indexOf(':'))] : [p, '']; // confronta.sh: uguali "Nome"
  if (!motore.includes(nome) || !motore.includes(resto)) guai.push('il motore non scrive: ' + f);
}
// E al contrario: ogni errore che si può leggere nella finestra ha la sua traduzione. Questi no: li dà solo chi scrive il comando a mano.
const SOLO_A_MANO = /^(unknown option|a scheduled copy is always|say how many|the folder is set by|the full path is needed|no free port)/;
const errori = [...motore.matchAll(/(?:\berrore "|sys\.exit\(f?"ERROR: |(?:Value|Runtime)Error\(f?")((?:[^"$\\{\n]|\\.|\$\(\((?:[^()])*\)\)|\$\((?:[^()]|\([^()]*\))*\)|\$?\{[^}]*\}|\$\w+)+)"/g)]
  .map(m => m[1].replace(/\$\(\(.*?\)\)|\$\((?:[^()]|\([^()]*\))*\)|\$?\{[^}]*\}|\$\w+/g, 'X')).filter(e => / /.test(e) && !SOLO_A_MANO.test(e));
for (const e of errori) if (it.traduci(e) === e && !['invalid request', 'unknown action', 'invalid copy code'].includes(e)) guai.push('errore senza traduzione: ' + e);
ok(`${Object.keys(it.MOTORE).length} messaggi del motore, ${errori.length} errori controllati`);

const notifiche = [...['main.rs', 'orario.rs'].map(f => leggi('programma/src-tauri/src/' + f)).join('\n').matchAll(/^.*(?:avvisa|non_riuscita)\(.*$/gm)].flatMap(([r]) => [...r.matchAll(/"([A-Z][^"]+)"/g)].map(m => m[1])), notificate = leggi('programma/src-tauri/src/lingua.rs');
for (const n of notifiche) if (!notificate.includes(`"${n}"`)) guai.push('notifica senza traduzione: ' + n);
if (notifiche.length < 8) guai.push('notifiche non trovate'); else ok(`${notifiche.length} testi delle notifiche di Windows`);

const uguale = (a, b) => a === b || guai.push(`atteso «${b}», è «${a}»`);
uguale(it.T`Last copy: ${'oggi'}`, 'Ultima copia: oggi'); uguale(en.T`Last copy: ${'today'}`, 'Last copy: today');
uguale(it.T`Check^title`, 'Controllo'); uguale(en.T`Check^title`, 'Check'); uguale(it.T`${'{1}'} of ${'b'}`, '{1} di b');
uguale(it.traduci('Users: 3 of 3'), 'Utenti: 3 su 3'); uguale(en.traduci('Users: 3 of 3'), 'Users: 3 of 3'); uguale(it.traduci('ssh: something else'), 'ssh: something else'); uguale(it.traduci(undefined), '');
uguale(it.frase('the save failed. If the services were off, the VPS starts them again by itself.').slice(0, 26), 'Salvataggio non riuscito. '); uguale(en.frase('the save failed.'), 'The save failed.'); uguale(en.frase(undefined), '');
uguale(it.LUOGO, 'it-IT'); uguale(apri('fr-FR').LUOGO, 'en-GB');
if (guai.length) { console.log(guai.map(g => 'NO   ' + g).join('\n')); process.exit(1); }
ok('italiano con PC in italiano, inglese con tutti gli altri');
