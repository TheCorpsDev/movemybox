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
  disco: 'M6.5 5h11L21 13v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5zM3 13h18M16.5 16h.01M13 16h.01',
  attenzione: 'M12 4L2.8 19.5h18.4zM12 10v4.5M12 17h.01', nota: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01',
};
function icona(nome) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': ['vps', 'pc', 'disco'].includes(nome) ? 1.4 : 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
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
const tasto = (testo, fai, classe = '', altro = {}) => h('button.tasto' + (classe && '.' + classe), { type: 'button', onclick: () => fai(), ...altro }, testo); // senza l'evento: «chiudi» lo prenderebbe per la pagina dove andare
const collegamento = (testo, dove, classe = '') => h('a.tasto' + (classe && '.' + classe), { href: '#' + dove }, testo);
const avviso = (tono, ...testo) => h('.avviso' + (tono && '.' + tono), {}, icona(tono === 'ambra' || tono === 'rosso' ? 'attenzione' : 'nota'), h('div', {}, ...testo));
const indietro = () => h('a.indietro', { href: '#' }, icona18('indietro'), T`Home`);
function icona18(n) { const i = icona(n); i.setAttribute('width', 18); i.setAttribute('height', 18); return i; }

const numero = n => new Intl.NumberFormat(LUOGO).format(n);
const gb = b => b >= 1e12 ? new Intl.NumberFormat(LUOGO, { maximumFractionDigits: 1 }).format(b / 1e12) + ' TB' : b >= 1e9 ? new Intl.NumberFormat(LUOGO, { maximumFractionDigits: b < 1e10 ? 1 : 0 }).format(b / 1e9) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB';
function durata(s) {
  s = Math.max(0, Math.round(s));
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '');
  return Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
}
function quando(iso) {
  const d = new Date(iso), oggi = new Date(), ora = d.toLocaleTimeString(LUOGO, { hour: '2-digit', minute: '2-digit' });
  const giorni = Math.round((new Date(oggi.toDateString()) - new Date(d.toDateString())) / 864e5);
  if (giorni === 0) return T`today at ${ora}`;
  if (giorni === 1) return T`yesterday at ${ora}`;
  return d.toLocaleDateString(LUOGO, { day: 'numeric', month: 'long', year: d.getFullYear() === oggi.getFullYear() ? undefined : 'numeric' }) + T` at ${ora}`;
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
  if (r.status === 403) throw new Rifiutata(traduci(dati.errore));
  if (!r.ok) throw new Error(traduci(dati.errore));
  return dati;
}

function chiedi({ titolo, testo, si, no = T`Cancel`, pericolo }) { // finestra di conferma
  const d = $('#conferma');
  return new Promise(esito => {
    const chiudi = v => { d.close(); esito(v); };
    d.replaceChildren(h('h2', { id: 'conferma-titolo' }, titolo), h('p', {}, testo),
      h('.tasti', {}, tasto(no, () => chiudi(false), '', { autofocus: true }), tasto(si, () => chiudi(true), pericolo ? 'pericolo' : 'primo')));
    d.oncancel = () => esito(false); d.showModal();
  });
}

const apriFile = (cosa, testo = T`Open`) => stato.windows ? tasto(testo, () => chiama('mostra', { cosa }).catch(mostraErrore)) : null;

/* ---------- schermate ---------- */
let stato = null, lavoro = null, vista = null;
const buona = () => stato.copie.find(c => c.buona);

function viaggio(da, a, corre) {
  const capo = (cosa, nome) => h('.capo', {}, icona(cosa), h('span', {}, nome));
  return h('.viaggio' + (corre ? '.in-corso' : ''), {}, capo(...da), h('.strada', {}, h('.scatola', {}, h('img', { src: '/icona.svg', alt: '' }))), capo(...a));
}
function fermo(da, a, dove = 0) { // il viaggio prima di cominciare: la scatola aspetta, o è già arrivata
  const v = viaggio(da, a); v.style.setProperty('--dove', dove); return v;
}
const rinomina = (v, capo, nome, senza = T`Your VPS`) => { v.querySelectorAll('.capo span')[capo].textContent = nome || senza; };
const grande = testo => testo.replace(/^./, c => c.toUpperCase());

// La disposizione di tutte le pagine: apertura, due colonne, fascia. Lo stile dice come si stringono.
const apertura = (testi, v) => h('section.apertura', {}, h('.titolone', {}, ...testi), v);
const testa = (titolo, testo, v, ...altro) => apertura([indietro(), h('h1', {}, titolo), h('p.guida', {}, testo), ...altro], v);
const gruppo = (titolo, ...dentro) => h('section.gruppo', {}, h('h2', {}, titolo), ...dentro);
const colonne = (...due) => h('.colonne', {}, ...due);
const fascia = (...celle) => h('.fascia', {}, ...celle);
const dato = (titolo, ...testo) => h('div', {}, h('div', {}, h('h3', {}, titolo), h('p', {}, ...testo)));
const passo = (n, titolo, ...corpo) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, titolo), h('.corpo', {}, ...corpo));
function tappe(...voci) { // cosa succederà, in ordine: [titolo, testo, segnale, tono del segnale]
  return h('ol.passi.tappe', {}, ...voci.map(([titolo, testo, segnale, tono], i) => h('li', {}, h('span.segno', {}, String(i + 1)), h('h3', {}, titolo), segnale ? h('span.segnale' + (tono ? '.' + tono : ''), {}, segnale) : null, h('.corpo', {}, testo))));
}
const succede = (lista, titolo = T`What happens`) => gruppo(titolo, h('.foglio.imbottito', {}, lista));
const liberi = () => stato.spazio.disco ? T`. ${gb(stato.spazio.liberi)} free on ${stato.spazio.disco}.` : T`. ${gb(stato.spazio.liberi)} free.`;
const quale = copia => T`${grande(quando(copia.quando))}, ${gb(copia.byte)}.`;

function casa() {
  const copia = buona(), v = fermo(['vps', copia ? copia.nome : T`Your VPS`], ['pc', T`This PC`], copia ? 1 : 0);
  const riga = (titolo, testo, ...azione) => h('div', {}, h('div', {}, h('h3', {}, titolo), h('p', {}, ...testo)), ...azione);
  const porta = (dove, titolo, testo) => h('a', { href: '#' + dove }, h('div', {}, h('h3', {}, titolo), h('p', {}, testo)), icona('avanti'));

  if (!stato.chiave.esiste || !stato.strumenti) return [
    apertura([h('h1', {}, T`Put your VPS in a box`),
      h('p.guida', {}, T`MoveMyBox copies the whole VPS to this PC, encrypted, and puts it back identical on another machine whenever you want. ` + (stato.chiave.esiste ? T`First it downloads two tools: the copies and the key you already have stay where they are.` : T`First it downloads two tools and creates the key of the copies.`)),
      h('.tasti', {}, tasto(T`Set up MoveMyBox`, () => avvia({ azione: 'prepara' }), 'primo'))], v),
    gruppo(T`How it works`, comeFunziona())];

  if (!stato.collegata || stato.sparita) return [
    apertura([h('h1', {}, stato.collegata ? T`The copies cannot be found` : T`Drive ${stato.cartella.slice(0, 2)} is not connected`),
      h('p.guida', {}, T`The copies are in `, h('code', {}, stato.cartella), stato.collegata ? T`, but that folder no longer exists or is empty. If you moved or renamed it, put it back where it was.` : T`. Connect it and try again: the copies are not lost.`),
      h('.tasti', {}, tasto(T`Try again`, async () => { try { stato = await chiama('stato'); disegna(); } catch (e) { mostraErrore(e); } }, 'primo'))], v), suQuestoPC()];

  const t = stato.trasloco, come = comeFunziona();
  come.id = 'come'; come.hidden = !(spiega ?? !copia);
  const mostraCome = tasto(T`How it works`, () => { spiega = come.hidden; come.hidden = !spiega; mostraCome.setAttribute('aria-expanded', spiega); }, 'testo', { 'aria-expanded': String(!come.hidden), 'aria-controls': 'come' });
  return [
    apertura([h('h1', {}, copia ? T`Last copy: ${quando(copia.quando)}` : T`No copy of your VPS yet`),
      h('p.guida', {}, copia ? T`It holds the whole VPS ${copia.nome}: ${numero(copia.file)} files, ${gb(copia.byte)}. It was read back in full and it is good. What the apps wrote afterwards is not in it.`
        : T`The first copy downloads everything and can take half an hour. Later ones only download what changed.`),
      h('.tasti', {}, collegamento(copia ? T`Save again` : T`Save the VPS`, 'salva', 'primo'), mostraCome)], v),
    come,

    colonne(
      gruppo(T`The copies`, h('.foglio.righe', {},
        porta('programmate', T`Scheduled copies`, testoProgrammate()),
        riga(T`Where they are`, [stato.spazio.usati === null ? T`Counting how much space they take up in ` : T`They take up ${gb(stato.spazio.usati)} in `, h('code', {}, stato.cartella), liberi()],
          h('.tasti', {}, stato.dischi.length && !stato.fissa && (copia || stato.copie.length) ? collegamento(T`Move`, 'sposta') : null, copia ? apriFile('copie', T`Open`) : null)),
        riga(T`How many to keep`, [stato.tieni ? T`After each successful save, the latest ${stato.tieni} stay and the older ones are deleted.` : T`None are deleted. Each copy only adds what changed.`],
          pillole('tieni', T`How many copies to keep`, [[0, T`All`], ...(stato.tieni && ![3, 5, 10].includes(stato.tieni) ? [[stato.tieni, String(stato.tieni)]] : []), [3, '3'], [5, '5'], [10, '10']], stato.tieni, cambiaTieni)),
        copia ? riga(T`Check^title`, [T`Reads every copy for errors. It does not touch the VPS.`], h('.tasti', {}, tasto(T`Check`, controllaCopie))) : null)),

      gruppo(T`Put it back on another machine`, h('.foglio.righe', {},
        porta('trasloco', T`Guided move`, t ? T`In progress, at the step “${PASSI_TRASLOCO[t.passo]}”. Pick it up from there.` : T`It walks you through from start to finish: moving to a new VPS, pausing the one you have, or resuming it.`),
        porta('ripristina', T`Restore`, T`Rewrites a new VPS with the copy, step by step.`),
        porta('accendi', T`Start`, T`Starts sites and containers, which stay off after a restore.`),
        porta('verifica', T`Verify`, T`Compares a VPS with the copy: packages, containers, databases, sites.`)))),

    suQuestoPC(),
  ];
}
function suQuestoPC() {
  const cella = (titolo, testo, azione) => { const c = dato(titolo, ...testo); c.append(h('.tasti', {}, azione)); return c; }, apri = apriFile('chiave');
  return gruppo(T`On this PC`, fascia(
    cella(T`Key`, apri ? [T`Without this key the copies never open again. Keep it in your password manager too.`] : [T`Without this key the copies never open again. Keep it in your password manager too: it is in the file `, h('code', {}, stato.chiave.percorso), '.'], apri),
    stato.comando === null ? null : cella(T`Terminal command`, stato.comando ? [T`In Ubuntu you can type `, h('code', {}, 'movemybox'), T` and do the same things without this window.`] : [T`Optional: adds to Ubuntu the command `, h('code', {}, 'movemybox'), '.'],
      tasto(stato.comando ? T`Remove` : T`Add`, cambiaComando)),
    stato.programma ? h('div', { id: 'versione' }, ...rigaVersione()) : dato(T`Version ${stato.versione}`, T`To update, download the new version and run again `, h('code', {}, './install.sh'), '.')));
}
async function cambiaTieni(n) {
  const via = stato.copie.filter(c => c.buona).length - n;
  if (n && via > 0 && !await chiedi({ titolo: T`Keep only the latest ${n}?`, testo: T`You have more than that now: at the next successful save ${via === 1 ? T`the oldest one will be deleted` : T`the ${via} oldest ones will be deleted`} for good.`, si: T`Keep ${n}`, pericolo: true })) return disegna(true);
  try { await chiama('tieni', { quante: n }); stato = await chiama('stato'); disegna(true); } catch (e) { mostraErrore(e); }
}

