'use strict';
// La pagina non decide nulla: mostra ciò che scrive ./movemybox e gli passa le risposte.

const $ = s => document.querySelector(s);
const PAGINA = $('#pagina');

/* ---------- mattoni ---------- */
const DISEGNI = {
  vps: 'M5 4h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 13h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zM7.5 7.5h.01M7.5 16.5h.01M12 7.5h4.5M12 16.5h4.5',
  pc: 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 20h7M12 16v4',
  fatto: 'M5 12.5l4.5 4.5L19 7.5', no: 'M7 7l10 10M17 7L7 17', spento: 'M7 12h10',
  avanti: 'M9 6l6 6-6 6', indietro: 'M15 6l-6 6 6 6',
  attenzione: 'M12 4L2.8 19.5h18.4zM12 10v4.5M12 17h.01', nota: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
};
function icona(nome) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': nome === 'vps' || nome === 'pc' ? 1.4 : 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', DISEGNI[nome]); s.append(p); return s;
}
function h(tipo, attributi = {}, ...figli) { // il testo entra sempre come testo, mai come HTML
  const [tag, ...classi] = tipo.split('.'), e = document.createElement(tag || 'div');
  if (classi.length) e.className = classi.join(' ');
  for (const [k, v] of Object.entries(attributi)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...figli.flat().filter(f => f != null && f !== false)); return e;
}
const tasto = (testo, fai, classe = '', altro = {}) => h('button.tasto' + (classe && '.' + classe), { type: 'button', onclick: fai, ...altro }, testo);
const collegamento = (testo, dove, classe = '') => h('a.tasto' + (classe && '.' + classe), { href: '#' + dove }, testo);
const avviso = (tono, ...testo) => h('.avviso' + (tono && '.' + tono), {}, icona(tono === 'ambra' || tono === 'rosso' ? 'attenzione' : 'nota'), h('div', {}, ...testo));
const indietro = () => h('a.indietro', { href: '#' }, icona18('indietro'), 'Home');
function icona18(n) { const i = icona(n); i.setAttribute('width', 18); i.setAttribute('height', 18); return i; }