/* ---------- aggiornamenti: li cerca e li installa il programma, qui si vede e si decide ---------- */
let nuova = { stato: 'mai' };
function rigaVersione() {
  const testi = { mai: T`It looks for new versions by itself. It installs them only when you say so.`, cerco: T`Looking for a new version.`, aggiornato: T`This is the latest version.`, pronta: T`Version ${nuova.versione} is out. The program closes, updates and opens again.`,
    scarico: nuova.percento ? T`Downloading ${nuova.versione}: ${nuova.percento}%.` : T`Downloading ${nuova.versione}.`, errore: traduci(nuova.testo), copia: T`This copy is not installed: only the one set up by the installer can update.` };
  const occupato = nuova.stato === 'cerco' || nuova.stato === 'scarico';
  return [h('div', {}, h('h3', {}, T`Version ${stato.versione}`), h('p', { 'aria-live': 'polite' }, testi[nuova.stato])),
    h('.tasti', {}, nuova.stato === 'copia' ? null : nuova.stato === 'pronta' ? tasto(T`Update`, () => aggiorna(true), 'primo') : tasto(T`Check now`, () => aggiorna(false), '', { disabled: occupato }))];
}
const aggiorna = installa => chiama('aggiorna', { installa }).catch(mostraErrore);
addEventListener('aggiornamento', e => {
  nuova = e.detail;
  $('#versione')?.replaceChildren(...rigaVersione());
  mostraNovita();
});
function mostraNovita() { // un cenno in alto, da qualunque pagina, ma non durante un lavoro
  const c = $('#novita'); c.hidden = nuova.stato !== 'pronta' || !!(lavoro && !lavoro.fine);
  c.replaceChildren(c.hidden ? '' : tasto(T`Update to ${nuova.versione}`, () => aggiorna(true)));
}

async function cambiaComando() {
  try { await chiama('comando', { attivo: !stato.comando }); stato = await chiama('stato'); disegna(true); } catch (e) { mostraErrore(e); }
}
let spiega = null; // finché non si sceglie, la spiegazione è aperta solo se non c'è ancora una copia
function comeFunziona() {
  return h('section.foglio.imbottito.modulo', { 'aria-label': T`How it works` }, h('ol.passi.tappe.quattro', {},
    passo(1, T`Save`, T`Copies the whole VPS while the sites are up. Then it stops them for a few minutes, copies the latest changes and starts them again. The copy stays on this PC, encrypted with your key.`),
    passo(2, T`Restore`, T`Whenever you want, even months later, it rewrites a new VPS with the copy: programs, sites, databases, users and passwords are as they were. Only the address changes.`),
    passo(3, T`Start`, T`After a restore the sites stay off, so that two VPSs never work at the same time. You start them when the new one is to take the place of the old one.`),
    passo(4, T`Verify`, T`Compares the new VPS with the copy, databases included. Cancel the old one only when everything matches.`)),
  h('p.aiuto', {}, T`A copy is a snapshot: what the apps write afterwards is not in it. Make it right before moving or cancelling. For now it works with Contabo VPSs running Ubuntu.`));
}
async function controllaCopie() {
  if (await chiedi({ titolo: T`Read all the copies back?`, testo: stato.spazio.usati === null ? T`It reads everything and looks for errors. It takes a few minutes and does not touch the VPS.` : T`It reads ${gb(stato.spazio.usati)} and looks for errors. It takes a few minutes and does not touch the VPS.`, si: T`Check` })) avvia({ azione: 'controlla' });
}

function sceltaMacchina(alCambio, iniziale) { // le macchine di ~/.ssh/config, oppure un indirizzo scritto a mano
  const altra = h('input', { type: 'text', placeholder: T`for example root@203.0.113.7`, 'aria-label': T`Address of the machine`, autocomplete: 'off', spellcheck: 'false', oninput: () => alCambio() });
  const nota = stato.macchine.some(m => m.nome === iniziale); if (iniziale && !nota) altra.value = iniziale;
  const radio = [...stato.macchine.map(m => [m.nome, m.nome]), ['', T`Another address`]].map(([valore, testo], i) =>
    h('label', {}, h('input', { type: 'radio', name: 'macchina', value: valore, checked: iniziale ? valore === (nota ? iniziale : '') : i === 0, onchange: () => { mostra(); if (!valore) altra.focus(); alCambio(); } }), h('span', {}, testo)));
  const campo = h('fieldset.campo', {}, h('legend', {}, T`Which machine?`), h('.scelta', { hidden: !stato.macchine.length }, ...radio), altra);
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
const modulo = (invia, ...figli) => h('form.foglio.imbottito.modulo', { onsubmit: e => { e.preventDefault(); invia(); } }, ...figli);
const invio = (testo, classe = 'primo') => h('button.tasto.' + classe, { type: 'submit' }, testo);

const chiedePassword = () => [T`Connecting to the VPS`, T`If needed it asks you for the password, which is not saved.`];
function paginaSalva() {
  const copia = buona(), v = fermo(['vps', ''], ['pc', T`This PC`]), lista = h('.foglio.imbottito');
  const macchina = sceltaMacchina(() => aggiorna()), caldo = spunta(T`Copy only with the sites up`, T`It stops nothing and helps you get ahead. On its own it is not enough for a restore.`, () => aggiorna());
  function aggiorna() {
    const su = T`Sites up`, giu = T`Sites down`; rinomina(v, 0, macchina.valore());
    lista.replaceChildren(tappe([...chiedePassword(), su], [T`Copy with the sites up`, T`It is the longest part. After the first copy, it only downloads what changed.`, su],
      ...(caldo.acceso() ? [[T`Done^title`, T`What was downloaded stays: the next full save will be shorter.`, su]]
        : [[T`Final copy with the sites stopped`, T`Takes the latest changes. After 20 minutes at most the sites start again anyway.`, giu, 'ambra'], [T`Reading the copy back on the PC`, T`Reads everything back and tells you if the copy is good.`, su]])));
  }
  aggiorna();
  return [testa(T`Save the VPS`, T`Copies everything while the sites are up, then stops them for a few minutes for the latest changes. They start again by themselves, even if this PC goes off.`, v),
    colonne(gruppo(T`What to save`, modulo(() => avvia({ azione: 'salva', macchina: macchina.valore(), solo_caldo: caldo.acceso() }), macchina.campo, caldo.riga, h('.tasti', {}, invio(T`Begin`)))),
      h('section.gruppo', {}, h('h2', {}, T`What happens`), lista)),
    fascia(copia ? dato(T`Last copy`, quale(copia)) : dato(T`First copy`, T`It downloads the whole VPS and can take half an hour. The next ones are shorter.`),
      dato(T`Where it goes`, T`In `, h('code', {}, stato.cartella), liberi()),
      dato(copia ? T`Earlier copies` : T`How many to keep`, stato.tieni ? T`After each successful save, the latest ${stato.tieni} stay and the older ones are deleted.` : copia ? T`They all stay, nothing is deleted.` : T`None are deleted. Each copy only adds what changed.`))];
}

function paginaRipristina() {
  const copia = buona();
  if (!copia) return senzaCopia(T`Restore`);
  const ricetta = h('p', {}, T`From the Contabo panel, install the same version of Ubuntu as the copy, then wait for the machine to boot once.`);
  scheda(copia.codice).then(s => ricetta.replaceChildren(T`From the Contabo panel, install `, h('b', {}, s.sistema), T`, on a disk of at least ${Math.ceil((+s.root_usati + 2147483648) / 1e9)} GB. Then wait for the machine to boot once.`), () => {});
  const v = fermo(['pc', T`This PC`], ['vps', T`New VPS`]);
  const indirizzo = h('input', { type: 'text', id: 'indirizzo', placeholder: T`for example 203.0.113.7`, autocomplete: 'off', spellcheck: 'false', oninput: () => rinomina(v, 1, indirizzo.value.trim(), T`New VPS`) });
  const rifai = spunta(T`This machine already holds a restore to redo`, T`Needed only if you have already restored this copy on that machine.`);
  const intatto = T`Nothing changes`;
  return [testa(T`Restore on a new VPS`, T`Rewrites the whole machine with the copy from ${quando(copia.quando)}. Before erasing anything it shows you the disk and asks for confirmation.`, v),
    colonne(
      gruppo(T`Before you begin`, modulo(() => avvia({ azione: 'ripristina', macchina: indirizzo.value, copia: copia.codice, rifai: rifai.acceso() }), h('ol.passi', {},
        passo(1, T`Install Ubuntu`, ricetta),
        passo(2, T`Boot it in rescue mode`, h('p', {}, T`From the same panel, start the Rescue System and choose a password. You will be asked for it here in a moment.`)),
        passo(3, T`Type its address`, h('label.solo-voce', { for: 'indirizzo' }, T`Address of the new VPS`), indirizzo, rifai.riga)),
      h('.tasti', {}, invio(T`Check the machine`)))),
      succede(tappe([T`Checking the machine`, T`Looks at whether the disk is big enough and the system is the right one.`, intatto],
        [T`Your confirmation`, T`Shows you the disk and what is on it. It goes on only if you type the address of the machine.`, intatto],
        [T`Copying the files`, T`Erases the disk and puts back programs, sites, databases, users and passwords.`, T`Disk erased`, 'ambra'],
        [T`Reading every file back`, T`Checks that every file is the same as in the copy, then makes the disk bootable.`],
        [T`What is left to do`, T`You reboot it from the panel, point the domains to it and start the sites.`]))),
    fascia(dato(T`Copy to put back`, quale(copia)), dato(T`Sites and containers`, T`They stay off until you start them, even if the machine reboots.`), dato(T`Original VPS`, T`It is not touched and stays as it is.`))];
}

function paginaAccendi() {
  const copia = buona(), nota = h('div'), v = fermo(['pc', T`This PC`], ['vps', ''], 1);
  const vecchia = spunta(T`The old VPS is off, or its services are stopped`, T`With two VPSs running at once, notifications and scheduled jobs would go out twice.`, () => aggiorna());
  const macchina = sceltaMacchina(() => aggiorna()), via = invio(T`Start the services`);
  function aggiorna() {
    via.disabled = !vecchia.acceso(); nota.replaceChildren(); nota.hidden = true; rinomina(v, 1, macchina.valore());
    if (copia) scheda(copia.codice).then(s => {
      if (!s.ip.includes(macchina.indirizzo())) return;
      nota.hidden = false;
      nota.replaceChildren(avviso('ambra', T`${macchina.valore()} still points to ${macchina.indirizzo()}, which is the original VPS. To start the new one, change HostName in `, h('code', {}, stato.config), T` and come back here.`, h('.tasti', {}, apriFile('config', T`Open the file`))));
    }, () => {});
  }
  aggiorna();
  const su = T`Sites up`;
  return [testa(T`Start the services`, T`After a restore, sites and containers stay off. Start them when the new VPS has rebooted and is to take the place of the old one.`, v),
    colonne(gruppo(T`What to start`, modulo(() => avvia({ azione: 'accendi', macchina: macchina.valore() }), macchina.campo, nota, vecchia.riga, h('.tasti', {}, via))),
      succede(tappe([...chiedePassword(), T`Sites down`, 'ambra'], [T`Starting sites and containers`, T`Everything that was running at the time of the copy starts again.`, su],
        [T`Waiting for the containers`, T`Waits until they are ready, 5 minutes at most, and lists the ones that are on and the ones that are off.`, su], [T`Verify`, T`When it is done you can compare the VPS with the copy right away.`, su]))),
    fascia(dato(T`The domains`, T`Point them to the new VPS: until then visitors look for the old one.`), dato(T`The old VPS`, T`Keep the old one off for a few more days, then cancel it: as long as it exists, you can go back.`), dato(T`The next copy`, T`Make a copy of the new VPS as soon as you can.`))];
}

function paginaVerifica() {
  const copia = buona();
  if (!copia) return senzaCopia(T`Verify`);
  const v = fermo(['pc', T`This PC`], ['vps', ''], 1), nota = h('div', { hidden: true }), macchina = sceltaMacchina(() => aggiorna());
  function aggiorna() {
    nota.hidden = true; rinomina(v, 1, macchina.valore());
    scheda(copia.codice).then(s => {
      if (!s.ip.includes(macchina.indirizzo())) return;
      nota.hidden = false; nota.replaceChildren(avviso('', T`${macchina.valore()} is the original VPS: you will see what changed after the copy.`));
    }, () => {});
  }
  aggiorna();
  const voce = (titolo, testo) => h('li', {}, icona('fatto'), h('div', {}, h('h3', {}, titolo), h('p.aiuto', {}, testo)));
  return [testa(T`Verify a VPS`, T`Compares it with the copy from ${quando(copia.quando)}. It only reads, it changes nothing.`, v),
    colonne(gruppo(T`What to verify`, modulo(() => avvia({ azione: 'verifica', macchina: macchina.valore(), copia: copia.codice }), macchina.campo, nota, h('.tasti', {}, invio(T`Verify`)))),
      succede(h('ul.elenco', {}, voce(T`Programs and users`, T`Installed packages, users and enabled services.`), voce(T`Network`, T`Firewall and listening ports.`), voce(T`Containers`, T`Images, volumes, networks and the state of each container.`),
        voce(T`Databases`, T`Every table, and how many rows it has.`), voce(T`Sites`, T`How each one responds, asked from inside the VPS.`)), T`What it compares`)),
    fascia(dato(T`Copy to compare with`, quale(copia)), dato(T`Sites and containers`, T`They stay as they are: the verification stops nothing.`), dato(T`Rows that change`, T`Where the apps write by themselves it is normal: it points them out without counting them as errors.`))];
}
const senzaCopia = titolo => [testa(titolo, T`This needs a full copy of the VPS first.`, fermo(['vps', T`Your VPS`], ['pc', T`This PC`]), h('.tasti', {}, collegamento(T`Save the VPS`, 'salva', 'primo')))];

/* ---------- dove stanno le copie ---------- */
function paginaSposta() {
  if (stato.spazio.usati === null) return [testa(T`Move the copies`, T`Counting how much space they take up.`)];
  const usati = stato.spazio.usati, nome = h('input', { type: 'text', id: 'nome-cartella', value: 'VPS copies', autocomplete: 'off', spellcheck: 'false', oninput: () => mostra() });
  const adatti = [...stato.dischi].sort((a, b) => b.liberi - a.liberi), dove = h('p.aiuto');
  const dischi = pillole('disco', T`Drive`, adatti.map(d => [d.nome, T`${d.nome} ${gb(d.liberi)} free`]), adatti[0]?.nome, () => mostra());
  const disco = () => sceltoIn(dischi, 'disco'), via = invio(T`Move the copies`), v = fermo(['disco', stato.cartella.slice(0, 2)], ['disco', '']);
  function mostra() {
    rinomina(v, 1, disco());
    const d = adatti.find(x => x.nome === disco()), stretto = d.liberi < usati + 2 ** 30;
    via.disabled = stretto || !nome.value.trim();
    dove.textContent = stretto ? T`There is no room on ${d.nome}: ${gb(usati + 2 ** 30)} are needed.` : T`The copies will be in ${d.nome}\\${nome.value.trim()}`;
  }
  mostra();
  return [testa(T`Move the copies`, T`They are now in ${stato.cartella} and take up ${gb(usati)}. It copies them to the new folder, reads them back in full and only then starts using it.`, v),
    colonne(gruppo(T`Where to put them`, modulo(() => avvia({ azione: 'sposta', disco: disco(), nome: nome.value }), campo(T`On which drive?`, dischi), h('.campo', {}, h('label.nome', { for: 'nome-cartella' }, T`Folder name`), nome, dove), h('.tasti', {}, via))),
      succede(tappe([T`Copying to the new folder`, T`If you stop it halfway, the copies stay where they are now.`], [T`Reading all the copies back`, T`Reads everything in the new folder and looks for errors.`], [T`New folder in use`, T`Only if everything is good does MoveMyBox start using it, scheduled copies included.`]))),
    fascia(dato(T`Previous copies`, T`The previous ones are not deleted: you decide when to remove them.`), dato(T`The key`, T`It is not in this folder and does not move: it stays on this PC.`))];
}

/* ---------- copie programmate ---------- */
const GIORNI = [T`Monday`, T`Tuesday`, T`Wednesday`, T`Thursday`, T`Friday`, T`Saturday`, T`Sunday`];
const cadenza = p => p.ogni === 'giorno' ? T`Every day at ${p.ora}` : T`Every ${GIORNI[p.giorno]} at ${p.ora}`;
function testoProgrammate() {
  const p = stato.programmate;
  if (!stato.programma) return T`The Windows program starts them. Here you find the command to schedule by hand.`;
  if (!p?.attive) return T`Off. A copy starts only when you make one.`;
  return T`${cadenza(p)}, if the PC is on.${ultimaProgrammata(p)}`;
}
function ultimaProgrammata(p) {
  const u = p.ultima; if (!u) return '';
  const q = quando(u.quando * 1000);
  return { riuscita: T` The last one, ${q}, succeeded.`, fallita: T` The last one, ${q}, failed. ${frase(u.motivo)}`, fermata: T` The last one, ${q}, was stopped.`, saltata: T` The last one was skipped. ${frase(u.motivo)}` }[u.esito] || '';
}
function paginaProgrammate() {
  const v = fermo(['vps', ''], ['pc', T`This PC`]), su = T`Sites up`;
  const allOra = titolo => tappe([titolo, T`If this PC is on, the copy starts by itself.`, su], [T`Copy with the sites up`, T`After the first copy, it only downloads what changed.`, su],
    [T`Final copy with the sites stopped`, T`Takes the latest changes. After 20 minutes at most the sites start again anyway.`, T`Sites down`, 'ambra'],
    [T`Reading the copy back on the PC`, stato.programma ? T`Then a Windows notification tells you how it went.` : T`Reads everything back and tells you if the copy is good.`, su]);
  if (!stato.programma) { rinomina(v, 0, ''); return [testa(T`Scheduled copies`, T`The Windows program starts them by itself. With the commands only, you schedule them.`, v), colonne(gruppo(T`What to do`, h('.foglio.imbottito', {}, h('ol.passi', {},
    passo(1, T`Give the permission`, h('p', {}, T`Once only, for each VPS: `, h('code', {}, 'movemybox authorize NAME'))), passo(2, T`Schedule the command`, h('p', {}, T`With cron, or with Task Scheduler: `, h('code', {}, 'movemybox save NAME --scheduled')))))),
    succede(allOra(T`At the chosen time`)))]; }
  const p = stato.programmate || {}, macchina = sceltaMacchina(() => mostra(), p.macchina);
  const ogni = pillole('ogni', T`How often`, [['settimana', T`Every week`], ['giorno', T`Every day`]], p.ogni || 'settimana', () => mostra());
  const giorno = pillole('giorno', T`Day`, GIORNI.map((g, i) => [i, h('abbr', { title: g }, g.slice(0, 3))]), p.giorno ?? 6);
  const ora = h('input', { type: 'text', id: 'ora', inputmode: 'numeric', value: p.ora || '13:00', maxlength: 5, autocomplete: 'off', 'aria-describedby': 'ora-aiuto', oninput: () => mostra() });
  const recupera = pillole('recupera', T`If the PC is off`, [['no', T`Skip it`], ['si', T`Do it as soon as it is on`]], p.recupera ? 'si' : 'no');
  const campoGiorno = campo(T`Which day?`, giorno), permesso = dato(T`Permission`, ''), lista = h('.foglio.imbottito'), via = invio(p.attive ? T`Save` : T`Turn on`);
  const oraScritta = () => { const t = ora.value.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?$/); return t && +t[1] < 24 && +(t[2] || 0) < 60 ? `${t[1].padStart(2, '0')}:${t[2] || '00'}` : null; };
  function mostra() {
    campoGiorno.hidden = sceltoIn(ogni, 'ogni') !== 'settimana'; via.disabled = !oraScritta() || !macchina.valore();
    const gia = p.autorizzata && macchina.valore() === p.macchina, scelte = { ogni: sceltoIn(ogni, 'ogni'), giorno: +sceltoIn(giorno, 'giorno'), ora: oraScritta() };
    rinomina(v, 0, macchina.valore()); lista.replaceChildren(allOra(scelte.ora ? cadenza(scelte) : T`At the chosen time`));
    permesso.querySelector('p').replaceChildren(gia ? T`The VPS has already given the permission: the password is no longer needed.` : T`The first time, the VPS asks for your password. It allows a single command, the one that makes the copy: the password is not saved.`);
  }
  mostra();
  return [testa(T`Scheduled copies`, T`At the chosen time, if this PC is on, the copy starts by itself in a minimised window. It does not turn the PC on or wake it up.`, v),
    colonne(gruppo(T`When to make them`, modulo(() => programma({ attive: true, macchina: macchina.valore(), ogni: sceltoIn(ogni, 'ogni'), giorno: +sceltoIn(giorno, 'giorno'), ora: oraScritta(), recupera: sceltoIn(recupera, 'recupera') === 'si' }),
      macchina.campo, h('.affianco', {}, campo(T`How often?`, ogni), h('.campo', {}, h('label.nome', { for: 'ora' }, T`At what time?`), ora)), campoGiorno,
      h('p.aiuto', { id: 'ora-aiuto' }, T`The sites stop for a few minutes, as in every copy. Choose a quiet time, away from the backups the VPS already makes by itself.`),
      campo(T`If the PC is off at that time?`, recupera),
      h('.tasti', {}, via, p.attive ? tasto(T`Turn off`, () => programma({ attive: false })) : null, p.autorizzata ? tasto(T`Remove the permission`, togliPermesso) : null))),
    h('.lato', {}, h('section.gruppo', {}, h('h2', {}, T`What happens`), lista),
      gruppo(T`Where things stand`, fascia(dato(T`Now`, p.attive ? T`${cadenza(p)}, if the PC is on.${ultimaProgrammata(p)}` : T`Off. A copy starts only when you make one.`), permesso))))];
}
async function programma(dati) {
  try {
    const r = await chiama('programmate', dati); stato = await chiama('stato');
    if (r.lavoro) { prendi(r.lavoro); disegna(); } else if (location.hash) location.hash = ''; else disegna();
  } catch (e) { mostraErrore(e); }
}
async function togliPermesso() {
  if (await chiedi({ titolo: T`Remove the permission?`, testo: T`Scheduled copies are turned off and the VPS asks for the password again. The copies already made stay.`, si: T`Remove` })) avvia({ azione: 'revoca', macchina: stato.programmate.macchina });
}