const numero = n => new Intl.NumberFormat('en-GB').format(n);
const gb = b => b >= 1e12 ? new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(b / 1e12) + ' TB' : b >= 1e9 ? new Intl.NumberFormat('en-GB', { maximumFractionDigits: b < 1e10 ? 1 : 0 }).format(b / 1e9) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB';
function durata(s) {
  s = Math.max(0, Math.round(s));
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '');
  return Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
}
function quando(iso) {
  const d = new Date(iso), oggi = new Date(), ora = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const giorni = Math.round((new Date(oggi.toDateString()) - new Date(d.toDateString())) / 864e5);
  if (giorni === 0) return `today at ${ora}`;
  if (giorni === 1) return `yesterday at ${ora}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: d.getFullYear() === oggi.getFullYear() ? undefined : 'numeric' }) + ` at ${ora}`;
}

/* ---------- dialogo col programma ---------- */
let gettone = sessionStorage.getItem('gettone');
if (location.pathname.startsWith('/entra/')) {
  gettone = location.pathname.slice(7); sessionStorage.setItem('gettone', gettone);
  history.replaceState(null, '', '/' + location.hash);
}
class Rifiutata extends Error {}
async function chiama(dove, corpo) {
  const r = await fetch('/api/' + dove, { method: corpo ? 'POST' : 'GET', headers: { 'X-MoveMyBox': gettone || '', ...(corpo && { 'Content-Type': 'application/json' }) }, body: corpo && JSON.stringify(corpo) });
  const dati = await r.json();
  if (r.status === 403) throw new Rifiutata(dati.errore);
  if (!r.ok) throw new Error(dati.errore);
  return dati;
}

function chiedi({ titolo, testo, si, no = 'Cancel', pericolo }) { // finestra di conferma
  const d = $('#conferma');
  return new Promise(esito => {
    const chiudi = v => { d.close(); esito(v); };
    d.replaceChildren(h('h2', { id: 'conferma-titolo' }, titolo), h('p', {}, testo),
      h('.tasti', {}, tasto(no, () => chiudi(false), '', { autofocus: true }), tasto(si, () => chiudi(true), pericolo ? 'pericolo' : 'primo')));
    d.oncancel = () => esito(false); d.showModal();
  });
}

const apriFile = (cosa, testo = 'Open') => stato.windows ? tasto(testo, () => chiama('mostra', { cosa }).catch(mostraErrore)) : null;

/* ---------- schermate ---------- */
let stato = null, lavoro = null, vista = null;
const buona = () => stato.copie.find(c => c.buona);

function viaggio(da, a, corre) {
  const capo = (cosa, nome) => h('.capo', {}, icona(cosa), h('span', {}, nome));
  return h('.viaggio' + (corre ? '.in-corso' : ''), {}, capo(...da), h('.strada', {}, h('.scatola', {}, h('img', { src: '/icona.svg', alt: '' }))), capo(...a));
}

function casa() {
  const copia = buona(), v = viaggio(['vps', copia ? copia.nome : 'Your VPS'], ['pc', 'This PC']);
  v.style.setProperty('--dove', copia ? 1 : 0);
  const riga = (titolo, testo, ...azione) => h('div', {}, h('div', {}, h('h3', {}, titolo), h('p', {}, ...testo)), ...azione);
  const porta = (dove, titolo, testo) => h('a', { href: '#' + dove }, h('div', {}, h('h3', {}, titolo), h('p', {}, testo)), icona('avanti'));

  if (!stato.chiave.esiste || !stato.strumenti) return [
    h('section.apertura', {}, v, h('.titolone', {}, h('h1', {}, 'Put your VPS in a box'),
      h('p.sotto', {}, 'MoveMyBox copies the whole VPS to this PC, encrypted, and puts it back identical on another machine whenever you want. ' + (stato.chiave.esiste ? 'First it downloads two tools: the copies and the key you already have stay where they are.' : 'First it downloads two tools and creates the key of the copies.'))),
    h('.tasti', {}, tasto('Set up MoveMyBox', () => avvia({ azione: 'prepara' }), 'primo'))), comeFunziona()];

  if (!stato.collegata || stato.sparita) return [
    h('section.apertura', {}, viaggio(['vps', 'Your VPS'], ['pc', 'This PC']), h('.titolone', {}, h('h1', {}, stato.collegata ? 'The copies cannot be found' : `Drive ${stato.cartella.slice(0, 2)} is not connected`),
      h('p.sotto', {}, 'The copies are in ', h('code', {}, stato.cartella), stato.collegata ? ', but that folder no longer exists or is empty. If you moved or renamed it, put it back where it was.' : '. Connect it and try again: the copies are not lost.')),
    h('.tasti', {}, tasto('Try again', async () => { try { stato = await chiama('stato'); disegna(); } catch (e) { mostraErrore(e); } }, 'primo'))), suQuestoPC(riga)];

  const t = stato.trasloco;
  return [
    h('section.apertura', {}, v,
      h('.titolone', {},
        h('h1', {}, copia ? `Last copy: ${quando(copia.quando)}` : 'No copy of your VPS yet'),
        h('p.sotto', {}, copia ? `It holds the whole VPS ${copia.nome}: ${numero(copia.file)} files, ${gb(copia.byte)}. It was read back in full and it is good. What the apps wrote afterwards is not in it.`
          : 'The first copy downloads everything and can take half an hour. Later ones only download what changed.')),
      h('.tasti', {}, collegamento(copia ? 'Save again' : 'Save the VPS', 'salva', 'primo'))),

    h('section.gruppo', {}, h('h2', {}, 'The copies'), h('.foglio.righe', {},
      porta('programmate', 'Scheduled copies', testoProgrammate()),
      riga('Where they are', [`They take up ${gb(stato.spazio.usati)} in `, h('code', {}, stato.cartella), `. ${gb(stato.spazio.liberi)} free${stato.spazio.disco ? ' on ' + stato.spazio.disco : ''}.`],
        h('.tasti', {}, stato.dischi.length && !stato.fissa && (copia || stato.copie.length) ? collegamento('Move', 'sposta') : null, copia ? apriFile('copie', 'Open') : null)),
      riga('How many to keep', [stato.tieni ? `After each successful save, the latest ${stato.tieni} stay and the older ones are deleted.` : 'None are deleted. Each copy only adds what changed.'],
        pillole('tieni', 'How many copies to keep', [[0, 'All'], ...(stato.tieni && ![3, 5, 10].includes(stato.tieni) ? [[stato.tieni, String(stato.tieni)]] : []), [3, '3'], [5, '5'], [10, '10']], stato.tieni, cambiaTieni)),
      copia ? riga('Check', ['Reads all the copies back and looks for errors. It does not touch the VPS.'], h('.tasti', {}, tasto('Check', controllaCopie))) : null)),

    h('section.gruppo', {}, h('h2', {}, 'Put it back on another machine'), h('.foglio.righe', {},
      porta('trasloco', 'Guided move', t ? `In progress, at the step “${PASSI_TRASLOCO[t.passo]}”. Pick it up from there.` : 'It walks you through from start to finish: moving to a new VPS, pausing the one you have, or resuming it.'),
      porta('ripristina', 'Restore', 'Rewrites a new VPS with the copy, step by step.'),
      porta('accendi', 'Start', 'Starts sites and containers, which stay off after a restore.'),
      porta('verifica', 'Verify', 'Compares a VPS with the copy: packages, containers, databases, sites.'))),

    suQuestoPC(riga),
    comeFunziona(),
  ];
}
function suQuestoPC(riga) {
  return h('section.gruppo', {}, h('h2', {}, 'On this PC'), h('.foglio.righe', {},
    riga('Key', ['Without this key the copies never open again. Keep it in your password manager too: it is in the file ', h('code', {}, stato.chiave.percorso), '.'], h('.tasti', {}, apriFile('chiave'))),
    stato.comando === null ? null : riga('Terminal command', stato.comando ? ['In Ubuntu you can type ', h('code', {}, 'movemybox'), ' and do the same things without this window.'] : ['Optional: adds to Ubuntu the command ', h('code', {}, 'movemybox'), ', to do the same things without this window.'],
      h('.tasti', {}, tasto(stato.comando ? 'Remove' : 'Add', cambiaComando))),
    stato.programma ? h('div', { id: 'versione' }, ...rigaVersione()) : riga(`Version ${stato.versione}`, ['To update, download the new version and run again ', h('code', {}, './install.sh'), '.'])));
}
async function cambiaTieni(n) {
  const via = stato.copie.filter(c => c.buona).length - n;
  if (n && via > 0 && !await chiedi({ titolo: `Keep only the latest ${n}?`, testo: `You have more than that now: at the next successful save ${via === 1 ? 'the oldest one will be deleted' : `the ${via} oldest ones will be deleted`} for good.`, si: `Keep ${n}`, pericolo: true })) return disegna(true);
  try { await chiama('tieni', { quante: n }); stato = await chiama('stato'); disegna(true); } catch (e) { mostraErrore(e); }
}

/* ---------- aggiornamenti: li cerca e li installa il programma, qui si vede e si decide ---------- */
let nuova = { stato: 'mai' };
function rigaVersione() {
  const testi = { mai: 'It looks for new versions by itself. It installs them only when you say so.', cerco: 'Looking for a new version.', aggiornato: 'This is the latest version.', pronta: `Version ${nuova.versione} is out. The program closes, updates and opens again.`,
    scarico: nuova.percento ? `Downloading ${nuova.versione}: ${nuova.percento}%.` : `Downloading ${nuova.versione}.`, errore: nuova.testo, copia: 'This copy is not installed: only the one set up by the installer can update.' };
  const occupato = nuova.stato === 'cerco' || nuova.stato === 'scarico';
  return [h('div', {}, h('h3', {}, `Version ${stato.versione}`), h('p', { 'aria-live': 'polite' }, testi[nuova.stato])),
    h('.tasti', {}, nuova.stato === 'copia' ? null : nuova.stato === 'pronta' ? tasto('Update', () => aggiorna(true), 'primo') : tasto('Check for updates', () => aggiorna(false), '', { disabled: occupato }))];
}
const aggiorna = installa => chiama('aggiorna', { installa }).catch(mostraErrore);
addEventListener('aggiornamento', e => {
  nuova = e.detail;
  $('#versione')?.replaceChildren(...rigaVersione());
  mostraNovita();
});
function mostraNovita() { // un cenno in alto, da qualunque pagina, ma non durante un lavoro
  const c = $('#novita'); c.hidden = nuova.stato !== 'pronta' || !!(lavoro && !lavoro.fine);
  c.replaceChildren(c.hidden ? '' : tasto(`Update to ${nuova.versione}`, () => aggiorna(true)));
}

async function cambiaComando() {
  try { await chiama('comando', { attivo: !stato.comando }); stato = await chiama('stato'); disegna(true); } catch (e) { mostraErrore(e); }
}
function comeFunziona() {
  const passo = (n, titolo, testo) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, titolo), h('.corpo', {}, testo));
  return h('details', {}, h('summary', {}, icona('avanti'), 'How it works'), h('section.foglio.imbottito.modulo', {}, h('ol.passi', {},
    passo(1, 'Save', 'Copies the whole VPS while the sites are up. Then it stops them for a few minutes, copies the latest changes and starts them again. The copy stays on this PC, encrypted with your key.'),
    passo(2, 'Restore', 'Whenever you want, even months later, it rewrites a new VPS with the copy: programs, sites, databases, users and passwords are as they were. Only the address changes.'),
    passo(3, 'Start', 'After a restore the sites stay off, so that two VPSs never work at the same time. You start them when the new one is to take the place of the old one.'),
    passo(4, 'Verify', 'Compares the new VPS with the copy, databases included. Cancel the old one only when everything matches.')),
  h('p.guida', {}, 'A copy is a snapshot: what the apps write afterwards is not in it. Make it right before moving or cancelling. For now it works with Contabo VPSs running Ubuntu.')));
}
async function controllaCopie() {
  if (await chiedi({ titolo: 'Read all the copies back?', testo: `It reads ${gb(stato.spazio.usati)} and looks for errors. It takes a few minutes and does not touch the VPS.`, si: 'Check' })) avvia({ azione: 'controlla' });
}

function sceltaMacchina(alCambio, iniziale) { // le macchine di ~/.ssh/config, oppure un indirizzo scritto a mano
  const altra = h('input', { type: 'text', placeholder: 'for example root@203.0.113.7', 'aria-label': 'Address of the machine', autocomplete: 'off', spellcheck: 'false', oninput: () => alCambio() });
  const nota = stato.macchine.some(m => m.nome === iniziale); if (iniziale && !nota) altra.value = iniziale;
  const radio = [...stato.macchine.map(m => [m.nome, m.nome]), ['', 'Another address']].map(([valore, testo], i) =>
    h('label', {}, h('input', { type: 'radio', name: 'macchina', value: valore, checked: iniziale ? valore === (nota ? iniziale : '') : i === 0, onchange: () => { mostra(); if (!valore) altra.focus(); alCambio(); } }), h('span', {}, testo)));
  const campo = h('fieldset.campo', {}, h('legend', {}, 'Which machine?'), h('.scelta', { hidden: !stato.macchine.length }, ...radio), altra);
  const scelta = () => campo.querySelector('input[name=macchina]:checked').value;
  const mostra = () => { altra.hidden = scelta() !== ''; };
  mostra();
  return { campo, valore: () => scelta() || altra.value.trim(), indirizzo: () => stato.macchine.find(m => m.nome === scelta())?.indirizzo || altra.value.trim().replace(/^.*@/, '') };
}
function pillole(nome, etichetta, voci, scelto, alCambio = () => {}) { // una scelta fra poche, sempre tutte in vista
  return h('.scelta', { role: 'radiogroup', 'aria-label': etichetta }, ...voci.map(([valore, testo]) => h('label', {}, h('input', { type: 'radio', name: nome, value: valore, checked: valore === scelto, onchange: () => alCambio(valore) }), h('span', {}, testo))));
}
const sceltoIn = (dove, nome) => dove.querySelector(`input[name=${nome}]:checked`)?.value;
const campo = (titolo, ...dentro) => h('fieldset.campo', {}, h('legend', {}, titolo), ...dentro);
function spunta(titolo, testo, alCambio = () => {}) {
  const input = h('input', { type: 'checkbox', onchange: alCambio });
  return { riga: h('label.spunta', {}, input, h('span.quadro', {}, icona('fatto')), h('span', {}, titolo, h('small', {}, testo))), acceso: () => input.checked };
}
const testa = (titolo, testo) => h('.titolone', {}, indietro(), h('h1', {}, titolo), h('p.guida', {}, testo));
const modulo = (invia, ...figli) => h('form.foglio.imbottito.modulo', { onsubmit: e => { e.preventDefault(); invia(); } }, ...figli);
const invio = (testo, classe = 'primo') => h('button.tasto.' + classe, { type: 'submit' }, testo);

function paginaSalva() {
  const macchina = sceltaMacchina(() => {}), caldo = spunta('Copy only with the sites up', 'It stops nothing and helps you get ahead. On its own it is not enough for a restore.');
  return [testa('Save the VPS', 'Copies everything while the sites are up, then stops them for a few minutes for the latest changes. They start again by themselves, even if this PC goes off.'),
    modulo(() => avvia({ azione: 'salva', macchina: macchina.valore(), solo_caldo: caldo.acceso() }), macchina.campo, caldo.riga, h('.tasti', {}, invio('Begin')))];
}

function paginaRipristina() {
  const copia = buona();
  if (!copia) return senzaCopia('Restore');
  const ricetta = h('p', {}, 'From the Contabo panel, install the same version of Ubuntu as the copy, then wait for the machine to boot once.');
  scheda(copia.codice).then(s => ricetta.replaceChildren('From the Contabo panel, install ', h('b', {}, s.sistema), `, on a disk of at least ${Math.ceil((+s.root_usati + 2147483648) / 1e9)} GB. Then wait for the machine to boot once.`), () => {});
  const indirizzo = h('input', { type: 'text', id: 'indirizzo', placeholder: 'for example 203.0.113.7', autocomplete: 'off', spellcheck: 'false' });
  const rifai = spunta('This machine already holds a restore to redo', 'Needed only if you have already restored this copy on that machine.');
  const passo = (n, titolo, ...corpo) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, titolo), h('.corpo', {}, ...corpo));
  return [testa('Restore on a new VPS', `Rewrites the whole machine with the copy from ${quando(copia.quando)}. Before erasing anything it shows you the disk and asks for confirmation.`),
    modulo(() => avvia({ azione: 'ripristina', macchina: indirizzo.value, copia: copia.codice, rifai: rifai.acceso() }), h('ol.passi', {},
      passo(1, 'Install Ubuntu', ricetta),
      passo(2, 'Boot it in rescue mode', h('p', {}, 'From the same panel, start the Rescue System and choose a password. You will be asked for it here in a moment.')),
      passo(3, 'Type its address', h('label.solo-voce', { for: 'indirizzo' }, 'Address of the new VPS'), indirizzo, rifai.riga)),
    h('.tasti', {}, invio('Check the machine')))];
}

function paginaAccendi() {
  const copia = buona(), nota = h('div');
  const vecchia = spunta('The old VPS is off, or its services are stopped', 'With two VPSs running at once, notifications and scheduled jobs would go out twice.', () => aggiorna());
  const macchina = sceltaMacchina(() => aggiorna()), via = invio('Start the services');
  function aggiorna() {
    via.disabled = !vecchia.acceso(); nota.replaceChildren(); nota.hidden = true;
    if (copia) scheda(copia.codice).then(s => {
      if (!s.ip.includes(macchina.indirizzo())) return;
      nota.hidden = false;
      nota.replaceChildren(avviso('ambra', `${macchina.valore()} still points to ${macchina.indirizzo()}, which is the original VPS. To start the new one, change HostName in `, h('code', {}, stato.config), ' and come back here.', h('.tasti', {}, apriFile('config', 'Open the file'))));
    }, () => {});
  }
  aggiorna();
  return [testa('Start the services', 'After a restore, sites and containers stay off. Start them when the new VPS has rebooted and is to take the place of the old one.'),
    modulo(() => avvia({ azione: 'accendi', macchina: macchina.valore() }), macchina.campo, nota, vecchia.riga, h('.tasti', {}, via))];
}

function paginaVerifica() {
  const copia = buona();
  if (!copia) return senzaCopia('Verify');
  const nota = h('div', { hidden: true }), macchina = sceltaMacchina(() => aggiorna());
  function aggiorna() {
    nota.hidden = true;
    scheda(copia.codice).then(s => {
      if (!s.ip.includes(macchina.indirizzo())) return;
      nota.hidden = false; nota.replaceChildren(avviso('', `${macchina.valore()} is the original VPS: you will see what changed after the copy.`));
    }, () => {});
  }
  aggiorna();
  return [testa('Verify a VPS', `Compares it with the copy from ${quando(copia.quando)}. It only reads, it changes nothing.`),
    modulo(() => avvia({ azione: 'verifica', macchina: macchina.valore(), copia: copia.codice }), macchina.campo, nota, h('.tasti', {}, invio('Verify')))];
}
const senzaCopia = titolo => [testa(titolo, 'This needs a full copy of the VPS first.'), h('.tasti', {}, collegamento('Save the VPS', 'salva', 'primo'))];

/* ---------- dove stanno le copie ---------- */
function paginaSposta() {
  const usati = stato.spazio.usati, nome = h('input', { type: 'text', id: 'nome-cartella', value: 'VPS copies', autocomplete: 'off', spellcheck: 'false', oninput: () => mostra() });
  const adatti = [...stato.dischi].sort((a, b) => b.liberi - a.liberi), dove = h('p.aiuto');
  const dischi = pillole('disco', 'Drive', adatti.map(d => [d.nome, `${d.nome} ${gb(d.liberi)} free`]), adatti[0]?.nome, () => mostra());
  const disco = () => sceltoIn(dischi, 'disco'), via = invio('Move the copies');
  function mostra() {
    const d = adatti.find(x => x.nome === disco()), stretto = d.liberi < usati + 2 ** 30;
    via.disabled = stretto || !nome.value.trim();
    dove.textContent = stretto ? `There is no room on ${d.nome}: ${gb(usati + 2 ** 30)} are needed.` : `The copies will be in ${d.nome}\\${nome.value.trim()}`;
  }
  mostra();
  return [testa('Move the copies', `They are now in ${stato.cartella} and take up ${gb(usati)}. It copies them to the new folder, reads them back in full and only then starts using it.`),
    modulo(() => avvia({ azione: 'sposta', disco: disco(), nome: nome.value }), campo('On which drive?', dischi), h('.campo', {}, h('label.nome', { for: 'nome-cartella' }, 'Folder name'), nome, dove),
      avviso('', 'The previous ones are not deleted: you decide when to remove them.'), h('.tasti', {}, via))];
}

/* ---------- copie programmate ---------- */
const GIORNI = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const cadenza = p => p.ogni === 'giorno' ? `Every day at ${p.ora}` : `Every ${GIORNI[p.giorno]} at ${p.ora}`;
function testoProgrammate() {
  const p = stato.programmate;
  if (!stato.programma) return 'The Windows program starts them. Here you find the command to schedule by hand.';
  if (!p?.attive) return 'Off. A copy starts only when you make one.';
  return `${cadenza(p)}, if the PC is on.${ultimaProgrammata(p)}`;
}
function ultimaProgrammata(p) {
  const u = p.ultima; if (!u) return '';
  const q = quando(u.quando * 1000);
  return { riuscita: ` The last one, ${q}, succeeded.`, fallita: ` The last one, ${q}, failed. ${u.motivo || ''}`, fermata: ` The last one, ${q}, was stopped.`, saltata: ` The last one was skipped. ${u.motivo || ''}` }[u.esito] || '';
}
function paginaProgrammate() {
  if (!stato.programma) return [testa('Scheduled copies', 'The Windows program starts them by itself. With the commands only, you schedule them.'), h('section.foglio.imbottito.modulo', {}, h('ol.passi', {},
    ...[['Give the permission', ['Once only, for each VPS: ', h('code', {}, 'movemybox authorize NAME')]], ['Schedule the command', ['With cron, or with Task Scheduler: ', h('code', {}, 'movemybox save NAME --scheduled')]]].map(([t, c], i) =>
      h('li', {}, h('span.segno', {}, String(i + 1)), h('h3', {}, t), h('.corpo', {}, h('p', {}, ...c))))))];
  const p = stato.programmate || {}, macchina = sceltaMacchina(() => mostra(), p.macchina);
  const ogni = pillole('ogni', 'How often', [['settimana', 'Every week'], ['giorno', 'Every day']], p.ogni || 'settimana', () => mostra());
  const giorno = pillole('giorno', 'Day', GIORNI.map((g, i) => [i, g]), p.giorno ?? 6);
  const ora = h('input', { type: 'text', id: 'ora', inputmode: 'numeric', value: p.ora || '13:00', maxlength: 5, autocomplete: 'off', 'aria-describedby': 'ora-aiuto', oninput: () => mostra() });
  const recupera = pillole('recupera', 'If the PC is off', [['no', 'Skip it'], ['si', 'Do it as soon as it is on']], p.recupera ? 'si' : 'no');
  const campoGiorno = campo('Which day?', giorno), permesso = h('div'), via = invio(p.attive ? 'Save' : 'Turn on');
  const oraScritta = () => { const t = ora.value.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?$/); return t && +t[1] < 24 && +(t[2] || 0) < 60 ? `${t[1].padStart(2, '0')}:${t[2] || '00'}` : null; };
  function mostra() {
    campoGiorno.hidden = sceltoIn(ogni, 'ogni') !== 'settimana'; via.disabled = !oraScritta() || !macchina.valore();
    const gia = p.autorizzata && macchina.valore() === p.macchina;
    permesso.replaceChildren(avviso('', gia ? 'The VPS has already given the permission: the password is no longer needed.' : 'The first time, the VPS asks for your password. It allows a single command, the one that makes the copy: the password is not saved.'));
  }
  mostra();
  return [testa('Scheduled copies', 'At the chosen time, if this PC is on, the copy starts by itself in a minimised window. It does not turn the PC on or wake it up.'),
    modulo(() => programma({ attive: true, macchina: macchina.valore(), ogni: sceltoIn(ogni, 'ogni'), giorno: +sceltoIn(giorno, 'giorno'), ora: oraScritta(), recupera: sceltoIn(recupera, 'recupera') === 'si' }),
      macchina.campo, campo('How often?', ogni), campoGiorno,
      h('.campo', {}, h('label.nome', { for: 'ora' }, 'At what time?'), ora, h('p.aiuto', { id: 'ora-aiuto' }, 'The sites stop for a few minutes, as in every copy. Choose a quiet time, away from the backups the VPS already makes by itself.')),
      campo('If the PC is off at that time?', recupera), permesso,
      h('.tasti', {}, via, p.attive ? tasto('Turn off', () => programma({ attive: false })) : null, p.autorizzata ? tasto('Remove the permission', togliPermesso) : null))];
}
async function programma(dati) {
  try {
    const r = await chiama('programmate', dati); stato = await chiama('stato');
    if (r.lavoro) { prendi(r.lavoro); disegna(); } else if (location.hash) location.hash = ''; else disegna();
  } catch (e) { mostraErrore(e); }
}
async function togliPermesso() {
  if (await chiedi({ titolo: 'Remove the permission?', testo: 'Scheduled copies are turned off and the VPS asks for the password again. The copies already made stay.', si: 'Remove' })) avvia({ azione: 'revoca', macchina: stato.programmate.macchina });
}

/* ---------- trasloco guidato ---------- */
const PASSI_TRASLOCO = { prepara: 'Prepare the new VPS', copia: 'Final copy', ripristina: 'Restore on the new one', accendi: 'Start the new one', verifica: 'Verify', dns: 'Move the domains', fine: 'Last things', sicuro: 'Keep the copy safe', disdici: 'Cancel the VPS' };
const MODI = { nuova: { titolo: 'Move to a new VPS', passi: ['prepara', 'copia', 'ripristina', 'accendi', 'verifica', 'dns', 'fine'] }, pausa: { titolo: 'VPS on pause', passi: ['copia', 'sicuro', 'disdici'] }, riprendi: { titolo: 'Resuming from the copy', passi: ['prepara', 'ripristina', 'accendi', 'verifica', 'dns', 'fine'] } };
async function trasloca(dati) {
  try { await chiama('trasloco', dati); stato = await chiama('stato'); disegna(); } catch (e) { mostraErrore(e); }
}
function paginaTrasloco() {
  const t = stato.trasloco, copia = buona();
  if (!copia) return senzaCopia('Guided move');
  if (!t) {
    const porta = (modo, titolo, testo) => h('button.porta', { type: 'button', onclick: () => trasloca({ modo }) }, h('div', {}, h('h3', {}, titolo), h('p', {}, testo)), icona('avanti'));
    return [testa('Guided move', 'One step at a time, with checks in between. You can close it and pick it up whenever you want: MoveMyBox remembers where you were.'), h('.foglio.righe', {},
      porta('nuova', 'Move to a new VPS now', 'You have already bought the new one. The old one stops, the new one takes its place.'),
      porta('pausa', 'Pause the VPS', 'Make the last copy and stop paying for it. The sites stay off until you resume it.'),
      porta('riprendi', 'Resume a paused VPS', 'Put the last copy on a new VPS, even months later.'))];
  }
  const { titolo, passi } = MODI[t.modo], ora = passi.indexOf(t.passo);
  const esci = tasto(t.passo === passi.at(-1) ? 'I’m done' : 'Give up', async () => {
    if (t.passo === passi.at(-1)) { await trasloca({ finito: true }); location.hash = ''; return; }
    if (await chiedi({ titolo: 'Abandon the guided move?', testo: t.spenta ? 'MoveMyBox forgets where you were. The original VPS stays off: to start it again use “Go back to the old one”.' : 'MoveMyBox forgets where you were. The VPSs and the copies stay as they are.', si: 'Abandon', pericolo: true })) trasloca({ finito: true });
  }, t.passo === passi.at(-1) ? 'primo' : '');
  return [testa(titolo, t.nuova ? `${t.vecchia && t.modo === 'nuova' ? `From ${t.vecchia} to` : 'To'} ${t.nuova}.` : 'One step at a time. You can close it and pick it up whenever you want.'),
    h('section.foglio.imbottito', {}, h('ol.passi', {}, ...passi.map((passo, i) => h('li.' + (i < ora ? 'fatto' : i === ora ? 'ora' : 'attesa'), i === ora ? { 'aria-current': 'step' } : {},
      h('span.segno', {}, i < ora ? icona('fatto') : i === ora ? '' : String(i + 1)), h('h3', {}, PASSI_TRASLOCO[passo]), i === ora ? h('.corpo.modulo', {}, ...FAI[passo](t, copia)) : null)))),
    h('.tasti', {}, ora > 0 ? tasto('Previous step', () => trasloca({ passo: passi[ora - 1] })) : null, t.spenta && t.vecchia ? tasto('Go back to the old one', () => tornaIndietro(t)) : null, esci)];
}
async function tornaIndietro(t) {
  if (await chiedi({ titolo: `Start ${t.vecchia} again?`, testo: 'It starts as it was at the time of the final copy. What the apps have written on the new one since then is not there. Turn the new one off first, if it is on: two at once would do everything twice.', si: 'Start the old one again', pericolo: true })) avvia({ azione: 'accendi', macchina: t.vecchia, indirizzo: t.da, trasloco: 'indietro' });
}
const vaiAvanti = (testo, passo, classe = '') => tasto(testo, () => trasloca({ passo }), classe);
const dopoDi = t => MODI[t.modo].passi[MODI[t.modo].passi.indexOf(t.passo) + 1];
const FAI = { // cosa si vede e cosa si può fare a ogni passo
  prepara(t, copia) {
    const ricetta = h('p', {}, 'From the Contabo panel, install the same version of Ubuntu as the copy.');
    scheda(copia.codice).then(s => ricetta.replaceChildren('From the Contabo panel, install ', h('b', {}, s.sistema), `, on a disk of at least ${Math.ceil((+s.root_usati + 2147483648) / 1e9)} GB, and wait for it to boot once.`), () => {});
    const ip = h('input', { type: 'text', id: 'indirizzo', value: t.nuova || '', placeholder: 'for example 203.0.113.7', autocomplete: 'off', spellcheck: 'false' });
    return [h('ul.elenco', {}, ...[ricetta, h('p', {}, 'Then boot it into the Rescue System, choosing a password.'), h('p', {}, 'In your domains’ panel, lower the TTL to 300 seconds: when you move them, the change will show within minutes.')].map(x => h('li', {}, icona('avanti'), x))),
      h('form.campo', { onsubmit: async e => { e.preventDefault(); try { await chiama('trasloco', { nuova: ip.value.trim() }); avvia({ azione: 'ripristina', macchina: ip.value.trim(), copia: copia.codice, controllo: true, trasloco: 'prepara' }); } catch (x) { mostraErrore(x); } } },
        h('label.nome', { for: 'indirizzo' }, 'Address of the new VPS'), ip, h('p.aiuto', {}, 'The check looks at whether the machine is suitable, without changing anything. The old one stays on.'), h('.tasti', {}, invio('Check the machine')))];
  },
  copia(t) {
    const macchina = sceltaMacchina(() => {}, t.vecchia);
    return [h('p', {}, t.modo === 'pausa' ? 'Copies everything, stops the sites and leaves them off. If the copy fails, or if this PC goes off halfway, the VPS starts them again by itself.' : 'Copies everything, stops the sites of the original VPS and leaves them off, so that nobody writes there any more. If the copy fails, or if this PC goes off halfway, it starts them again by itself.'),
      avviso('ambra', t.modo === 'pausa' ? 'From here on the sites are unreachable until you resume the VPS.' : 'From here on the sites are unreachable until the new one is started: allow a couple of hours.'),
      h('form.campo', { onsubmit: async e => { e.preventDefault(); try { await chiama('trasloco', { vecchia: macchina.valore() }); avvia({ azione: 'salva', macchina: macchina.valore(), lascia_spenta: true, trasloco: 'copia' }); } catch (x) { mostraErrore(x); } } }, macchina.campo, h('.tasti', {}, invio('Make the final copy')))];
  },
  ripristina: (t, copia) => [h('p', {}, `Rewrites ${t.nuova} with the copy from ${quando(copia.quando)}. Before erasing the disk it shows it to you and asks for confirmation.`), h('.tasti', {}, tasto('Restore', () => avvia({ azione: 'ripristina', macchina: t.nuova, copia: copia.codice, trasloco: 'ripristina' }), 'primo'))],
  accendi(t) {
    const pronta = spunta('I rebooted it normally', 'From the Contabo panel, leaving the Rescue System. Wait a couple of minutes.', () => { via.disabled = !pronta.acceso(); }), nome = t.vecchia ? null : sceltaMacchina(() => {});
    const via = tasto('Start the services', async () => { try { if (nome) await chiama('trasloco', { vecchia: nome.valore() }); avvia({ azione: 'accendi', macchina: t.vecchia || nome.valore(), indirizzo: t.nuova, trasloco: 'accendi' }); } catch (x) { mostraErrore(x); } }, 'primo', { disabled: true });
    return [h('p', {}, 'The restored VPS has the same keys and passwords as the original: MoveMyBox checks that it really is that one.'), nome && h('p.aiuto', {}, 'Choose the VPS as it was before the pause.'), nome?.campo, pronta.riga, h('.tasti', {}, via)].filter(Boolean);
  },
  verifica: (t, copia) => [h('p', {}, `Compares ${t.nuova} with the copy: packages, containers, databases and sites. It only reads.`), h('.tasti', {}, tasto('Verify', () => avvia({ azione: 'verifica', macchina: t.vecchia, indirizzo: t.nuova, copia: copia.codice, trasloco: 'verifica' }), 'primo'))],
  dns(t, copia) {
    const elenco = h('ul.elenco'), riassunto = h('p'), via = vaiAvanti('Continue', 'fine');
    const guarda = async () => {
      riassunto.textContent = 'Checking where the domains point.';
      try {
        const v = await chiama(`dns?copia=${copia.codice}&nuova=${encodeURIComponent(t.nuova)}`), fatti = v.filter(x => x.dove === 'nuova').length;
        riassunto.textContent = !v.length ? 'No domains were found in the copy.' : fatti === v.length ? 'All the domains already point to the new VPS.' : `${fatti} of ${v.length} already point to the new VPS. This PC may remember the old address for a while.`;
        via.classList.toggle('primo', fatti === v.length);
        elenco.replaceChildren(...v.map(x => h('li' + (x.dove === 'nuova' ? '' : '.nota'), {}, icona(x.dove === 'nuova' ? 'fatto' : 'nota'), h('div', {}, x.sito, h('small', {}, { nuova: 'points to the new one', vecchia: 'still points to the old one', altrove: `points to ${x.ip.join(', ')}`, nessuno: 'points nowhere' }[x.dove])))));
      } catch (e) { riassunto.textContent = e.message; }
    };
    guarda();
    return [h('p', {}, 'In the panel where you keep your domains, change the address to ', h('b', {}, t.nuova), '. MoveMyBox does not touch the domains: here it only checks where they point.'), riassunto, elenco, h('.tasti', {}, via, tasto('Check again', guarda))];
  },
  fine: t => [h('ul.elenco', {}, ...[h('p', {}, 'In ', h('code', {}, stato.config), ' change HostName to ', h('b', {}, t.nuova), ', so that from now on the copies are made from the new one.'),
    h('p', {}, t.modo === 'nuova' ? 'Keep the old one off for a few more days, then cancel it: as long as it exists, you can go back.' : 'Try the sites at your own pace: the copy you started from stays on the PC.'), h('p', {}, 'Make a copy of the new VPS as soon as you can.')].map(x => h('li', {}, icona('avanti'), x))), h('.tasti', {}, apriFile('config', 'Open the file'))],
  sicuro: t => [h('p', {}, 'Once cancelled, this copy is all that is left of the VPS. Before going on:'), h('ul.elenco', {}, ...[h('p', {}, 'Put the key in your password manager. It is in the file ', h('code', {}, stato.chiave.percorso), '.'), h('p', {}, 'Copy ', h('code', {}, stato.cartella), ' to another drive too, for example an external one.')].map(x => h('li', {}, icona('avanti'), x))),
    h('.tasti', {}, vaiAvanti('Done, continue', dopoDi(t), 'primo'), apriFile('chiave', 'Open the key'), apriFile('copie', 'Open the copies'))],
  disdici: t => [h('p', {}, `You can now cancel ${t.vecchia || 'the VPS'} from the Contabo panel. When you want it again, buy a VPS and choose “Resume a paused VPS” here.`)],
};

const lette = {};
const scheda = codice => lette[codice] ??= chiama('scheda?copia=' + codice).catch(e => { delete lette[codice]; throw e; });

/* ---------- il lavoro in corso ---------- */
// Ciò che scrive salva.sh. Le VPS autorizzate con una versione fino alla 0.2.0 hanno ancora lo script
// italiano, e le copie programmate usano quello: finché non si ridà il permesso servono tutte e due.
const DICE = {
  caldo: /^(Copying with the services running|Copia a servizi accesi)/, inventario: /^(Inventory before|Inventario prima)/,
  fermo: /^(Stopping the services|Fermo i servizi)$/, riaccesi: /^(Services running again|Servizi riaccesi)$/, spentiPer: /^(Services were off for|Servizi spenti per) \d+/,
  container: /^(Containers running again|Container di nuovo su): /, finale: /^(Final copy done|Copia finale riuscita)/, fallita: /^(The final copy FAILED|La copia finale NON è riuscita)/,
  interrotta: /: (stopping the final copy|interrompo la copia finale)/, tieneSpenti: /MoveMyBox (is keeping the services|tiene spenti i servizi)/, attenzione: /^(WARNING: |ATTENZIONE, )/,
};
const LAVORI = {
  salva: { titolo: 'Saving', da: m => ['vps', m], a: () => ['pc', 'This PC'], passi: [
    ['Connecting to the VPS', null, 2], ['Copy with the sites up', DICE.caldo, 60], ['Inventory of the VPS', DICE.inventario, 3],
    ['Final copy with the sites stopped', DICE.fermo, 12], ['Sites up again', DICE.riaccesi, 5], ['Reading the copy back on the PC', /^Reading the copy back/, 18]] },
  ripristina: { titolo: 'Restoring', da: () => ['pc', 'This PC'], a: m => ['vps', m], passi: [
    ['Connecting to the new VPS', null, 2], ['Checking the machine', /^Checking the new machine/, 2], ['Preparing the disk', /^Preparing disk/, 3],
    ['Copying the files', /^Putting the files back/, 65], ['Reading every file back', /^verifying files/, 20], ['Adapting to the new machine', /^Adapting the system/, 4], ['Making the disk bootable', /^Making the disk bootable/, 4]] },
  accendi: { titolo: 'Starting', vps: true, passi: [['Connecting and starting the services', null, 30], ['Waiting for the containers', /^Waiting for the containers/, 70]] },
  verifica: { titolo: 'Verifying', vps: true, passi: [['Connecting and taking the inventory', null, 80], ['Comparing with the copy', /^Comparing with copy/, 20]] },
  sposta: { titolo: 'Moving the copies', passi: [['Copying to the new folder', null, 70], ['Reading all the copies back', /^Reading the copies back/, 30]] },
  autorizza: { titolo: 'Permission for scheduled copies', vps: true, passi: [['Connecting and giving the permission', null, 100]] },
  revoca: { titolo: 'Removing the permission', vps: true, passi: [['Connecting to the VPS', null, 100]] },
  controlla: { titolo: 'Checking', passi: [['Reading and checking', null, 100]] },
  prepara: { titolo: 'Setting up', passi: [['Tools and key', null, 100]] },
};
// Le varianti dello stesso lavoro: il controllo si ferma prima, il trasloco lascia i siti spenti.
function tracciaDi(l) {
  const passi = LAVORI[l.azione].passi;
  if (l.solo_caldo || l.controllo) return passi.slice(0, 2);
  if (l.lascia_spenta) return [...passi.slice(0, 4), passi[5], ['Original VPS left off', /^Original VPS left off/, 2]];
  return passi;
}
const trova = modello => lavoro.righe.find(r => modello.test(r.testo));
const ultima = modello => lavoro.righe.findLast(r => modello.test(r.testo));

function leggiPassi() {
  const passi = tracciaDi(lavoro).map(([nome, modello, peso], i) => ({ nome, peso, da: i ? trova(modello)?.ora : lavoro.inizio }));
  const attuale = passi.findLastIndex(p => p.da), finito = lavoro.fine && riuscito();
  passi.forEach((p, i) => {
    const poi = passi.slice(i + 1).find(q => q.da);
    p.fine = poi ? poi.da : i === attuale ? lavoro.fine : null;
    p.classe = i < attuale || finito ? 'fatto' : i > attuale ? 'attesa' : lavoro.fine ? 'rotto' : 'ora';
    p.saltato = p.classe === 'fatto' && !p.da;
  });
  // Copia finale fallita ma siti riaccesi: la croce va sulla copia, non sui siti.
  if (trova(DICE.fallita) && passi[4]?.classe === 'rotto' && !lavoro.lascia_spenta) { passi[3].classe = 'rotto'; passi[4].classe = 'fatto'; }
  return { passi, attuale };
}
const riuscito = () => lavoro.codice === 0 || (lavoro.azione === 'verifica' && !!trova(/^To look at: \d/));
const adesso = () => Date.now() / 1000 + scarto;
let scarto = 0;

function paginaLavoro() {
  const def = LAVORI[lavoro.azione], parti = {};
  if (def.da) parti.viaggio = viaggio(def.da(lavoro.macchina), def.a(lavoro.macchina), true);
  parti.titolo = h('h1'); parti.sotto = h('p.guida'); parti.siti = h('div'); parti.domanda = h('div'); parti.esito = h('div.gruppo');
  parti.passi = h('ol.passi'); parti.registro = h('pre.registro', { tabindex: 0, 'aria-label': 'Technical details' }); parti.fondo = h('.tasti');
  parti.scritte = 0; parti.chiesta = null; parti.finita = false; vista = parti;
  parti.riquadro = h('section.foglio.imbottito', {}, parti.passi);
  return [h('section.apertura', {}, parti.viaggio, h('.titolone', {}, parti.titolo, parti.sotto)), parti.siti, parti.domanda, parti.esito, parti.riquadro,
    h('details', {}, h('summary', {}, icona('avanti'), 'Technical details'), parti.registro), parti.fondo];
}

function aggiornaLavoro() {
  const p = vista, def = LAVORI[lavoro.azione], { passi, attuale } = leggiPassi(), av = lavoro.avanzamento, chi = def.da ? '' : lavoro.macchina;
  // Il titolo e la scatola
  p.titolo.textContent = lavoro.fine ? titoloFinale() : lavoro.controllo ? 'Checking the new VPS' : lavoro.programmata ? 'Scheduled copy in progress' : lavoro.lascia_spenta ? 'Final copy in progress' : def.titolo;
  p.sotto.textContent = lavoro.fine ? `${chi ? chi + ', took' : 'Took'} ${durata(lavoro.fine - lavoro.inizio)}.` : lavoro.fermato ? 'Stopping and putting everything back in order.'
    : `${chi ? chi + ', running' : 'Running'} for ${durata(adesso() - lavoro.inizio)}. ${stato.programma ? 'You can minimise the window: the PC stays awake until it finishes.' : 'You can close this page, but not the terminal window.'}`;
  const quota = Math.min(1, (av?.percento || 0) / 100), totale = passi.reduce((s, x) => s + x.peso, 0);
  const dove = lavoro.fine && riuscito() ? 1 : (passi.slice(0, attuale).reduce((s, x) => s + x.peso, 0) + passi[attuale].peso * quota) / totale;
  p.viaggio?.style.setProperty('--dove', dove); p.viaggio?.classList.toggle('in-corso', !lavoro.fine && !lavoro.domanda);
  document.title = lavoro.fine ? `${titoloFinale()} | MoveMyBox` : lavoro.domanda ? 'An answer is needed | MoveMyBox' : `${Math.round(dove * 100)}% ${def.titolo}`;

  // I siti sono su o giù?
  const giu = lavoro.azione === 'salva' && ultima(DICE.fermo), su = ultima(DICE.riaccesi);
  cambia(p.siti, lavoro.azione !== 'salva' || lavoro.fine ? '' : giu && !su ? 'giu' : 'su', chi => chi === 'giu' ? avviso('ambra', h('span', { 'data-orologio': giu.ora })) : avviso('', su ? 'The sites are up again.' : 'The sites are up and reachable.'));
  const orologio = p.siti.querySelector('[data-orologio]');
  if (orologio) orologio.textContent = `The sites have been down for ${durata(adesso() - orologio.dataset.orologio)}. ${lavoro.lascia_spenta ? 'If the copy is good they stay off, if anything goes wrong they start again by themselves.' : 'They start again by themselves as soon as the copy is done.'}`;

  // I passi
  const righe = passi.map((x, i) => {
    let testo = '';
    if (x.classe === 'ora' && av) testo = [av.percento != null && `${Math.floor(av.percento)}%`, av.totale && `${gb(av.fatti)} of ${gb(av.totale)}`, resto(av)].filter(Boolean).join(', ');
    return h('li.' + x.classe, x.classe === 'ora' ? { 'aria-current': 'step' } : {}, h('span.segno', {}, x.classe === 'fatto' ? icona('fatto') : x.classe === 'rotto' ? icona('no') : x.classe === 'attesa' ? String(i + 1) : ''),
      h('h3', {}, x.nome), h('span.durata', {}, x.da && !x.saltato ? durata((x.fine || adesso()) - x.da) : ''), testo && h('.corpo', {}, testo));
  });
  if (p.passi.children.length !== righe.length) p.passi.replaceChildren(...righe);
  else righe.forEach((r, i) => { if (p.passi.children[i].outerHTML !== r.outerHTML) p.passi.children[i].replaceWith(r); });

  // La domanda: si ridisegna solo se cambia, per non perdere ciò che si sta scrivendo
  const d = lavoro.domanda;
  if (p.chiesta !== (d?.n ?? null)) {
    p.chiesta = d?.n ?? null; p.domanda.replaceChildren(...(d ? [domanda(d)] : [])); p.domanda.hidden = !d;
    if (d) { $('#annunci').textContent = 'An answer is needed'; p.domanda.querySelector('input, .primo')?.focus(); p.domanda.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }

  // Il registro
  const inFondo = p.registro.scrollHeight - p.registro.scrollTop - p.registro.clientHeight < 40;
  for (; p.scritte < lavoro.righe.length; p.scritte++) { const r = lavoro.righe[p.scritte]; p.registro.append(h(r.titolo ? 'b' : 'span', {}, r.testo + '\n')); }
  if (inFondo) p.registro.scrollTop = p.registro.scrollHeight;

  // La fine
  cambia(p.fondo, lavoro.fine ? 'fine' : lavoro.fermato || lavoro.domanda ? 'zitto' : 'corre', c => c === 'corre' ? tasto('Stop', ferma) : c === 'fine' && !lavoro.trasloco && !PROSEGUI[lavoro.azione]?.() ? tasto('Back to home', chiudi, 'primo') : '');
  if (lavoro.fine && !p.finita) { p.finita = true; p.esito.replaceChildren(...esito()); $('#annunci').textContent = titoloFinale(); if (['verifica', 'accendi'].includes(lavoro.azione) && riuscito()) p.riquadro.hidden = true; }
  p.esito.hidden = !p.esito.children.length;
  if ($('#novita').hidden === !!lavoro.fine && nuova.stato === 'pronta') mostraNovita();
}
function cambia(dove, chiave, disegna) { if (dove.dataset.chiave !== chiave) { dove.dataset.chiave = chiave; dove.replaceChildren(...(chiave ? [disegna(chiave)] : [])); dove.hidden = !dove.childNodes.length; } }
function resto(av) {
  if (!av.percento || av.percento < 3 || av.percento >= 100 || av.secondi < 8) return '';
  const s = av.secondi * (100 - av.percento) / av.percento;
  return s < 60 ? 'less than a minute left' : s < 5400 ? `about ${Math.round(s / 60)} minutes left` : `about ${Math.round(s / 3600)} hours left`;
}

function domanda(d) {
  const rispondi = testo => chiama('rispondi', { n: d.n, testo }).catch(mostraErrore);
  const annulla = tasto('Cancel', () => chiama('ferma', {}).catch(mostraErrore));
  const carta = (titolo, testo, corpo, si, { invia, pericolo } = {}) => h('form.foglio.imbottito.domanda.entra' + (pericolo ? '.pericolosa' : ''), { onsubmit: e => { e.preventDefault(); invia(); } }, h('h2', {}, titolo), testo && h('p.guida', {}, testo), ...[corpo].flat(), h('.tasti', {}, si, annulla));
  const campo = (nome, segreta) => h('input', { type: segreta ? 'password' : 'text', 'aria-label': nome, autocomplete: 'off', spellcheck: 'false' });

  if (d.tipo === 'si' && lavoro.lascia_spenta) return carta('The sites will stop and stay off', 'This happens after the first part of the copy. If the copy fails they start again by themselves, otherwise they stay off until you start the new VPS, or this one again.', [], invio('Yes, make the final copy', 'pericolo'), { pericolo: true, invia: () => rispondi('yes') });
  if (d.tipo === 'si') return carta('The sites will stop for a few minutes', 'This happens only at the end, to copy the latest changes: never more than 20 minutes, then they start again by themselves. Choose a quiet moment.', [], invio('Yes, save everything'), { invia: () => rispondi('yes') });
  if (d.tipo === 'impronta') {
    const impronta = ultima(/SHA256:/)?.testo.match(/SHA256:\S+/)?.[0].replace(/\.$/, '');
    return carta('This is the first time this PC connects here', `If ${lavoro.macchina} is the right address, go on: from now on this machine will be recognised.`, impronta ? h('dl.dati', {}, h('dt', {}, 'Fingerprint'), h('dd', {}, h('code', {}, impronta))) : [], invio('That’s it, continue'), { invia: () => rispondi('yes') });
  }
  if (d.tipo === 'indirizzo') {
    const atteso = lavoro.macchina.replace(/^.*@/, ''), scritto = campo('Address of the new machine'), via = invio('Erase and restore', 'pericolo');
    via.disabled = true; scritto.addEventListener('input', () => { via.disabled = scritto.value.trim() !== atteso; });
    const disco = trova(/^Disk to rewrite: /)?.testo.match(/^Disk to rewrite: (.+), now contains '(.*)'/), copia = trova(/^Copy to restore: /)?.testo.replace(/^Copy to restore: /, '');
    return carta('This disk will be erased', `Everything on it will be lost. To confirm, type the address ${atteso} below.`,
      [h('dl.dati', {}, ...(disco ? [h('dt', {}, 'Disk'), h('dd', {}, disco[1]), h('dt', {}, 'Now contains'), h('dd', {}, disco[2])] : []), h('dt', {}, 'Copy'), h('dd', {}, copia || '')), scritto], via, { pericolo: true, invia: () => { if (!via.disabled) rispondi(atteso); } });
  }
  const testi = {
    sudo: ['The sudo password is needed', `It is your user’s password on ${lavoro.macchina}. It goes straight to the VPS and is not saved here.`],
    password: lavoro.azione === 'ripristina' ? ['The Rescue System password is needed', 'It is the one you chose in the Contabo panel when you started rescue mode. It is not saved here.'] : ['The VPS password is needed', `It is the one you use to connect to ${lavoro.macchina}. It is not saved here.`],
    frase: ['The passphrase of your SSH key is needed', 'It is the one that protects the key on this PC. It is not saved here.'],
    altro: ['The machine is asking something', d.testo],
  }[d.tipo];
  const c = campo(testi[0], d.segreta);
  return carta(testi[0], testi[1], [d.di_nuovo && d.segreta ? avviso('rosso', 'The password is wrong. Try again.') : [], c].flat(), invio('Continue'), { invia: () => { if (c.value || !d.segreta) { rispondi(c.value); c.value = ''; } } });
}

function conseguenze() {
  const siti = lavoro.azione === 'salva' && ultima(DICE.fermo) && !ultima(DICE.riaccesi);
  return { sposta: 'The copies stay where they are now. Next time it picks up from here.', salva: siti ? 'The sites are started again right away. The final copy will not be valid.' : 'What is already downloaded stays, and next time it will be faster.', ripristina: 'If the disk has already been erased, the new VPS will not boot until you redo the restore.' }[lavoro.azione] || 'You can start again whenever you want.';
}
async function ferma() {
  if (await chiedi({ titolo: 'Stop everything?', testo: conseguenze(), si: 'Stop', no: 'Continue', pericolo: true })) chiama('ferma', {}).catch(mostraErrore);
}

/* ---------- com’è andata ---------- */
function titoloFinale() {
  const cose = +(ultima(/^To look at: \d/)?.testo.match(/\d+/)?.[0] || 0);
  if (!riuscito()) return lavoro.fermato || trova(/ERROR: cancelled/) ? 'Stopped' : { salva: 'The copy failed', ripristina: 'The restore failed', accendi: 'The services did not start', verifica: 'The verification failed', sposta: 'The copies stayed where they were', autorizza: 'The permission was not given', revoca: 'The permission is still there', controlla: 'The check found a problem', prepara: 'The setup failed' }[lavoro.azione];
  return { sposta: 'Copies moved', autorizza: 'Scheduled copies are on', revoca: 'Permission removed', salva: lavoro.solo_caldo ? 'First part copied' : lavoro.lascia_spenta ? 'Final copy ready' : 'Copy ready', ripristina: lavoro.controllo ? 'The machine is suitable' : 'VPS restored', accendi: 'Services started', verifica: cose ? (cose === 1 ? 'One thing to look at' : `${cose} things to look at`) : 'Everything matches', controlla: 'The copies are intact', prepara: 'All set' }[lavoro.azione];
}
// Le azioni che finiscono con un passo successivo hanno già il loro pulsante.
const continua = () => h('.tasti', {}, tasto('Continue the move', () => chiudi('trasloco'), 'primo'));
const PROSEGUI = { ripristina: () => riuscito(), accendi: () => riuscito() };

function esito() {
  const m = lavoro.macchina, attenzioni = lavoro.righe.filter(r => DICE.attenzione.test(r.testo)).map(r => avviso('ambra', r.testo.replace(DICE.attenzione, '').replace(/^./, c => c.toUpperCase())));
  if (!riuscito()) return [avviso(lavoro.fermato ? 'ambra' : 'rosso', perche()), ...sitiDopo(), ...attenzioni, lavoro.trasloco && h('.tasti', {}, tasto('Back to the move', () => chiudi('trasloco'), 'primo'))].filter(Boolean);
  if (lavoro.controllo) return [avviso('', 'The disk is big enough and the system is the right one. Nothing was changed: the original VPS is still on.'), continua()];
  if (lavoro.trasloco === 'indietro') return [avviso('', `${m} is on again, as it was at the time of the final copy. If you had already moved the domains, point them back to its address.`), ...attenzioni, continua()];
  if (lavoro.lascia_spenta) return [avviso('', 'The copy was read back in full and it is good. The sites of the original VPS stay off, even if it reboots.'), ...attenzioni, lavoro.trasloco ? continua() : null].filter(Boolean);
  if (lavoro.trasloco === 'ripristina') return [...attenzioni, avviso('', 'All the files are in place and were read back. Now it has to be rebooted from the panel.'), continua()];
  if (lavoro.azione === 'sposta') return [avviso('', 'The copies were read back in full in the new folder, and MoveMyBox uses that one from now on. The previous ones are still there: when you want to free up space, delete them yourself.')];
  if (lavoro.azione === 'autorizza') return [avviso('', `${stato.programmate ? cadenza(stato.programmate) + ', if the PC is on. ' : ''}The VPS accepts only the command that makes the copy without a password.`)];
  if (lavoro.azione === 'revoca') return [avviso('', 'Scheduled copies are off and nothing is left on the VPS.')];
  if (lavoro.azione === 'salva') {
    if (lavoro.solo_caldo) return [avviso('', 'The sites never stopped. For a copy you can restore, a full save is still needed: it will be shorter now.')];
    const fermi = trova(DICE.spentiPer)?.testo.match(/\d+/)[0], cont = trova(DICE.container)?.testo.match(/\d+/)?.[0];
    return [avviso('', `The sites were down for ${durata(fermi)}${cont ? ` and all ${cont} containers are running again` : ''}. The copy was read back in full and it is good.`), ...attenzioni];
  }
  if (lavoro.azione === 'prepara') return trova(/^Created the key/) ? [avviso('ambra', 'Save the key in your password manager now: without it, the copies never open again. It is in the file ', h('code', {}, stato.chiave.percorso), '.', h('.tasti', {}, apriFile('chiave', 'Open the key')))] : [avviso('', 'The copies and the key you had stayed where they were.')];
  if (lavoro.azione === 'ripristina') {
    const ip = m.replace(/^.*@/, ''), passo = (n, t, ...c) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, t), h('.corpo', {}, h('p', {}, ...c)));
    return [...attenzioni, h('section.foglio.imbottito.modulo', {}, h('h2', {}, 'What is left to do'), h('ol.passi', {},
      passo(1, 'Reboot it normally', 'From the Contabo panel, leaving the Rescue System. From here on you log in with the same keys and passwords as before.'),
      passo(2, 'Update the DNS', 'Point your domains to ', h('b', {}, ip), '.'),
      passo(3, 'Update SSH on this PC', 'In ', h('code', {}, stato.config), ' change HostName to ', h('b', {}, ip), '. ', apriFile('config', 'Open the file'))),
    h('.tasti', {}, tasto('Start the services', () => chiudi('accendi'), 'primo'), tasto('Later', () => chiudi())))];
  }
  if (lavoro.azione === 'accendi') {
    const da = lavoro.righe.findIndex(r => /^Waiting for the containers/.test(r.testo));
    const voci = lavoro.righe.slice(da + 1).map(r => r.testo.match(/^([\w.-]+): (Up|Exited|Created|Restarting|Paused|Dead)\b(.*)$/)).filter(Boolean).map(([, nome, s, r]) =>
      s === 'Up' ? (/unhealthy/.test(r) ? ['nota', 'attenzione', nome, 'on but not healthy'] : /starting/.test(r) ? ['nota', 'nota', nome, 'still starting'] : ['', 'fatto', nome, 'on']) : ['spento', 'spento', nome, 'off']);
    if (lavoro.trasloco) return [...attenzioni, elencoContainer(voci), continua()].filter(Boolean);
    return [...attenzioni, elencoContainer(voci),
      h('.tasti', {}, tasto('Verify now', () => chiudi('verifica'), 'primo'), tasto('Back to home', () => chiudi()))].filter(Boolean);
  }
  if (lavoro.azione === 'verifica') {
    const voci = [];
    for (const { testo } of lavoro.righe) {
      const t = testo.match(/^ {2}([✓✗•]) (.*)$/);
      if (t) voci.push({ segno: t[1], testo: t[2], dettagli: [] });
      else if (/^ {6}/.test(testo) && voci.length) voci.at(-1).dettagli.push(testo.trim());
    }
    return [h('section.foglio.imbottito', {}, h('ul.elenco', {}, ...voci.map(v => h('li' + ({ '✗': '.no', '•': '.nota' }[v.segno] || ''), {}, icona({ '✓': 'fatto', '✗': 'no', '•': 'nota' }[v.segno]), h('div', {}, v.testo, v.dettagli.length ? h('pre', {}, v.dettagli.join('\n')) : null))))), lavoro.trasloco ? continua() : null].filter(Boolean);
  }
  return [];
}
const elencoContainer = voci => voci.length && h('section.foglio.imbottito', {}, h('ul.elenco.fitto', {}, ...voci.sort((a, b) => ordine(a) - ordine(b)).map(([c, i, n, t]) => h('li' + (c && '.' + c), {}, icona(i), h('div', {}, n, h('small', {}, t))))));
const ordine = ([c]) => ({ nota: 0, '': 1, spento: 2 })[c];
function sitiDopo() { // dopo un salvataggio fallito conta solo questo: i siti sono su?
  if (lavoro.azione !== 'salva') return [];
  if (!trova(DICE.fermo)) return [avviso('', 'The sites never stopped.')];
  if (ultima(DICE.riaccesi) || trova(/the services of .* have started again/)) return [avviso('', 'The sites are up again.')];
  if (trova(DICE.finale)) return [avviso('ambra', 'The original VPS is starting the sites again by itself: it takes a few minutes at most. Check that they open.')];
  return [avviso('ambra', 'The sites were down and no restart was seen. The VPS starts them again by itself, usually within half a minute and at the latest after 22 minutes: check that they open.')];
}
function perche() {
  if (lavoro.fermato) return 'You stopped the job.';
  const note = [[DICE.tieneSpenti, 'MoveMyBox is keeping the services of this VPS off: start it, then make the copy again.'], [/has not authorized/, 'This VPS has not given the permission yet. Open “Scheduled copies” and turn them on again.'], [/Permission denied/, 'The machine refused access: the password or the SSH key is not the right one.'], [/REMOTE HOST IDENTIFICATION HAS CHANGED/, 'The machine at this address is not the one this PC knew. If that is expected, for example after a reinstall, remove the old fingerprint with ssh-keygen -R and the address.'],
    [/timed out|No route to host/, 'The machine does not respond. Check that it is on and that the address is right.'], [/Connection refused/, 'The machine is on but does not accept connections yet. Wait a minute and try again.'], [/Could not resolve hostname/, 'This machine cannot be found: check how you typed the name.'], [/incorrect password attempts|Maximum \d+ incorrect/, 'The sudo password was wrong.']];
  const nota = note.find(([m]) => trova(m)); if (nota) return nota[1];
  if (lavoro.azione === 'salva' && trova(/ERROR: the save failed/)) {
    const motivo = ultima(DICE.interrotta)?.testo.split(':')[0];
    return `${motivo ? motivo + '. ' : ''}The save was interrupted. The good copies already made are still valid.`;
  }
  const errore = ultima(/^ERROR: /)?.testo.replace(/^ERROR: (.)/, (_, c) => c.toUpperCase()) || lavoro.righe.at(-1)?.testo;
  return errore || 'The command stopped without an explanation. See the technical details.';
}

/* ---------- giro principale ---------- */
async function avvia(dati) {
  try { prendi(await chiama('avvia', dati)); disegna(); } catch (e) { mostraErrore(e); }
}
async function chiudi(dove = '') {
  try { await chiama('chiudi', {}); lavoro = null; stato = await chiama('stato'); } catch (e) { return mostraErrore(e); }
  if (location.hash.slice(1) === dove) disegna(); else location.hash = dove;
}
function prendi(dati) {
  if (!dati) { lavoro = null; return; }
  if (lavoro?.id === dati.id) dati.righe = lavoro.righe.slice(0, dati.da).concat(dati.righe);
  scarto = dati.adesso - Date.now() / 1000; lavoro = dati;
}
function disegna(sulPosto) {
  const pagine = { '': casa, salva: paginaSalva, ripristina: paginaRipristina, accendi: paginaAccendi, verifica: paginaVerifica, sposta: paginaSposta, programmate: paginaProgrammate, trasloco: paginaTrasloco };
  vista = null; document.title = 'MoveMyBox';
  PAGINA.replaceChildren(...(lavoro ? paginaLavoro() : (pagine[location.hash.slice(1)] || casa)()));
  mostraNovita();
  if (sulPosto === true) return;
  PAGINA.classList.remove('entra'); void PAGINA.offsetWidth; PAGINA.classList.add('entra');
  if (lavoro) aggiornaLavoro();
  scrollTo(0, 0); PAGINA.focus({ preventScroll: true });
}
function mostraErrore(e) {
  if (e instanceof Rifiutata || e instanceof TypeError) return scollegata(e);
  chiedi({ titolo: 'That did not work', testo: e.message, si: 'OK', no: 'Close' });
}
function scollegata(e) {
  vista = null; lavoro = null;
  if (stato?.programma) return PAGINA.replaceChildren(h('.titolone', {}, h('h1', {}, 'MoveMyBox has closed'), h('p.guida', {}, 'Close this window and open the program again.')));
  PAGINA.replaceChildren(h('.titolone', {}, h('h1', {}, e instanceof Rifiutata ? 'Open MoveMyBox from the terminal' : 'MoveMyBox is closed'),
    h('p.guida', {}, 'This page works only while the program is open. In the terminal, run:'), h('p', {}, h('code', {}, stato?.comando === null ? './movemybox ui' : 'movemybox ui'))));
}
async function segui() { // resta in ascolto: funziona anche dopo aver ricaricato la pagina
  let persa = 0;
  for (;;) {
    if (!lavoro || lavoro.fine) { await new Promise(r => setTimeout(r, 300)); continue; }
    try {
      const prima = lavoro.id, nuovo = await chiama(`lavoro?id=${lavoro.id}&versione=${lavoro.versione}&da=${lavoro.righe.length}`);
      persa = 0; if (!lavoro) continue;
      prendi(nuovo); if (!lavoro || lavoro.id !== prima || !vista) disegna(); else aggiornaLavoro();
    } catch (e) { if (++persa > 3 || e instanceof Rifiutata) scollegata(e); await new Promise(r => setTimeout(r, 700)); }
  }
}

/* aspetto: segue il sistema finché non si sceglie */
const sistema = matchMedia('(prefers-color-scheme: dark)');
function vesti() { const t = localStorage.getItem('tema') || 'auto'; document.documentElement.dataset.tema = t === 'auto' ? (sistema.matches ? 'scuro' : 'chiaro') : t; }
$('.tema').append(...[['auto', 'Auto'], ['chiaro', 'Light'], ['scuro', 'Dark']].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: 'tema', value: v, checked: (localStorage.getItem('tema') || 'auto') === v, onchange: () => { localStorage.setItem('tema', v); vesti(); } }), h('span', {}, t))));
sistema.addEventListener('change', vesti); vesti();

// La finestra del programma avvisa così, quando la si chiude con un lavoro in corso.
addEventListener('chiusura', async () => {
  if (!lavoro || lavoro.fine) return chiama('spegni', {}).catch(() => {});
  if (await chiedi({ titolo: 'Stop everything and close?', testo: conseguenze(), si: 'Stop and close', no: 'Continue', pericolo: true })) chiama('spegni', {}).catch(mostraErrore);
});
// All'ora di una copia programmata il programma lo dice alla pagina, che la segue come le altre.
addEventListener('programmata', async () => {
  try { stato = await chiama('stato'); prendi(stato.lavoro); disegna(); } catch (e) { mostraErrore(e); }
});
// Tornando qui dopo aver cambiato ~/.ssh/config, l'elenco delle macchine è quello nuovo.
addEventListener('focus', async () => {
  if (!stato || lavoro) return;
  const nuovo = await chiama('stato').catch(() => null);
  const conta = s => JSON.stringify([s.macchine, s.collegata, s.sparita, s.programmate, s.copie.length]);
  if (!nuovo || lavoro || conta(nuovo) === conta(stato)) return;
  stato = nuovo; disegna(true);
});
addEventListener('hashchange', () => { if (!lavoro) disegna(); });
setInterval(() => { if (lavoro && !lavoro.fine && vista) aggiornaLavoro(); }, 1000);
(async () => {
  try { stato = await chiama('stato'); } catch (e) { return scollegata(e instanceof Rifiutata ? e : Object.assign(new Rifiutata(e.message))); }
  prendi(stato.lavoro); disegna(); segui();
  if (stato.programma) aggiorna(false);
})();