/* ---------- trasloco guidato ---------- */
const PASSI_TRASLOCO = { prepara: T`Prepare the new VPS`, copia: T`Final copy`, ripristina: T`Restore on the new one`, accendi: T`Start the new one`, verifica: T`Verify`, dns: T`Move the domains`, fine: T`Last things`, sicuro: T`Keep the copy safe`, disdici: T`Cancel the VPS` };
const MODI = { nuova: { titolo: T`Move to a new VPS`, passi: ['prepara', 'copia', 'ripristina', 'accendi', 'verifica', 'dns', 'fine'] }, pausa: { titolo: T`VPS on pause`, passi: ['copia', 'sicuro', 'disdici'] }, riprendi: { titolo: T`Resuming from the copy`, passi: ['prepara', 'ripristina', 'accendi', 'verifica', 'dns', 'fine'] } };
async function trasloca(dati) {
  try { await chiama('trasloco', dati); stato = await chiama('stato'); disegna(); } catch (e) { mostraErrore(e); }
}
function paginaTrasloco() {
  const t = stato.trasloco, copia = buona();
  if (!copia) return senzaCopia(T`Guided move`);
  if (!t) {
    const porta = (modo, titolo, testo) => h('button.porta', { type: 'button', onclick: () => trasloca({ modo }) }, h('div', {}, h('h3', {}, titolo), h('p', {}, testo)), icona('avanti'));
    return [testa(T`Guided move`, T`One step at a time, with checks in between. You can close it and pick it up whenever you want: MoveMyBox remembers where you were.`, fermo(['vps', copia.nome], ['vps', T`New VPS`])),
      colonne(gruppo(T`What do you want to do?`, h('.foglio.righe', {},
        porta('nuova', T`Move to a new VPS now`, T`You have already bought the new one. The old one stops, the new one takes its place.`),
        porta('pausa', T`Pause the VPS`, T`Make the last copy and stop paying for it. The sites stay off until you resume it.`),
        porta('riprendi', T`Resume a paused VPS`, T`Put the last copy on a new VPS, even months later.`))),
      succede(tappe([T`The Contabo panel`, T`To install Ubuntu on the new VPS, start it in rescue mode and, at the end, cancel the old one.`], [T`Your domains’ panel`, T`To point the sites to the address of the new VPS.`],
        [T`A couple of hours`, T`The sites are unreachable from the final copy until the new VPS is started. Choose a quiet moment.`]), T`What you will need`)),
      fascia(dato(T`Last copy`, quale(copia)), dato(T`If you change your mind`, T`As long as the original VPS exists you can go back and start it again.`))];
  }
  const { titolo, passi } = MODI[t.modo], ora = passi.indexOf(t.passo);
  const esci = tasto(t.passo === passi.at(-1) ? T`I’m done` : T`Give up`, async () => {
    if (t.passo === passi.at(-1)) { await trasloca({ finito: true }); location.hash = ''; return; }
    if (await chiedi({ titolo: T`Abandon the guided move?`, testo: t.spenta ? T`MoveMyBox forgets where you were. The original VPS stays off: to start it again use “Go back to the old one”.` : T`MoveMyBox forgets where you were. The VPSs and the copies stay as they are.`, si: T`Abandon`, pericolo: true })) trasloca({ finito: true });
  }, t.passo === passi.at(-1) ? 'primo' : '');
  const vecchia = ['vps', t.vecchia || copia.nome], nuova = ['vps', t.nuova || T`New VPS`], pc = ['pc', T`This PC`];
  const v = fermo(...{ nuova: [vecchia, nuova], pausa: [vecchia, pc], riprendi: [pc, nuova] }[t.modo], ora / (passi.length - 1));
  const dati = Object.entries({ [T`Step`]: T`${ora + 1} of ${passi.length}`, [T`Original VPS`]: t.modo !== 'riprendi' && t.vecchia && (t.spenta ? T`${t.vecchia}, with the sites off` : t.vecchia), [T`New VPS`]: t.modo !== 'pausa' && (t.nuova || T`Not chosen yet`), [T`Last copy`]: quale(copia).replace(/\.$/, ''), [T`Copies folder`]: stato.cartella }).filter(([, x]) => x);
  return [testa(titolo, t.nuova ? t.vecchia && t.modo === 'nuova' ? T`From ${t.vecchia} to ${t.nuova}.` : T`To ${t.nuova}.` : T`One step at a time. You can close it and pick it up whenever you want.`, v),
    h('.colonne.sbilanciate', {}, h('.lato', {}, gruppo(T`The steps`, h('.foglio.imbottito', {}, h('ol.passi', {}, ...passi.map((passo, i) => h('li.' + (i < ora ? 'fatto' : i === ora ? 'ora' : 'attesa'), i === ora ? { 'aria-current': 'step' } : {},
      h('span.segno', {}, i < ora ? icona('fatto') : i === ora ? '' : String(i + 1)), h('h3', {}, PASSI_TRASLOCO[passo]), i === ora ? h('.corpo.modulo', {}, ...FAI[passo](t, copia)) : null))))),
    h('.tasti', {}, ora > 0 ? tasto(T`Previous step`, () => trasloca({ passo: passi[ora - 1] })) : null, t.spenta && t.vecchia ? tasto(T`Go back to the old one`, () => tornaIndietro(t)) : null, esci)),
    h('.lato', {}, gruppo(T`Where things stand`, h('.foglio.imbottito', {}, h('dl.dati', {}, ...dati.flatMap(([k, x]) => [h('dt', {}, k), h('dd', {}, x)])))),
      avviso('', t.spenta && t.vecchia ? T`As long as the original VPS exists you can go back and start it again.` : T`You can close the window and pick it up whenever you want: MoveMyBox remembers where you were.`)))];
}
async function tornaIndietro(t) {
  if (await chiedi({ titolo: T`Start ${t.vecchia} again?`, testo: T`It starts as it was at the time of the final copy. What the apps have written on the new one since then is not there. Turn the new one off first, if it is on: two at once would do everything twice.`, si: T`Start the old one again`, pericolo: true })) avvia({ azione: 'accendi', macchina: t.vecchia, indirizzo: t.da, trasloco: 'indietro' });
}
const vaiAvanti = (testo, passo, classe = '') => tasto(testo, () => trasloca({ passo }), classe);
const dopoDi = t => MODI[t.modo].passi[MODI[t.modo].passi.indexOf(t.passo) + 1];
const FAI = { // cosa si vede e cosa si può fare a ogni passo
  prepara(t, copia) {
    const ricetta = h('p', {}, T`From the Contabo panel, install the same version of Ubuntu as the copy.`);
    scheda(copia.codice).then(s => ricetta.replaceChildren(T`From the Contabo panel, install `, h('b', {}, s.sistema), T`, on a disk of at least ${Math.ceil((+s.root_usati + 2147483648) / 1e9)} GB, and wait for it to boot once.`), () => {});
    const ip = h('input', { type: 'text', id: 'indirizzo', value: t.nuova || '', placeholder: T`for example 203.0.113.7`, autocomplete: 'off', spellcheck: 'false' });
    return [h('ul.elenco', {}, ...[ricetta, h('p', {}, T`Then boot it into the Rescue System, choosing a password.`), h('p', {}, T`In your domains’ panel, lower the TTL to 300 seconds: when you move them, the change will show within minutes.`)].map(x => h('li', {}, icona('avanti'), x))),
      h('form.campo', { onsubmit: async e => { e.preventDefault(); try { await chiama('trasloco', { nuova: ip.value.trim() }); avvia({ azione: 'ripristina', macchina: ip.value.trim(), copia: copia.codice, controllo: true, trasloco: 'prepara' }); } catch (x) { mostraErrore(x); } } },
        h('label.nome', { for: 'indirizzo' }, T`Address of the new VPS`), ip, h('p.aiuto', {}, T`The check looks at whether the machine is suitable, without changing anything. The old one stays on.`), h('.tasti', {}, invio(T`Check the machine`)))];
  },
  copia(t) {
    const macchina = sceltaMacchina(() => {}, t.vecchia);
    return [h('p', {}, t.modo === 'pausa' ? T`Copies everything, stops the sites and leaves them off. If the copy fails, or if this PC goes off halfway, the VPS starts them again by itself.` : T`Copies everything, stops the sites of the original VPS and leaves them off, so that nobody writes there any more. If the copy fails, or if this PC goes off halfway, it starts them again by itself.`),
      avviso('ambra', t.modo === 'pausa' ? T`From here on the sites are unreachable until you resume the VPS.` : T`From here on the sites are unreachable until the new one is started: allow a couple of hours.`),
      h('form.campo', { onsubmit: async e => { e.preventDefault(); try { await chiama('trasloco', { vecchia: macchina.valore() }); avvia({ azione: 'salva', macchina: macchina.valore(), lascia_spenta: true, trasloco: 'copia' }); } catch (x) { mostraErrore(x); } } }, macchina.campo, h('.tasti', {}, invio(T`Make the final copy`)))];
  },
  ripristina: (t, copia) => [h('p', {}, T`Rewrites ${t.nuova} with the copy from ${quando(copia.quando)}. Before erasing the disk it shows it to you and asks for confirmation.`), h('.tasti', {}, tasto(T`Restore`, () => avvia({ azione: 'ripristina', macchina: t.nuova, copia: copia.codice, trasloco: 'ripristina' }), 'primo'))],
  accendi(t) {
    const pronta = spunta(T`I rebooted it normally`, T`From the Contabo panel, leaving the Rescue System. Wait a couple of minutes.`, () => { via.disabled = !pronta.acceso(); }), nome = t.vecchia ? null : sceltaMacchina(() => {});
    const via = tasto(T`Start the services`, async () => { try { if (nome) await chiama('trasloco', { vecchia: nome.valore() }); avvia({ azione: 'accendi', macchina: t.vecchia || nome.valore(), indirizzo: t.nuova, trasloco: 'accendi' }); } catch (x) { mostraErrore(x); } }, 'primo', { disabled: true });
    return [h('p', {}, T`The restored VPS has the same keys and passwords as the original: MoveMyBox checks that it really is that one.`), nome && h('p.aiuto', {}, T`Choose the VPS as it was before the pause.`), nome?.campo, pronta.riga, h('.tasti', {}, via)].filter(Boolean);
  },
  verifica: (t, copia) => [h('p', {}, T`Compares ${t.nuova} with the copy: packages, containers, databases and sites. It only reads.`), h('.tasti', {}, tasto(T`Verify`, () => avvia({ azione: 'verifica', macchina: t.vecchia, indirizzo: t.nuova, copia: copia.codice, trasloco: 'verifica' }), 'primo'))],
  dns(t, copia) {
    const elenco = h('ul.elenco'), riassunto = h('p'), via = vaiAvanti(T`Continue`, 'fine');
    const guarda = async () => {
      riassunto.textContent = T`Checking where the domains point.`;
      try {
        const v = await chiama(`dns?copia=${copia.codice}&nuova=${encodeURIComponent(t.nuova)}`), fatti = v.filter(x => x.dove === 'nuova').length;
        riassunto.textContent = !v.length ? T`No domains were found in the copy.` : fatti === v.length ? T`All the domains already point to the new VPS.` : T`${fatti} of ${v.length} already point to the new VPS. This PC may remember the old address for a while.`;
        via.classList.toggle('primo', fatti === v.length);
        elenco.replaceChildren(...v.map(x => h('li' + (x.dove === 'nuova' ? '' : '.nota'), {}, icona(x.dove === 'nuova' ? 'fatto' : 'nota'), h('div', {}, x.sito, h('small', {}, { nuova: T`points to the new one`, vecchia: T`still points to the old one`, altrove: T`points to ${x.ip.join(', ')}`, nessuno: T`points nowhere` }[x.dove])))));
      } catch (e) { riassunto.textContent = e.message; }
    };
    guarda();
    return [h('p', {}, T`In the panel where you keep your domains, change the address to `, h('b', {}, t.nuova), T`. MoveMyBox does not touch the domains: here it only checks where they point.`), riassunto, elenco, h('.tasti', {}, via, tasto(T`Check again`, guarda))];
  },
  fine: t => [h('ul.elenco', {}, ...[h('p', {}, 'In ', h('code', {}, stato.config), T` change HostName to `, h('b', {}, t.nuova), T`, so that from now on the copies are made from the new one.`),
    h('p', {}, t.modo === 'nuova' ? T`Keep the old one off for a few more days, then cancel it: as long as it exists, you can go back.` : T`Try the sites at your own pace: the copy you started from stays on the PC.`), h('p', {}, T`Make a copy of the new VPS as soon as you can.`)].map(x => h('li', {}, icona('avanti'), x))), h('.tasti', {}, apriFile('config', T`Open the file`))],
  sicuro: t => [h('p', {}, T`Once cancelled, this copy is all that is left of the VPS. Before going on:`), h('ul.elenco', {}, ...[h('p', {}, T`Put the key in your password manager. It is in the file `, h('code', {}, stato.chiave.percorso), '.'), h('p', {}, T`Copy `, h('code', {}, stato.cartella), T` to another drive too, for example an external one.`)].map(x => h('li', {}, icona('avanti'), x))),
    h('.tasti', {}, vaiAvanti(T`Done, continue`, dopoDi(t), 'primo'), apriFile('chiave', T`Open the key`), apriFile('copie', T`Open the copies`))],
  disdici: t => [h('p', {}, T`You can now cancel ${t.vecchia || T`the VPS`} from the Contabo panel. When you want it again, buy a VPS and choose “Resume a paused VPS” here.`)],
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
  salva: { titolo: T`Saving`, da: m => ['vps', m], a: () => ['pc', T`This PC`], passi: [
    [T`Connecting to the VPS`, null, 2], [T`Copy with the sites up`, DICE.caldo, 60], [T`Inventory of the VPS`, DICE.inventario, 3],
    [T`Final copy with the sites stopped`, DICE.fermo, 12], [T`Sites up again`, DICE.riaccesi, 5], [T`Reading the copy back on the PC`, /^Reading the copy back/, 18]] },
  ripristina: { titolo: T`Restoring`, da: () => ['pc', T`This PC`], a: m => ['vps', m], passi: [
    [T`Connecting to the new VPS`, null, 2], [T`Checking the machine`, /^Checking the new machine/, 2], [T`Preparing the disk`, /^Preparing disk/, 3],
    [T`Copying the files`, /^Putting the files back/, 65], [T`Reading every file back`, /^verifying files/, 20], [T`Adapting to the new machine`, /^Adapting the system/, 4], [T`Making the disk bootable`, /^Making the disk bootable/, 4]] },
  accendi: { titolo: T`Starting`, vps: true, passi: [[T`Connecting and starting the services`, null, 30], [T`Waiting for the containers`, /^Waiting for the containers/, 70]] },
  verifica: { titolo: T`Verifying`, vps: true, passi: [[T`Connecting and taking the inventory`, null, 80], [T`Comparing with the copy`, /^Comparing with copy/, 20]] },
  sposta: { titolo: T`Moving the copies`, passi: [[T`Copying to the new folder`, null, 70], [T`Reading all the copies back`, /^Reading the copies back/, 30]] },
  autorizza: { titolo: T`Permission for scheduled copies`, vps: true, passi: [[T`Connecting and giving the permission`, null, 100]] },
  revoca: { titolo: T`Removing the permission`, vps: true, passi: [[T`Connecting to the VPS`, null, 100]] },
  controlla: { titolo: T`Checking`, passi: [[T`Reading and checking`, null, 100]] },
  prepara: { titolo: T`Setting up`, passi: [[T`Tools and key`, null, 100]] },
};
// Le varianti dello stesso lavoro: il controllo si ferma prima, il trasloco lascia i siti spenti.
function tracciaDi(l) {
  const passi = LAVORI[l.azione].passi;
  if (l.solo_caldo || l.controllo) return passi.slice(0, 2);
  if (l.lascia_spenta) return [...passi.slice(0, 4), passi[5], [T`Original VPS left off`, /^Original VPS left off/, 2]];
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
  parti.titolo = h('h1'); parti.sotto = h('p.guida'); parti.fondo = h('.tasti', { hidden: true });
  parti.siti = h('.siti', { hidden: true }); parti.domanda = h('.chiede', { hidden: true }); parti.esito = h('.gruppo.esito', { hidden: true });
  parti.passi = h('ol.passi'); parti.registro = h('pre.registro', { tabindex: 0, 'aria-label': T`Technical details` });
  parti.scritte = 0; parti.chiesta = null; parti.finita = false; vista = parti;
  parti.riquadro = h('section.foglio.imbottito', {}, parti.passi);
  return [apertura([parti.titolo, parti.sotto, parti.fondo], parti.viaggio), h('.colonne.lavoro', {}, parti.riquadro, h('.lato', {}, parti.domanda, parti.esito, parti.siti,
    h('details', { open: innerWidth >= 960 }, h('summary', {}, icona('avanti'), T`Technical details`), h('p.guida', {}, T`These are the original messages of the programs at work, in English. You can ignore them: they only help to find the cause if something goes wrong.`), parti.registro)))];
}

function aggiornaLavoro() {
  const p = vista, def = LAVORI[lavoro.azione], { passi, attuale } = leggiPassi(), av = lavoro.avanzamento, chi = def.da ? '' : lavoro.macchina;
  // Il titolo e la scatola
  p.titolo.textContent = lavoro.fine ? titoloFinale() : lavoro.controllo ? T`Checking the new VPS` : lavoro.programmata ? T`Scheduled copy in progress` : lavoro.lascia_spenta ? T`Final copy in progress` : def.titolo;
  const tempo = durata((lavoro.fine || adesso()) - lavoro.inizio);
  p.sotto.textContent = lavoro.fine ? (chi ? T`${chi}, took ${tempo}.` : T`Took ${tempo}.`) : lavoro.fermato ? T`Stopping and putting everything back in order.`
    : `${chi ? T`${chi}, running for ${tempo}.` : T`Running for ${tempo}.`} ${stato.programma ? T`You can minimise the window: the PC stays awake until it finishes.` : T`You can close this page, but not the terminal window.`}`;
  const quota = Math.min(1, (av?.percento || 0) / 100), totale = passi.reduce((s, x) => s + x.peso, 0);
  const dove = lavoro.fine && riuscito() ? 1 : (passi.slice(0, attuale).reduce((s, x) => s + x.peso, 0) + passi[attuale].peso * quota) / totale;
  p.viaggio?.style.setProperty('--dove', dove); p.viaggio?.classList.toggle('in-corso', !lavoro.fine && !lavoro.domanda);
  document.title = lavoro.fine ? `${titoloFinale()} | MoveMyBox` : lavoro.domanda ? T`An answer is needed | MoveMyBox` : `${Math.round(dove * 100)}% ${def.titolo}`;

  // I siti sono su o giù?
  const giu = lavoro.azione === 'salva' && ultima(DICE.fermo), su = ultima(DICE.riaccesi);
  cambia(p.siti, lavoro.azione !== 'salva' || lavoro.fine ? '' : giu && !su ? 'giu' : 'su', chi => chi === 'giu' ? avviso('ambra', h('span', { 'data-orologio': giu.ora })) : avviso('', su ? T`The sites are up again.` : T`The sites are up and reachable.`));
  const orologio = p.siti.querySelector('[data-orologio]');
  if (orologio) orologio.textContent = T`The sites have been down for ${durata(adesso() - orologio.dataset.orologio)}. ${lavoro.lascia_spenta ? T`If the copy is good they stay off, if anything goes wrong they start again by themselves.` : T`They start again by themselves as soon as the copy is done.`}`;

  // I passi
  const righe = passi.map((x, i) => {
    let testo = '';
    if (x.classe === 'ora' && av) testo = [av.percento != null && `${Math.floor(av.percento)}%`, av.totale && T`${gb(av.fatti)} of ${gb(av.totale)}`, resto(av)].filter(Boolean).join(', ');
    return h('li.' + x.classe, x.classe === 'ora' ? { 'aria-current': 'step' } : {}, h('span.segno', {}, x.classe === 'fatto' ? icona('fatto') : x.classe === 'rotto' ? icona('no') : x.classe === 'attesa' ? String(i + 1) : ''),
      h('h3', {}, x.nome), h('span.durata', {}, x.da && !x.saltato ? durata((x.fine || adesso()) - x.da) : ''), testo && h('.corpo', {}, testo));
  });
  if (p.passi.children.length !== righe.length) p.passi.replaceChildren(...righe);
  else righe.forEach((r, i) => { if (p.passi.children[i].outerHTML !== r.outerHTML) p.passi.children[i].replaceWith(r); });

  // La domanda: si ridisegna solo se cambia, per non perdere ciò che si sta scrivendo
  const d = lavoro.domanda;
  if (p.chiesta !== (d?.n ?? null)) {
    p.chiesta = d?.n ?? null; p.domanda.replaceChildren(...(d ? [domanda(d)] : [])); p.domanda.hidden = !d;
    if (d) { $('#annunci').textContent = T`An answer is needed`; p.domanda.querySelector('input, .primo')?.focus(); p.domanda.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }

  // Il registro
  const inFondo = p.registro.scrollHeight - p.registro.scrollTop - p.registro.clientHeight < 40;
  for (; p.scritte < lavoro.righe.length; p.scritte++) { const r = lavoro.righe[p.scritte]; p.registro.append(h(r.titolo ? 'b' : 'span', {}, r.testo + '\n')); }
  if (inFondo) p.registro.scrollTop = p.registro.scrollHeight;

  // La fine
  cambia(p.fondo, lavoro.fine ? 'fine' : lavoro.fermato || lavoro.domanda ? 'zitto' : 'corre', c => c === 'corre' ? tasto(T`Stop`, ferma) : c === 'fine' && !lavoro.trasloco && !PROSEGUI[lavoro.azione]?.() ? tasto(T`Back to home`, chiudi, 'primo') : '');
  if (lavoro.fine && !p.finita) { p.finita = true; p.esito.replaceChildren(...esito()); $('#annunci').textContent = titoloFinale(); if (['verifica', 'accendi'].includes(lavoro.azione) && riuscito()) p.riquadro.hidden = true; }
  p.esito.hidden = !p.esito.children.length;
  if ($('#novita').hidden === !!lavoro.fine && nuova.stato === 'pronta') mostraNovita();
}
function cambia(dove, chiave, disegna) { if (dove.dataset.chiave !== chiave) { dove.dataset.chiave = chiave; dove.replaceChildren(...(chiave ? [disegna(chiave)] : [])); dove.hidden = !dove.children.length; } }
function resto(av) {
  if (!av.percento || av.percento < 3 || av.percento >= 100 || av.secondi < 8) return '';
  const s = av.secondi * (100 - av.percento) / av.percento;
  return s < 60 ? T`less than a minute left` : s < 5400 ? T`about ${Math.round(s / 60)} minutes left` : T`about ${Math.round(s / 3600)} hours left`;
}

function domanda(d) {
  const rispondi = testo => chiama('rispondi', { n: d.n, testo }).catch(mostraErrore);
  const annulla = tasto(T`Cancel`, () => chiama('ferma', {}).catch(mostraErrore));
  const carta = (titolo, testo, corpo, si, { invia, pericolo } = {}) => h('form.foglio.imbottito.domanda.entra' + (pericolo ? '.pericolosa' : ''), { onsubmit: e => { e.preventDefault(); invia(); } }, h('h2', {}, titolo), testo && h('p.guida', {}, testo), ...[corpo].flat(), h('.tasti', {}, si, annulla));
  const campo = (nome, segreta) => h('input', { type: segreta ? 'password' : 'text', 'aria-label': nome, autocomplete: 'off', spellcheck: 'false' });

  if (d.tipo === 'si' && lavoro.lascia_spenta) return carta(T`The sites will stop and stay off`, T`This happens after the first part of the copy. If the copy fails they start again by themselves, otherwise they stay off until you start the new VPS, or this one again.`, [], invio(T`Yes, make the final copy`, 'pericolo'), { pericolo: true, invia: () => rispondi('yes') });
  if (d.tipo === 'si') return carta(T`The sites will stop for a few minutes`, T`This happens only at the end, to copy the latest changes: never more than 20 minutes, then they start again by themselves. Choose a quiet moment.`, [], invio(T`Yes, save everything`), { invia: () => rispondi('yes') });
  if (d.tipo === 'impronta') {
    const impronta = ultima(/SHA256:/)?.testo.match(/SHA256:\S+/)?.[0].replace(/\.$/, '');
    return carta(T`This is the first time this PC connects here`, T`If ${lavoro.macchina} is the right address, go on: from now on this machine will be recognised.`, impronta ? h('dl.dati', {}, h('dt', {}, T`Fingerprint`), h('dd', {}, h('code', {}, impronta))) : [], invio(T`That’s it, continue`), { invia: () => rispondi('yes') });
  }
  if (d.tipo === 'indirizzo') {
    const atteso = lavoro.macchina.replace(/^.*@/, ''), scritto = campo(T`Address of the new machine`), via = invio(T`Erase and restore`, 'pericolo');
    via.disabled = true; scritto.addEventListener('input', () => { via.disabled = scritto.value.trim() !== atteso; });
    const disco = trova(/^Disk to rewrite: /)?.testo.match(/^Disk to rewrite: (.+), now contains '(.*)'/), copia = trova(/^Copy to restore: /)?.testo.replace(/^Copy to restore: /, '');
    return carta(T`This disk will be erased`, T`Everything on it will be lost. To confirm, type the address ${atteso} below.`,
      [h('dl.dati', {}, ...(disco ? [h('dt', {}, T`Disk`), h('dd', {}, disco[1]), h('dt', {}, T`Now contains`), h('dd', {}, traduci(disco[2]))] : []), h('dt', {}, T`Copy`), h('dd', {}, copia || '')), scritto], via, { pericolo: true, invia: () => { if (!via.disabled) rispondi(atteso); } });
  }
  const testi = {
    sudo: [T`The sudo password is needed`, T`It is your user’s password on ${lavoro.macchina}. It goes straight to the VPS and is not saved here.`],
    password: lavoro.azione === 'ripristina' ? [T`The Rescue System password is needed`, T`It is the one you chose in the Contabo panel when you started rescue mode. It is not saved here.`] : [T`The VPS password is needed`, T`It is the one you use to connect to ${lavoro.macchina}. It is not saved here.`],
    frase: [T`The passphrase of your SSH key is needed`, T`It is the one that protects the key on this PC. It is not saved here.`],
    altro: [T`The machine is asking something`, d.testo],
  }[d.tipo];
  const c = campo(testi[0], d.segreta);
  return carta(testi[0], testi[1], [d.di_nuovo && d.segreta ? avviso('rosso', T`The password is wrong. Try again.`) : [], c].flat(), invio(T`Continue`), { invia: () => { if (c.value || !d.segreta) { rispondi(c.value); c.value = ''; } } });
}

function conseguenze() {
  const siti = lavoro.azione === 'salva' && ultima(DICE.fermo) && !ultima(DICE.riaccesi);
  return { sposta: T`The copies stay where they are now. Next time it picks up from here.`, salva: siti ? T`The sites are started again right away. The final copy will not be valid.` : T`What is already downloaded stays, and next time it will be faster.`, ripristina: T`If the disk has already been erased, the new VPS will not boot until you redo the restore.` }[lavoro.azione] || T`You can start again whenever you want.`;
}
async function ferma() {
  if (await chiedi({ titolo: T`Stop everything?`, testo: conseguenze(), si: T`Stop`, no: T`Continue`, pericolo: true })) chiama('ferma', {}).catch(mostraErrore);
}

/* ---------- com’è andata ---------- */
function titoloFinale() {
  const cose = +(ultima(/^To look at: \d/)?.testo.match(/\d+/)?.[0] || 0);
  if (!riuscito()) return lavoro.fermato || trova(/ERROR: cancelled/) ? T`Stopped` : { salva: T`The copy failed`, ripristina: T`The restore failed`, accendi: T`The services did not start`, verifica: T`The verification failed`, sposta: T`The copies stayed where they were`, autorizza: T`The permission was not given`, revoca: T`The permission is still there`, controlla: T`The check found a problem`, prepara: T`The setup failed` }[lavoro.azione];
  return { sposta: T`Copies moved`, autorizza: T`Scheduled copies are on`, revoca: T`Permission removed`, salva: lavoro.solo_caldo ? T`First part copied` : lavoro.lascia_spenta ? T`Final copy ready` : T`Copy ready`, ripristina: lavoro.controllo ? T`The machine is suitable` : T`VPS restored`, accendi: T`Services started`, verifica: cose ? (cose === 1 ? T`One thing to look at` : T`${cose} things to look at`) : T`Everything matches`, controlla: T`The copies are intact`, prepara: T`All set` }[lavoro.azione];
}
// Le azioni che finiscono con un passo successivo hanno già il loro pulsante.
const continua = () => h('.tasti', {}, tasto(T`Continue the move`, () => chiudi('trasloco'), 'primo'));
const PROSEGUI = { ripristina: () => riuscito(), accendi: () => riuscito() };

function esito() {
  const m = lavoro.macchina, attenzioni = lavoro.righe.filter(r => DICE.attenzione.test(r.testo)).map(r => avviso('ambra', frase(r.testo.replace(DICE.attenzione, ''))));
  if (!riuscito()) return [avviso(lavoro.fermato ? 'ambra' : 'rosso', perche()), ...sitiDopo(), ...attenzioni, lavoro.trasloco && h('.tasti', {}, tasto(T`Back to the move`, () => chiudi('trasloco'), 'primo'))].filter(Boolean);
  if (lavoro.controllo) return [avviso('', T`The disk is big enough and the system is the right one. Nothing was changed: the original VPS is still on.`), continua()];
  if (lavoro.trasloco === 'indietro') return [avviso('', T`${m} is on again, as it was at the time of the final copy. If you had already moved the domains, point them back to its address.`), ...attenzioni, continua()];
  if (lavoro.lascia_spenta) return [avviso('', T`The copy was read back in full and it is good. The sites of the original VPS stay off, even if it reboots.`), ...attenzioni, lavoro.trasloco ? continua() : null].filter(Boolean);
  if (lavoro.trasloco === 'ripristina') return [...attenzioni, avviso('', T`All the files are in place and were read back. Now it has to be rebooted from the panel.`), continua()];
  if (lavoro.azione === 'controlla') return [avviso('', T`All the copies were read back in full and there are no errors. The VPS was not touched.`)];
  if (lavoro.azione === 'sposta') return [avviso('', T`The copies were read back in full in the new folder, and MoveMyBox uses that one from now on. The previous ones are still there: when you want to free up space, delete them yourself.`)];
  if (lavoro.azione === 'autorizza') return [avviso('', T`${stato.programmate ? cadenza(stato.programmate) + T`, if the PC is on. ` : ''}The VPS accepts only the command that makes the copy without a password.`)];
  if (lavoro.azione === 'revoca') return [avviso('', T`Scheduled copies are off and nothing is left on the VPS.`)];
  if (lavoro.azione === 'salva') {
    if (lavoro.solo_caldo) return [avviso('', T`The sites never stopped. For a copy you can restore, a full save is still needed: it will be shorter now.`)];
    const fermi = trova(DICE.spentiPer)?.testo.match(/\d+/)[0], cont = trova(DICE.container)?.testo.match(/\d+/)?.[0];
    return [avviso('', T`The sites were down for ${durata(fermi)}${cont ? T` and all ${cont} containers are running again` : ''}. The copy was read back in full and it is good.`), ...attenzioni];
  }
  if (lavoro.azione === 'prepara') return trova(/^Created the key/) ? [avviso('ambra', T`Save the key in your password manager now: without it, the copies never open again. It is in the file `, h('code', {}, stato.chiave.percorso), '.', h('.tasti', {}, apriFile('chiave', T`Open the key`)))] : [avviso('', T`The copies and the key you had stayed where they were.`)];
  if (lavoro.azione === 'ripristina') {
    const ip = m.replace(/^.*@/, ''), passo = (n, t, ...c) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, t), h('.corpo', {}, h('p', {}, ...c)));
    return [...attenzioni, h('section.foglio.imbottito.modulo', {}, h('h2', {}, T`What is left to do`), h('ol.passi', {},
      passo(1, T`Reboot it normally`, T`From the Contabo panel, leaving the Rescue System. From here on you log in with the same keys and passwords as before.`),
      passo(2, T`Update the DNS`, T`Point your domains to `, h('b', {}, ip), '.'),
      passo(3, T`Update SSH on this PC`, 'In ', h('code', {}, stato.config), T` change HostName to `, h('b', {}, ip), '. ', apriFile('config', T`Open the file`))),
    h('.tasti', {}, tasto(T`Start the services`, () => chiudi('accendi'), 'primo'), tasto(T`Later`, () => chiudi())))];
  }
  if (lavoro.azione === 'accendi') {
    const da = lavoro.righe.findIndex(r => /^Waiting for the containers/.test(r.testo));
    const voci = lavoro.righe.slice(da + 1).map(r => r.testo.match(/^([\w.-]+): (Up|Exited|Created|Restarting|Paused|Dead)\b(.*)$/)).filter(Boolean).map(([, nome, s, r]) =>
      s === 'Up' ? (/unhealthy/.test(r) ? ['nota', 'attenzione', nome, T`on but not healthy`] : /starting/.test(r) ? ['nota', 'nota', nome, T`still starting`] : ['', 'fatto', nome, T`on`]) : ['spento', 'spento', nome, T`off`]);
    if (lavoro.trasloco) return [...attenzioni, elencoContainer(voci), continua()].filter(Boolean);
    return [...attenzioni, elencoContainer(voci),
      h('.tasti', {}, tasto(T`Verify now`, () => chiudi('verifica'), 'primo'), tasto(T`Back to home`, () => chiudi()))].filter(Boolean);
  }
  if (lavoro.azione === 'verifica') {
    const voci = [];
    for (const { testo } of lavoro.righe) {
      const t = testo.match(/^ {2}([✓✗•]) (.*)$/);
      if (t) voci.push({ segno: t[1], testo: traduci(t[2]), dettagli: [] });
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
  if (!trova(DICE.fermo)) return [avviso('', T`The sites never stopped.`)];
  if (ultima(DICE.riaccesi) || trova(/the services of .* have started again/)) return [avviso('', T`The sites are up again.`)];
  if (trova(DICE.finale)) return [avviso('ambra', T`The original VPS is starting the sites again by itself: it takes a few minutes at most. Check that they open.`)];
  return [avviso('ambra', T`The sites were down and no restart was seen. The VPS starts them again by itself, usually within half a minute and at the latest after 22 minutes: check that they open.`)];
}
function perche() {
  if (lavoro.fermato) return T`You stopped the job.`;
  const note = [[DICE.tieneSpenti, T`MoveMyBox is keeping the services of this VPS off: start it, then make the copy again.`], [/has not authorized/, T`This VPS has not given the permission yet. Open “Scheduled copies” and turn them on again.`], [/Permission denied/, T`The machine refused access: the password or the SSH key is not the right one.`], [/REMOTE HOST IDENTIFICATION HAS CHANGED/, T`The machine at this address is not the one this PC knew. If that is expected, for example after a reinstall, remove the old fingerprint with ssh-keygen -R and the address.`],
    [/timed out|No route to host/, T`The machine does not respond. Check that it is on and that the address is right.`], [/Connection refused/, T`The machine is on but does not accept connections yet. Wait a minute and try again.`], [/Could not resolve hostname/, T`This machine cannot be found: check how you typed the name.`], [/incorrect password attempts|Maximum \d+ incorrect/, T`The sudo password was wrong.`]];
  const nota = note.find(([m]) => trova(m)); if (nota) return nota[1];
  if (lavoro.azione === 'salva' && trova(/ERROR: the save failed/)) {
    const motivo = ultima(DICE.interrotta)?.testo.split(':')[0];
    return T`${motivo ? traduci(motivo) + '. ' : ''}The save was interrupted. The good copies already made are still valid.`;
  }
  const errore = frase(ultima(/^ERROR: /)?.testo.replace(/^ERROR: /, ''));
  return errore || traduci(lavoro.righe.at(-1)?.testo) || T`The command stopped without an explanation. See the technical details.`;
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
  mostraNovita(); if (!lavoro) contaLoSpazio();
  if (sulPosto === true) return;
  PAGINA.classList.remove('entra'); void PAGINA.offsetWidth; PAGINA.classList.add('entra');
  if (lavoro) aggiornaLavoro();
  scrollTo(0, 0); PAGINA.focus({ preventScroll: true });
}
let contando = false;
function contaLoSpazio() { // su un disco di Windows dura qualche secondo: la pagina compare prima
  if (stato.spazio.usati !== null || contando) return;
  contando = true;
  chiama('occupati').then(({ usati }) => {
    if (stato.spazio.usati !== null) return;
    stato.spazio.usati = usati;
    if (!lavoro && ['', 'sposta'].includes(location.hash.slice(1))) disegna(true);
  }, () => {}).finally(() => { contando = false; });
}
function mostraErrore(e) {
  if (e instanceof Rifiutata || e instanceof TypeError) return scollegata(e);
  chiedi({ titolo: T`That did not work`, testo: e.message, si: T`OK`, no: T`Close` });
}
function scollegata(e) {
  vista = null; lavoro = null;
  if (stato?.programma) return PAGINA.replaceChildren(h('.titolone', {}, h('h1', {}, T`MoveMyBox has closed`), h('p.guida', {}, T`Close this window and open the program again.`)));
  PAGINA.replaceChildren(h('.titolone', {}, h('h1', {}, e instanceof Rifiutata ? T`Open MoveMyBox from the terminal` : T`MoveMyBox is closed`),
    h('p.guida', {}, T`This page works only while the program is open. In the terminal, run:`), h('p', {}, h('code', {}, stato?.comando === null ? './movemybox ui' : 'movemybox ui'))));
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
$('.tema').setAttribute('aria-label', T`Appearance`);
function vesti() { const t = localStorage.getItem('tema') || 'auto'; document.documentElement.dataset.tema = t === 'auto' ? (sistema.matches ? 'scuro' : 'chiaro') : t; }
$('.tema').append(...[['auto', 'Auto'], ['chiaro', T`Light`], ['scuro', T`Dark`]].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: 'tema', value: v, checked: (localStorage.getItem('tema') || 'auto') === v, onchange: () => { localStorage.setItem('tema', v); vesti(); } }), h('span', {}, t))));
sistema.addEventListener('change', vesti); vesti();

// La finestra del programma avvisa così, quando la si chiude con un lavoro in corso.
addEventListener('chiusura', async () => {
  if (!lavoro || lavoro.fine) return chiama('spegni', {}).catch(() => {});
  if (await chiedi({ titolo: T`Stop everything and close?`, testo: conseguenze(), si: T`Stop and close`, no: T`Continue`, pericolo: true })) chiama('spegni', {}).catch(mostraErrore);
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
