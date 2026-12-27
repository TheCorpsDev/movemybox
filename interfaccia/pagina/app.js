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
const indietro = () => h('a.indietro', { href: '#' }, icona18('indietro'), 'Inizio');
function icona18(n) { const i = icona(n); i.setAttribute('width', 18); i.setAttribute('height', 18); return i; }

const numero = n => new Intl.NumberFormat('it-IT').format(n);
const gb = b => b >= 1e12 ? new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(b / 1e12) + ' TB' : b >= 1e9 ? new Intl.NumberFormat('it-IT', { maximumFractionDigits: b < 1e10 ? 1 : 0 }).format(b / 1e9) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB';
function durata(s) {
  s = Math.max(0, Math.round(s));
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '');
  return Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
}
function quando(iso) {
  const d = new Date(iso), oggi = new Date(), ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const giorni = Math.round((new Date(oggi.toDateString()) - new Date(d.toDateString())) / 864e5);
  if (giorni === 0) return `oggi alle ${ora}`;
  if (giorni === 1) return `ieri alle ${ora}`;
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: d.getFullYear() === oggi.getFullYear() ? undefined : 'numeric' }) + ` alle ${ora}`;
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

function chiedi({ titolo, testo, si, no = 'Annulla', pericolo }) { // finestra di conferma
  const d = $('#conferma');
  return new Promise(esito => {
    const chiudi = v => { d.close(); esito(v); };
    d.replaceChildren(h('h2', { id: 'conferma-titolo' }, titolo), h('p', {}, testo),
      h('.tasti', {}, tasto(no, () => chiudi(false), '', { autofocus: true }), tasto(si, () => chiudi(true), pericolo ? 'pericolo' : 'primo')));
    d.oncancel = () => esito(false); d.showModal();
  });
}

const apriFile = (cosa, testo = 'Apri') => stato.windows ? tasto(testo, () => chiama('mostra', { cosa }).catch(mostraErrore)) : null;

/* ---------- schermate ---------- */
let stato = null, lavoro = null, vista = null;
const buona = () => stato.copie.find(c => c.buona);

function viaggio(da, a, corre) {
  const capo = (cosa, nome) => h('.capo', {}, icona(cosa), h('span', {}, nome));
  return h('.viaggio' + (corre ? '.in-corso' : ''), {}, capo(...da), h('.strada', {}, h('.scatola', {}, h('img', { src: '/icona.svg', alt: '' }))), capo(...a));
}

function casa() {
  const copia = buona(), v = viaggio(['vps', copia ? copia.nome : 'La tua VPS'], ['pc', 'Questo PC']);
  v.style.setProperty('--dove', copia ? 1 : 0);
  const riga = (titolo, testo, ...azione) => h('div', {}, h('div', {}, h('h3', {}, titolo), h('p', {}, ...testo)), ...azione);
  const porta = (dove, titolo, testo) => h('a', { href: '#' + dove }, h('div', {}, h('h3', {}, titolo), h('p', {}, testo)), icona('avanti'));

  if (!stato.chiave.esiste || !stato.strumenti) return [
    h('section.apertura', {}, v, h('.titolone', {}, h('h1', {}, 'Metti la tua VPS in una scatola'),
      h('p.sotto', {}, 'MoveMyBox copia tutta la VPS su questo PC, cifrata, e la rimette identica su un’altra macchina quando vuoi. ' + (stato.chiave.esiste ? 'Prima scarica due strumenti: le copie e la chiave che hai già restano dove sono.' : 'Prima scarica due strumenti e crea la chiave delle copie.'))),
    h('.tasti', {}, tasto('Prepara MoveMyBox', () => avvia({ azione: 'prepara' }), 'primo'))), comeFunziona()];

  if (!stato.collegata || stato.sparita) return [
    h('section.apertura', {}, viaggio(['vps', 'La tua VPS'], ['pc', 'Questo PC']), h('.titolone', {}, h('h1', {}, stato.collegata ? 'Non trovo più le copie' : `Il disco ${stato.cartella.slice(0, 2)} non è collegato`),
      h('p.sotto', {}, 'Le copie stanno in ', h('code', {}, stato.cartella), stato.collegata ? ', ma quella cartella non c’è più o è vuota. Se l’hai spostata o rinominata, rimettila dov’era.' : '. Collegalo e riprova: le copie non sono andate perse.')),
    h('.tasti', {}, tasto('Riprova', async () => { try { stato = await chiama('stato'); disegna(); } catch (e) { mostraErrore(e); } }, 'primo'))), suQuestoPC(riga)];

  const t = stato.trasloco;
  return [
    h('section.apertura', {}, v,
      h('.titolone', {},
        h('h1', {}, copia ? `Ultima copia: ${quando(copia.quando)}` : 'Nessuna copia della tua VPS, per ora'),
        h('p.sotto', {}, copia ? `Contiene tutta la VPS ${copia.nome}: ${numero(copia.file)} file, ${gb(copia.byte)}. È stata riletta per intero ed è buona. Ciò che le app hanno scritto dopo non c’è.`
          : 'La prima copia scarica tutto e può durare mezz’ora. Le successive solo ciò che è cambiato.')),
      h('.tasti', {}, collegamento(copia ? 'Salva di nuovo' : 'Salva la VPS', 'salva', 'primo'))),

    h('section.gruppo', {}, h('h2', {}, 'Le copie'), h('.foglio.righe', {},
      porta('programmate', 'Copie programmate', testoProgrammate()),
      riga('Dove stanno', [`Occupano ${gb(stato.spazio.usati)} in `, h('code', {}, stato.cartella), `. ${stato.spazio.disco ? 'Su ' + stato.spazio.disco + ' restano' : 'Restano'} ${gb(stato.spazio.liberi)} liberi.`],
        h('.tasti', {}, stato.dischi.length && !stato.fissa && (copia || stato.copie.length) ? collegamento('Sposta', 'sposta') : null, copia ? apriFile('copie', 'Apri') : null)),
      riga('Quante tenerne', [stato.tieni ? `Dopo ogni salvataggio riuscito restano le ultime ${stato.tieni} e le più vecchie si cancellano.` : 'Nessuna si cancella. Ogni copia aggiunge solo ciò che è cambiato.'],
        pillole('tieni', 'Quante copie tenere', [[0, 'Tutte'], ...(stato.tieni && ![3, 5, 10].includes(stato.tieni) ? [[stato.tieni, String(stato.tieni)]] : []), [3, '3'], [5, '5'], [10, '10']], stato.tieni, cambiaTieni)),
      copia ? riga('Controllo', ['Rilegge tutte le copie in cerca di errori. Non tocca la VPS.'], h('.tasti', {}, tasto('Controlla', controllaCopie))) : null)),

    h('section.gruppo', {}, h('h2', {}, 'Rimetterla su un’altra macchina'), h('.foglio.righe', {},
      porta('trasloco', 'Trasloco guidato', t ? `In corso, al passo «${PASSI_TRASLOCO[t.passo]}». Riprendi da lì.` : 'Ti accompagna dall’inizio alla fine: passare a una VPS nuova, mettere in pausa quella che hai, o riprenderla.'),
      porta('ripristina', 'Ripristina', 'Riscrive una VPS nuova con la copia, passo per passo.'),
      porta('accendi', 'Accendi', 'Fa partire siti e container, che dopo il ripristino restano spenti.'),
      porta('verifica', 'Verifica', 'Confronta una VPS con la copia: programmi, container, database, siti.'))),

    suQuestoPC(riga),
    comeFunziona(),
  ];
}
function suQuestoPC(riga) {
  return h('section.gruppo', {}, h('h2', {}, 'Su questo PC'), h('.foglio.righe', {},
    riga('Chiave', ['Senza questa chiave le copie non si aprono più. Tienila anche nel gestore di password: è nel file ', h('code', {}, stato.chiave.percorso), '.'], h('.tasti', {}, apriFile('chiave'))),
    stato.comando === null ? null : riga('Comando nel terminale', stato.comando ? ['In Ubuntu puoi scrivere ', h('code', {}, 'movemybox'), ' e fare le stesse cose senza questa finestra.'] : ['Facoltativo: aggiunge a Ubuntu il comando ', h('code', {}, 'movemybox'), ', per fare le stesse cose senza questa finestra.'],
      h('.tasti', {}, tasto(stato.comando ? 'Togli' : 'Aggiungi', cambiaComando))),
    stato.programma ? h('div', { id: 'versione' }, ...rigaVersione()) : riga(`Versione ${stato.versione}`, ['Per aggiornare scarica la versione nuova e rilancia ', h('code', {}, './installa.sh'), '.'])));
}
async function cambiaTieni(n) {
  const via = stato.copie.filter(c => c.buona).length - n;
  if (n && via > 0 && !await chiedi({ titolo: `Tenere solo le ultime ${n}?`, testo: `Adesso ne hai di più: al prossimo salvataggio riuscito ${via === 1 ? 'la più vecchia verrà cancellata' : `le ${via} più vecchie verranno cancellate`} per sempre.`, si: `Tieni ${n}`, pericolo: true })) return disegna(true);
  try { await chiama('tieni', { quante: n }); stato = await chiama('stato'); disegna(true); } catch (e) { mostraErrore(e); }
}

/* ---------- aggiornamenti: li cerca e li installa il programma, qui si vede e si decide ---------- */
let nuova = { stato: 'mai' };
function rigaVersione() {
  const testi = { mai: 'Cerca da solo le versioni nuove. Installa solo quando lo dici tu.', cerco: 'Cerco una versione nuova.', aggiornato: 'È la più recente.', pronta: `È uscita la ${nuova.versione}. Il programma si chiude, si aggiorna e si riapre.`,
    scarico: nuova.percento ? `Scarico la ${nuova.versione}: ${nuova.percento}%.` : `Scarico la ${nuova.versione}.`, errore: nuova.testo, copia: 'Questa copia non è installata: si aggiorna solo quella messa dall’installer.' };
  const occupato = nuova.stato === 'cerco' || nuova.stato === 'scarico';
  return [h('div', {}, h('h3', {}, `Versione ${stato.versione}`), h('p', { 'aria-live': 'polite' }, testi[nuova.stato])),
    h('.tasti', {}, nuova.stato === 'copia' ? null : nuova.stato === 'pronta' ? tasto('Aggiorna', () => aggiorna(true), 'primo') : tasto('Cerca', () => aggiorna(false), '', { disabled: occupato }))];
}
const aggiorna = installa => chiama('aggiorna', { installa }).catch(mostraErrore);
addEventListener('aggiornamento', e => {
  nuova = e.detail;
  $('#versione')?.replaceChildren(...rigaVersione());
  mostraNovita();
});
function mostraNovita() { // un cenno in alto, da qualunque pagina, ma non durante un lavoro
  const c = $('#novita'); c.hidden = nuova.stato !== 'pronta' || !!(lavoro && !lavoro.fine);
  c.replaceChildren(c.hidden ? '' : tasto(`Aggiorna alla ${nuova.versione}`, () => aggiorna(true)));
}

async function cambiaComando() {
  try { await chiama('comando', { attivo: !stato.comando }); stato = await chiama('stato'); disegna(true); } catch (e) { mostraErrore(e); }
}
function comeFunziona() {
  const passo = (n, titolo, testo) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, titolo), h('.corpo', {}, testo));
  return h('details', {}, h('summary', {}, icona('avanti'), 'Come funziona'), h('section.foglio.imbottito.modulo', {}, h('ol.passi', {},
    passo(1, 'Salva', 'Copia tutta la VPS mentre i siti sono accesi. Poi li ferma pochi minuti, copia gli ultimi cambiamenti e li riaccende. La copia resta su questo PC, cifrata con la tua chiave.'),
    passo(2, 'Ripristina', 'Quando vuoi, anche mesi dopo, riscrive una VPS nuova con la copia: programmi, siti, database, utenti e password tornano com’erano. Cambia solo l’indirizzo.'),
    passo(3, 'Accendi', 'Dopo il ripristino i siti restano spenti, così due VPS non lavorano insieme. Li accendi tu quando la nuova deve prendere il posto della vecchia.'),
    passo(4, 'Verifica', 'Confronta la VPS nuova con la copia, database compresi. Disdici la vecchia solo quando tutto corrisponde.')),
  h('p.guida', {}, 'La copia è una fotografia: ciò che le app scrivono dopo non c’è. Falla subito prima di traslocare o di disdire. Per ora funziona con le VPS Contabo con Ubuntu.')));
}
async function controllaCopie() {
  if (await chiedi({ titolo: 'Rileggere tutte le copie?', testo: `Legge ${gb(stato.spazio.usati)} e cerca errori. Dura qualche minuto e non tocca la VPS.`, si: 'Controlla' })) avvia({ azione: 'controlla' });
}

function sceltaMacchina(alCambio, iniziale) { // le macchine di ~/.ssh/config, oppure un indirizzo scritto a mano
  const altra = h('input', { type: 'text', placeholder: 'per esempio root@203.0.113.7', 'aria-label': 'Indirizzo della macchina', autocomplete: 'off', spellcheck: 'false', oninput: () => alCambio() });
  const nota = stato.macchine.some(m => m.nome === iniziale); if (iniziale && !nota) altra.value = iniziale;
  const radio = [...stato.macchine.map(m => [m.nome, m.nome]), ['', 'Altro indirizzo']].map(([valore, testo], i) =>
    h('label', {}, h('input', { type: 'radio', name: 'macchina', value: valore, checked: iniziale ? valore === (nota ? iniziale : '') : i === 0, onchange: () => { mostra(); if (!valore) altra.focus(); alCambio(); } }), h('span', {}, testo)));
  const campo = h('fieldset.campo', {}, h('legend', {}, 'Quale macchina?'), h('.scelta', { hidden: !stato.macchine.length }, ...radio), altra);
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
  const macchina = sceltaMacchina(() => {}), caldo = spunta('Copia solo con i siti accesi', 'Non ferma nulla, serve a portarsi avanti. Da sola non basta per ripristinare.');
  return [testa('Salva la VPS', 'Copia tutto mentre i siti sono accesi, poi li ferma qualche minuto per gli ultimi cambiamenti. Ripartono da soli, anche se questo PC si spegne.'),
    modulo(() => avvia({ azione: 'salva', macchina: macchina.valore(), solo_caldo: caldo.acceso() }), macchina.campo, caldo.riga, h('.tasti', {}, invio('Comincia')))];
}

function paginaRipristina() {
  const copia = buona();
  if (!copia) return senzaCopia('Ripristina');
  const ricetta = h('p', {}, 'Dal pannello Contabo installa la stessa versione di Ubuntu della copia, poi aspetta che la macchina si avvii una volta.');
  scheda(copia.codice).then(s => ricetta.replaceChildren('Dal pannello Contabo installa ', h('b', {}, s.sistema), `, su un disco di almeno ${Math.ceil((+s.root_usati + 2147483648) / 1e9)} GB. Poi aspetta che la macchina si avvii una volta.`), () => {});
  const indirizzo = h('input', { type: 'text', id: 'indirizzo', placeholder: 'per esempio 203.0.113.7', autocomplete: 'off', spellcheck: 'false' });
  const rifai = spunta('Sopra c’è già un ripristino da rifare', 'Serve solo se su quella macchina hai già ripristinato questa copia.');
  const passo = (n, titolo, ...corpo) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, titolo), h('.corpo', {}, ...corpo));
  return [testa('Ripristina su una VPS nuova', `Riscrive tutta la macchina con la copia di ${quando(copia.quando)}. Prima di cancellare qualcosa ti mostra il disco e chiede conferma.`),
    modulo(() => avvia({ azione: 'ripristina', macchina: indirizzo.value, copia: copia.codice, rifai: rifai.acceso() }), h('ol.passi', {},
      passo(1, 'Installa Ubuntu', ricetta),
      passo(2, 'Avviala in emergenza', h('p', {}, 'Sempre dal pannello, avvia il Rescue System e scegli una password. Tra poco ti verrà chiesta qui.')),
      passo(3, 'Scrivi il suo indirizzo', h('label.solo-voce', { for: 'indirizzo' }, 'Indirizzo della VPS nuova'), indirizzo, rifai.riga)),
    h('.tasti', {}, invio('Controlla la macchina')))];
}

function paginaAccendi() {
  const copia = buona(), nota = h('div');
  const vecchia = spunta('La VPS vecchia è spenta, o i suoi servizi sono fermi', 'Con due VPS accese insieme, notifiche e lavori programmati partirebbero due volte.', () => aggiorna());
  const macchina = sceltaMacchina(() => aggiorna()), via = invio('Accendi i servizi');
  function aggiorna() {
    via.disabled = !vecchia.acceso(); nota.replaceChildren(); nota.hidden = true;
    if (copia) scheda(copia.codice).then(s => {
      if (!s.ip.includes(macchina.indirizzo())) return;
      nota.hidden = false;
      nota.replaceChildren(avviso('ambra', `${macchina.valore()} porta ancora a ${macchina.indirizzo()}, cioè alla VPS di partenza. Per accendere quella nuova cambia HostName in `, h('code', {}, stato.config), ' e torna qui.', h('.tasti', {}, apriFile('config', 'Apri il file'))));
    }, () => {});
  }
  aggiorna();
  return [testa('Accendi i servizi', 'Dopo il ripristino siti e container restano spenti. Accendili quando la VPS nuova si è riavviata e deve prendere il posto della vecchia.'),
    modulo(() => avvia({ azione: 'accendi', macchina: macchina.valore() }), macchina.campo, nota, vecchia.riga, h('.tasti', {}, via))];
}

function paginaVerifica() {
  const copia = buona();
  if (!copia) return senzaCopia('Verifica');
  const nota = h('div', { hidden: true }), macchina = sceltaMacchina(() => aggiorna());
  function aggiorna() {
    nota.hidden = true;
    scheda(copia.codice).then(s => {
      if (!s.ip.includes(macchina.indirizzo())) return;
      nota.hidden = false; nota.replaceChildren(avviso('', `${macchina.valore()} è la VPS di partenza: vedrai ciò che è cambiato dopo la copia.`));
    }, () => {});
  }
  aggiorna();
  return [testa('Verifica una VPS', `La confronta con la copia di ${quando(copia.quando)}. Legge soltanto, non cambia nulla.`),
    modulo(() => avvia({ azione: 'verifica', macchina: macchina.valore(), copia: copia.codice }), macchina.campo, nota, h('.tasti', {}, invio('Verifica')))];
}
const senzaCopia = titolo => [testa(titolo, 'Serve prima una copia completa della VPS.'), h('.tasti', {}, collegamento('Salva la VPS', 'salva', 'primo'))];

/* ---------- dove stanno le copie ---------- */
function paginaSposta() {
  const usati = stato.spazio.usati, nome = h('input', { type: 'text', id: 'nome-cartella', value: 'Copie VPS', autocomplete: 'off', spellcheck: 'false', oninput: () => mostra() });
  const adatti = [...stato.dischi].sort((a, b) => b.liberi - a.liberi), dove = h('p.aiuto');
  const dischi = pillole('disco', 'Disco', adatti.map(d => [d.nome, `${d.nome} ${gb(d.liberi)} liberi`]), adatti[0]?.nome, () => mostra());
  const disco = () => sceltoIn(dischi, 'disco'), via = invio('Sposta le copie');
  function mostra() {
    const d = adatti.find(x => x.nome === disco()), stretto = d.liberi < usati + 2 ** 30;
    via.disabled = stretto || !nome.value.trim();
    dove.textContent = stretto ? `Su ${d.nome} non c’è posto: servono ${gb(usati + 2 ** 30)}.` : `Le copie staranno in ${d.nome}\\${nome.value.trim()}`;
  }
  mostra();
  return [testa('Sposta le copie', `Adesso sono in ${stato.cartella} e occupano ${gb(usati)}. Le copia nella cartella nuova, le rilegge per intero e solo allora comincia a usare quella.`),
    modulo(() => avvia({ azione: 'sposta', disco: disco(), nome: nome.value }), campo('Su quale disco?', dischi), h('.campo', {}, h('label.nome', { for: 'nome-cartella' }, 'Nome della cartella'), nome, dove),
      avviso('', 'Quelle di prima non si cancellano: decidi tu quando toglierle.'), h('.tasti', {}, via))];
}

/* ---------- copie programmate ---------- */
const GIORNI = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
const cadenza = p => p.ogni === 'giorno' ? `Ogni giorno alle ${p.ora}` : `Ogni ${GIORNI[p.giorno]} alle ${p.ora}`;
function testoProgrammate() {
  const p = stato.programmate;
  if (!stato.programma) return 'Le fa partire il programma per Windows. Qui trovi il comando da programmare a mano.';
  if (!p?.attive) return 'Spente. Una copia parte solo quando la fai tu.';
  return `${cadenza(p)}, se il PC è acceso.${ultimaProgrammata(p)}`;
}
function ultimaProgrammata(p) {
  const u = p.ultima; if (!u) return '';
  const q = quando(u.quando * 1000);
  return { riuscita: ` L’ultima, ${q}, è riuscita.`, fallita: ` L’ultima, ${q}, non è riuscita. ${u.motivo || ''}`, fermata: ` L’ultima, ${q}, è stata fermata.`, saltata: ` L’ultima è stata saltata. ${u.motivo || ''}` }[u.esito] || '';
}
function paginaProgrammate() {
  if (!stato.programma) return [testa('Copie programmate', 'Il programma per Windows le fa partire da solo. Con i soli comandi le programmi tu.'), h('section.foglio.imbottito.modulo', {}, h('ol.passi', {},
    ...[['Dai il permesso', ['Una volta sola, per ogni VPS: ', h('code', {}, 'movemybox autorizza NOME')]], ['Programma il comando', ['Con cron, oppure con l’Utilità di pianificazione: ', h('code', {}, 'movemybox salva NOME --programmata')]]].map(([t, c], i) =>
      h('li', {}, h('span.segno', {}, String(i + 1)), h('h3', {}, t), h('.corpo', {}, h('p', {}, ...c))))))];
  const p = stato.programmate || {}, macchina = sceltaMacchina(() => mostra(), p.macchina);
  const ogni = pillole('ogni', 'Ogni quanto', [['settimana', 'Ogni settimana'], ['giorno', 'Ogni giorno']], p.ogni || 'settimana', () => mostra());
  const giorno = pillole('giorno', 'Giorno', GIORNI.map((g, i) => [i, g[0].toUpperCase() + g.slice(1)]), p.giorno ?? 6);
  const ora = h('input', { type: 'text', id: 'ora', inputmode: 'numeric', value: p.ora || '13:00', maxlength: 5, autocomplete: 'off', 'aria-describedby': 'ora-aiuto', oninput: () => mostra() });
  const recupera = pillole('recupera', 'Se il PC è spento', [['no', 'Saltala'], ['si', 'Falla appena si accende']], p.recupera ? 'si' : 'no');
  const campoGiorno = campo('Che giorno?', giorno), permesso = h('div'), via = invio(p.attive ? 'Salva' : 'Attiva');
  const oraScritta = () => { const t = ora.value.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?$/); return t && +t[1] < 24 && +(t[2] || 0) < 60 ? `${t[1].padStart(2, '0')}:${t[2] || '00'}` : null; };
  function mostra() {
    campoGiorno.hidden = sceltoIn(ogni, 'ogni') !== 'settimana'; via.disabled = !oraScritta() || !macchina.valore();
    const gia = p.autorizzata && macchina.valore() === p.macchina;
    permesso.replaceChildren(avviso('', gia ? 'La VPS ha già dato il permesso: la password non serve più.' : 'La prima volta la VPS chiede la tua password. Dà il permesso a un solo comando, quello che fa la copia: la password non viene salvata.'));
  }
  mostra();
  return [testa('Copie programmate', 'All’ora scelta, se questo PC è acceso, la copia parte da sola in una finestra ridotta. Non accende e non sveglia il PC.'),
    modulo(() => programma({ attive: true, macchina: macchina.valore(), ogni: sceltoIn(ogni, 'ogni'), giorno: +sceltoIn(giorno, 'giorno'), ora: oraScritta(), recupera: sceltoIn(recupera, 'recupera') === 'si' }),
      macchina.campo, campo('Ogni quanto?', ogni), campoGiorno,
      h('.campo', {}, h('label.nome', { for: 'ora' }, 'A che ora?'), ora, h('p.aiuto', { id: 'ora-aiuto' }, 'I siti si fermano per qualche minuto, come in ogni copia. Scegli un’ora tranquilla, lontana dai backup che la VPS fa già da sola.')),
      campo('Se a quell’ora il PC è spento?', recupera), permesso,
      h('.tasti', {}, via, p.attive ? tasto('Disattiva', () => programma({ attive: false })) : null, p.autorizzata ? tasto('Togli il permesso', togliPermesso) : null))];
}
async function programma(dati) {
  try {
    const r = await chiama('programmate', dati); stato = await chiama('stato');
    if (r.lavoro) { prendi(r.lavoro); disegna(); } else if (location.hash) location.hash = ''; else disegna();
  } catch (e) { mostraErrore(e); }
}
async function togliPermesso() {
  if (await chiedi({ titolo: 'Togliere il permesso?', testo: 'Le copie programmate si spengono e la VPS torna a chiedere la password. Le copie già fatte restano.', si: 'Togli' })) avvia({ azione: 'revoca', macchina: stato.programmate.macchina });
}

/* ---------- trasloco guidato ---------- */
const PASSI_TRASLOCO = { prepara: 'Prepara la VPS nuova', copia: 'Copia finale', ripristina: 'Ripristina sulla nuova', accendi: 'Accendi la nuova', verifica: 'Verifica', dns: 'Sposta i domini', fine: 'Ultime cose', sicuro: 'Metti al sicuro la copia', disdici: 'Disdici la VPS' };
const MODI = { nuova: { titolo: 'Trasloco su una VPS nuova', passi: ['prepara', 'copia', 'ripristina', 'accendi', 'verifica', 'dns', 'fine'] }, pausa: { titolo: 'VPS in pausa', passi: ['copia', 'sicuro', 'disdici'] }, riprendi: { titolo: 'Ripresa dalla copia', passi: ['prepara', 'ripristina', 'accendi', 'verifica', 'dns', 'fine'] } };
async function trasloca(dati) {
  try { await chiama('trasloco', dati); stato = await chiama('stato'); disegna(); } catch (e) { mostraErrore(e); }
}
function paginaTrasloco() {
  const t = stato.trasloco, copia = buona();
  if (!copia) return senzaCopia('Trasloco guidato');
  if (!t) {
    const porta = (modo, titolo, testo) => h('button.porta', { type: 'button', onclick: () => trasloca({ modo }) }, h('div', {}, h('h3', {}, titolo), h('p', {}, testo)), icona('avanti'));
    return [testa('Trasloco guidato', 'Un passo alla volta, con i controlli in mezzo. Puoi chiudere e riprendere quando vuoi: MoveMyBox ricorda dove eri.'), h('.foglio.righe', {},
      porta('nuova', 'Passare adesso a una VPS nuova', 'Hai già comprato quella nuova. La vecchia si ferma, la nuova prende il suo posto.'),
      porta('pausa', 'Mettere in pausa la VPS', 'Fai l’ultima copia e smetti di pagarla. I siti restano spenti finché non la riprendi.'),
      porta('riprendi', 'Riprendere una VPS in pausa', 'Rimetti l’ultima copia su una VPS nuova, anche mesi dopo.'))];
  }
  const { titolo, passi } = MODI[t.modo], ora = passi.indexOf(t.passo);
  const esci = tasto(t.passo === passi.at(-1) ? 'Ho finito' : 'Lascia perdere', async () => {
    if (t.passo === passi.at(-1)) { await trasloca({ finito: true }); location.hash = ''; return; }
    if (await chiedi({ titolo: 'Abbandonare il trasloco guidato?', testo: t.spenta ? 'MoveMyBox dimentica a che punto eri. La VPS di partenza resta spenta: per riaccenderla usa «Torna alla vecchia».' : 'MoveMyBox dimentica a che punto eri. Le VPS e le copie restano come sono.', si: 'Abbandona', pericolo: true })) trasloca({ finito: true });
  }, t.passo === passi.at(-1) ? 'primo' : '');
  return [testa(titolo, t.nuova ? `${t.vecchia && t.modo === 'nuova' ? `Da ${t.vecchia} a` : 'Verso'} ${t.nuova}.` : 'Un passo alla volta. Puoi chiudere e riprendere quando vuoi.'),
    h('section.foglio.imbottito', {}, h('ol.passi', {}, ...passi.map((passo, i) => h('li.' + (i < ora ? 'fatto' : i === ora ? 'ora' : 'attesa'), i === ora ? { 'aria-current': 'step' } : {},
      h('span.segno', {}, i < ora ? icona('fatto') : i === ora ? '' : String(i + 1)), h('h3', {}, PASSI_TRASLOCO[passo]), i === ora ? h('.corpo.modulo', {}, ...FAI[passo](t, copia)) : null)))),
    h('.tasti', {}, ora > 0 ? tasto('Passo precedente', () => trasloca({ passo: passi[ora - 1] })) : null, t.spenta && t.vecchia ? tasto('Torna alla vecchia', () => tornaIndietro(t)) : null, esci)];
}
async function tornaIndietro(t) {
  if (await chiedi({ titolo: `Riaccendere ${t.vecchia}?`, testo: 'Riparte com’era al momento della copia finale. Ciò che nel frattempo le app hanno scritto sulla nuova lì non c’è. Prima spegni la nuova, se è accesa: due insieme farebbero le cose due volte.', si: 'Riaccendi la vecchia', pericolo: true })) avvia({ azione: 'accendi', macchina: t.vecchia, indirizzo: t.da, trasloco: 'indietro' });
}
const vaiAvanti = (testo, passo, classe = '') => tasto(testo, () => trasloca({ passo }), classe);
const dopoDi = t => MODI[t.modo].passi[MODI[t.modo].passi.indexOf(t.passo) + 1];
const FAI = { // cosa si vede e cosa si può fare a ogni passo
  prepara(t, copia) {
    const ricetta = h('p', {}, 'Dal pannello Contabo installa la stessa versione di Ubuntu della copia.');
    scheda(copia.codice).then(s => ricetta.replaceChildren('Dal pannello Contabo installa ', h('b', {}, s.sistema), `, su un disco di almeno ${Math.ceil((+s.root_usati + 2147483648) / 1e9)} GB, e aspetta che si avvii una volta.`), () => {});
    const ip = h('input', { type: 'text', id: 'indirizzo', value: t.nuova || '', placeholder: 'per esempio 203.0.113.7', autocomplete: 'off', spellcheck: 'false' });
    return [h('ul.elenco', {}, ...[ricetta, h('p', {}, 'Poi avviala nel Rescue System, scegliendo una password.'), h('p', {}, 'Dal pannello dei tuoi domini abbassa il TTL a 300 secondi: quando li sposterai, il cambio si vedrà in pochi minuti.')].map(x => h('li', {}, icona('avanti'), x))),
      h('form.campo', { onsubmit: async e => { e.preventDefault(); try { await chiama('trasloco', { nuova: ip.value.trim() }); avvia({ azione: 'ripristina', macchina: ip.value.trim(), copia: copia.codice, controllo: true, trasloco: 'prepara' }); } catch (x) { mostraErrore(x); } } },
        h('label.nome', { for: 'indirizzo' }, 'Indirizzo della VPS nuova'), ip, h('p.aiuto', {}, 'Il controllo guarda se la macchina va bene, senza cambiare nulla. La vecchia resta accesa.'), h('.tasti', {}, invio('Controlla la macchina')))];
  },
  copia(t) {
    const macchina = sceltaMacchina(() => {}, t.vecchia);
    return [h('p', {}, t.modo === 'pausa' ? 'Copia tutto, ferma i siti e li lascia spenti. Se la copia non riesce, o se questo PC si spegne a metà, la VPS li riaccende da sola.' : 'Copia tutto, ferma i siti della VPS di partenza e li lascia spenti, così nessuno scrive più su quella. Se la copia non riesce, o se questo PC si spegne a metà, li riaccende da sola.'),
      avviso('ambra', t.modo === 'pausa' ? 'Da qui i siti restano irraggiungibili finché non riprendi la VPS.' : 'Da qui i siti restano irraggiungibili finché la nuova non è accesa: metti in conto un paio d’ore.'),
      h('form.campo', { onsubmit: async e => { e.preventDefault(); try { await chiama('trasloco', { vecchia: macchina.valore() }); avvia({ azione: 'salva', macchina: macchina.valore(), lascia_spenta: true, trasloco: 'copia' }); } catch (x) { mostraErrore(x); } } }, macchina.campo, h('.tasti', {}, invio('Fai la copia finale')))];
  },
  ripristina: (t, copia) => [h('p', {}, `Riscrive ${t.nuova} con la copia di ${quando(copia.quando)}. Prima di cancellare il disco te lo mostra e chiede conferma.`), h('.tasti', {}, tasto('Ripristina', () => avvia({ azione: 'ripristina', macchina: t.nuova, copia: copia.codice, trasloco: 'ripristina' }), 'primo'))],
  accendi(t) {
    const pronta = spunta('L’ho riavviata normalmente', 'Dal pannello Contabo, uscendo dal Rescue System. Aspetta un paio di minuti.', () => { via.disabled = !pronta.acceso(); }), nome = t.vecchia ? null : sceltaMacchina(() => {});
    const via = tasto('Accendi i servizi', async () => { try { if (nome) await chiama('trasloco', { vecchia: nome.valore() }); avvia({ azione: 'accendi', macchina: t.vecchia || nome.valore(), indirizzo: t.nuova, trasloco: 'accendi' }); } catch (x) { mostraErrore(x); } }, 'primo', { disabled: true });
    return [h('p', {}, 'La VPS ripristinata ha le stesse chiavi e password di quella di partenza: MoveMyBox controlla che sia proprio lei.'), nome && h('p.aiuto', {}, 'Scegli la VPS com’era prima della pausa.'), nome?.campo, pronta.riga, h('.tasti', {}, via)].filter(Boolean);
  },
  verifica: (t, copia) => [h('p', {}, `Confronta ${t.nuova} con la copia: programmi, container, database e siti. Legge soltanto.`), h('.tasti', {}, tasto('Verifica', () => avvia({ azione: 'verifica', macchina: t.vecchia, indirizzo: t.nuova, copia: copia.codice, trasloco: 'verifica' }), 'primo'))],
  dns(t, copia) {
    const elenco = h('ul.elenco'), riassunto = h('p'), via = vaiAvanti('Continua', 'fine');
    const guarda = async () => {
      riassunto.textContent = 'Controllo dove portano i domini.';
      try {
        const v = await chiama(`dns?copia=${copia.codice}&nuova=${encodeURIComponent(t.nuova)}`), fatti = v.filter(x => x.dove === 'nuova').length;
        riassunto.textContent = !v.length ? 'Nella copia non ho trovato domini.' : fatti === v.length ? 'Tutti i domini portano già alla VPS nuova.' : `${fatti} su ${v.length} portano già alla VPS nuova. Questo PC può ricordare per un po’ l’indirizzo vecchio.`;
        via.classList.toggle('primo', fatti === v.length);
        elenco.replaceChildren(...v.map(x => h('li' + (x.dove === 'nuova' ? '' : '.nota'), {}, icona(x.dove === 'nuova' ? 'fatto' : 'nota'), h('div', {}, x.sito, h('small', {}, { nuova: 'porta alla nuova', vecchia: 'porta ancora alla vecchia', altrove: `porta a ${x.ip.join(', ')}`, nessuno: 'non porta da nessuna parte' }[x.dove])))));
      } catch (e) { riassunto.textContent = e.message; }
    };
    guarda();
    return [h('p', {}, 'Dal pannello dove hai i domini cambia l’indirizzo in ', h('b', {}, t.nuova), '. MoveMyBox non tocca i domini: qui controlla solo dove portano.'), riassunto, elenco, h('.tasti', {}, via, tasto('Ricontrolla', guarda))];
  },
  fine: t => [h('ul.elenco', {}, ...[h('p', {}, 'In ', h('code', {}, stato.config), ' cambia HostName in ', h('b', {}, t.nuova), ', così da ora in poi le copie si fanno da quella nuova.'),
    h('p', {}, t.modo === 'nuova' ? 'Tieni la vecchia spenta ancora qualche giorno, poi disdicila: finché c’è, puoi tornare indietro.' : 'Prova i siti con calma: la copia da cui sei ripartito resta sul PC.'), h('p', {}, 'Fai una copia della VPS nuova appena puoi.')].map(x => h('li', {}, icona('avanti'), x))), h('.tasti', {}, apriFile('config', 'Apri il file'))],
  sicuro: t => [h('p', {}, 'Dopo la disdetta questa copia è l’unica cosa che resta della VPS. Prima di andare avanti:'), h('ul.elenco', {}, ...[h('p', {}, 'Metti la chiave nel gestore di password. È nel file ', h('code', {}, stato.chiave.percorso), '.'), h('p', {}, 'Copia ', h('code', {}, stato.cartella), ' anche su un altro disco, per esempio uno esterno.')].map(x => h('li', {}, icona('avanti'), x))),
    h('.tasti', {}, vaiAvanti('Fatto, continua', dopoDi(t), 'primo'), apriFile('chiave', 'Apri la chiave'), apriFile('copie', 'Apri le copie'))],
  disdici: t => [h('p', {}, `Ora puoi disdire ${t.vecchia || 'la VPS'} dal pannello Contabo. Quando la vorrai di nuovo, compra una VPS e scegli qui «Riprendere una VPS in pausa».`)],
};

const lette = {};
const scheda = codice => lette[codice] ??= chiama('scheda?copia=' + codice).catch(e => { delete lette[codice]; throw e; });

/* ---------- il lavoro in corso ---------- */
const LAVORI = {
  salva: { titolo: 'Salvataggio in corso', da: m => ['vps', m], a: () => ['pc', 'Questo PC'], passi: [
    ['Collegamento alla VPS', null, 2], ['Copia con i siti accesi', /^Copia a servizi accesi/, 60], ['Inventario della VPS', /^Inventario prima/, 3],
    ['Copia finale con i siti fermi', /^Fermo i servizi/, 12], ['Siti di nuovo accesi', /^Servizi riaccesi/, 5], ['Rilettura della copia sul PC', /^Rileggo la copia/, 18]] },
  ripristina: { titolo: 'Ripristino in corso', da: () => ['pc', 'Questo PC'], a: m => ['vps', m], passi: [
    ['Collegamento alla VPS nuova', null, 2], ['Controllo della macchina', /^Controllo la macchina/, 2], ['Preparazione del disco', /^Preparo il disco/, 3],
    ['Copia dei file', /^Rimetto i file/, 65], ['Rilettura di ogni file', /^verifying files/, 20], ['Adattamento alla macchina nuova', /^Adatto il sistema/, 4], ['Avvio dal disco', /^Rendo avviabile/, 4]] },
  accendi: { titolo: 'Accensione in corso', vps: true, passi: [['Collegamento e avvio dei servizi', null, 30], ['Attesa dei container', /^Aspetto che i container/, 70]] },
  verifica: { titolo: 'Verifica in corso', vps: true, passi: [['Collegamento e inventario', null, 80], ['Confronto con la copia', /^Confronto con la copia/, 20]] },
  sposta: { titolo: 'Spostamento in corso', passi: [['Copia nella cartella nuova', null, 70], ['Rilettura di tutte le copie', /^Rileggo le copie/, 30]] },
  autorizza: { titolo: 'Permesso per le copie programmate', vps: true, passi: [['Collegamento e permesso', null, 100]] },
  revoca: { titolo: 'Tolgo il permesso', vps: true, passi: [['Collegamento alla VPS', null, 100]] },
  controlla: { titolo: 'Controllo in corso', passi: [['Lettura e controllo', null, 100]] },
  prepara: { titolo: 'Preparazione in corso', passi: [['Strumenti e chiave', null, 100]] },
};
// Le varianti dello stesso lavoro: il controllo si ferma prima, il trasloco lascia i siti spenti.
function tracciaDi(l) {
  const passi = LAVORI[l.azione].passi;
  if (l.solo_caldo || l.controllo) return passi.slice(0, 2);
  if (l.lascia_spenta) return [...passi.slice(0, 4), passi[5], ['VPS di partenza lasciata spenta', /^VPS di partenza lasciata spenta/, 2]];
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
  if (trova(/^La copia finale NON è riuscita/) && passi[4]?.classe === 'rotto' && !lavoro.lascia_spenta) { passi[3].classe = 'rotto'; passi[4].classe = 'fatto'; }
  return { passi, attuale };
}
const riuscito = () => lavoro.codice === 0 || (lavoro.azione === 'verifica' && !!trova(/^Da guardare: \d/));
const adesso = () => Date.now() / 1000 + scarto;
let scarto = 0;

function paginaLavoro() {
  const def = LAVORI[lavoro.azione], parti = {};
  if (def.da) parti.viaggio = viaggio(def.da(lavoro.macchina), def.a(lavoro.macchina), true);
  parti.titolo = h('h1'); parti.sotto = h('p.guida'); parti.siti = h('div'); parti.domanda = h('div'); parti.esito = h('div.gruppo');
  parti.passi = h('ol.passi'); parti.registro = h('pre.registro', { tabindex: 0, 'aria-label': 'Dettagli tecnici' }); parti.fondo = h('.tasti');
  parti.scritte = 0; parti.chiesta = null; parti.finita = false; vista = parti;
  parti.riquadro = h('section.foglio.imbottito', {}, parti.passi);
  return [h('section.apertura', {}, parti.viaggio, h('.titolone', {}, parti.titolo, parti.sotto)), parti.siti, parti.domanda, parti.esito, parti.riquadro,
    h('details', {}, h('summary', {}, icona('avanti'), 'Dettagli tecnici'), parti.registro), parti.fondo];
}

function aggiornaLavoro() {
  const p = vista, def = LAVORI[lavoro.azione], { passi, attuale } = leggiPassi(), av = lavoro.avanzamento, chi = def.da ? '' : lavoro.macchina;
  // Il titolo e la scatola
  p.titolo.textContent = lavoro.fine ? titoloFinale() : lavoro.controllo ? 'Controllo della VPS nuova' : lavoro.programmata ? 'Copia programmata in corso' : lavoro.lascia_spenta ? 'Copia finale in corso' : def.titolo;
  p.sotto.textContent = lavoro.fine ? `${chi ? chi + ', durata' : 'Durata'} ${durata(lavoro.fine - lavoro.inizio)}.` : lavoro.fermato ? 'Mi sto fermando e rimetto tutto a posto.'
    : `${chi ? chi + ', in' : 'In'} corso da ${durata(adesso() - lavoro.inizio)}. ${stato.programma ? 'Puoi ridurre la finestra: il PC resta sveglio finché non finisce.' : 'Puoi chiudere questa pagina, ma non la finestra del terminale.'}`;
  const quota = Math.min(1, (av?.percento || 0) / 100), totale = passi.reduce((s, x) => s + x.peso, 0);
  const dove = lavoro.fine && riuscito() ? 1 : (passi.slice(0, attuale).reduce((s, x) => s + x.peso, 0) + passi[attuale].peso * quota) / totale;
  p.viaggio?.style.setProperty('--dove', dove); p.viaggio?.classList.toggle('in-corso', !lavoro.fine && !lavoro.domanda);
  document.title = lavoro.fine ? `${titoloFinale()} | MoveMyBox` : lavoro.domanda ? 'Serve una risposta | MoveMyBox' : `${Math.round(dove * 100)}% ${def.titolo}`;

  // I siti sono su o giù?
  const giu = lavoro.azione === 'salva' && ultima(/^Fermo i servizi$/), su = ultima(/^Servizi riaccesi$/);
  cambia(p.siti, lavoro.azione !== 'salva' || lavoro.fine ? '' : giu && !su ? 'giu' : 'su', chi => chi === 'giu' ? avviso('ambra', h('span', { 'data-orologio': giu.ora })) : avviso('', su ? 'I siti sono di nuovo accesi.' : 'I siti sono accesi e raggiungibili.'));
  const orologio = p.siti.querySelector('[data-orologio]');
  if (orologio) orologio.textContent = `I siti sono fermi da ${durata(adesso() - orologio.dataset.orologio)}. ${lavoro.lascia_spenta ? 'Se la copia è buona restano spenti, se qualcosa va storto ripartono da soli.' : 'Ripartono da soli appena finita la copia.'}`;

  // I passi
  const righe = passi.map((x, i) => {
    let testo = '';
    if (x.classe === 'ora' && av) testo = [av.percento != null && `${Math.floor(av.percento)}%`, av.totale && `${gb(av.fatti)} di ${gb(av.totale)}`, resto(av)].filter(Boolean).join(', ');
    return h('li.' + x.classe, x.classe === 'ora' ? { 'aria-current': 'step' } : {}, h('span.segno', {}, x.classe === 'fatto' ? icona('fatto') : x.classe === 'rotto' ? icona('no') : x.classe === 'attesa' ? String(i + 1) : ''),
      h('h3', {}, x.nome), h('span.durata', {}, x.da && !x.saltato ? durata((x.fine || adesso()) - x.da) : ''), testo && h('.corpo', {}, testo));
  });
  if (p.passi.children.length !== righe.length) p.passi.replaceChildren(...righe);
  else righe.forEach((r, i) => { if (p.passi.children[i].outerHTML !== r.outerHTML) p.passi.children[i].replaceWith(r); });

  // La domanda: si ridisegna solo se cambia, per non perdere ciò che si sta scrivendo
  const d = lavoro.domanda;
  if (p.chiesta !== (d?.n ?? null)) {
    p.chiesta = d?.n ?? null; p.domanda.replaceChildren(...(d ? [domanda(d)] : [])); p.domanda.hidden = !d;
    if (d) { $('#annunci').textContent = 'Serve una risposta'; p.domanda.querySelector('input, .primo')?.focus(); p.domanda.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }

  // Il registro
  const inFondo = p.registro.scrollHeight - p.registro.scrollTop - p.registro.clientHeight < 40;
  for (; p.scritte < lavoro.righe.length; p.scritte++) { const r = lavoro.righe[p.scritte]; p.registro.append(h(r.titolo ? 'b' : 'span', {}, r.testo + '\n')); }
  if (inFondo) p.registro.scrollTop = p.registro.scrollHeight;

  // La fine
  cambia(p.fondo, lavoro.fine ? 'fine' : lavoro.fermato || lavoro.domanda ? 'zitto' : 'corre', c => c === 'corre' ? tasto('Ferma', ferma) : c === 'fine' && !lavoro.trasloco && !PROSEGUI[lavoro.azione]?.() ? tasto('Torna all’inizio', chiudi, 'primo') : '');
  if (lavoro.fine && !p.finita) { p.finita = true; p.esito.replaceChildren(...esito()); $('#annunci').textContent = titoloFinale(); if (['verifica', 'accendi'].includes(lavoro.azione) && riuscito()) p.riquadro.hidden = true; }
  p.esito.hidden = !p.esito.children.length;
  if ($('#novita').hidden === !!lavoro.fine && nuova.stato === 'pronta') mostraNovita();
}
function cambia(dove, chiave, disegna) { if (dove.dataset.chiave !== chiave) { dove.dataset.chiave = chiave; dove.replaceChildren(...(chiave ? [disegna(chiave)] : [])); dove.hidden = !dove.childNodes.length; } }
function resto(av) {
  if (!av.percento || av.percento < 3 || av.percento >= 100 || av.secondi < 8) return '';
  const s = av.secondi * (100 - av.percento) / av.percento;
  return s < 60 ? 'manca meno di un minuto' : s < 5400 ? `mancano circa ${Math.round(s / 60)} minuti` : `mancano circa ${Math.round(s / 3600)} ore`;
}

function domanda(d) {
  const rispondi = testo => chiama('rispondi', { n: d.n, testo }).catch(mostraErrore);
  const annulla = tasto('Annulla', () => chiama('ferma', {}).catch(mostraErrore));
  const carta = (titolo, testo, corpo, si, { invia, pericolo } = {}) => h('form.foglio.imbottito.domanda.entra' + (pericolo ? '.pericolosa' : ''), { onsubmit: e => { e.preventDefault(); invia(); } }, h('h2', {}, titolo), testo && h('p.guida', {}, testo), ...[corpo].flat(), h('.tasti', {}, si, annulla));
  const campo = (nome, segreta) => h('input', { type: segreta ? 'password' : 'text', 'aria-label': nome, autocomplete: 'off', spellcheck: 'false' });

  if (d.tipo === 'si' && lavoro.lascia_spenta) return carta('I siti si fermeranno e resteranno spenti', 'Succede dopo la prima parte della copia. Se la copia non riesce ripartono da soli, altrimenti restano spenti finché non accendi la VPS nuova, o di nuovo questa.', [], invio('Sì, fai la copia finale', 'pericolo'), { pericolo: true, invia: () => rispondi('si') });
  if (d.tipo === 'si') return carta('I siti si fermeranno per qualche minuto', 'Succede solo alla fine, per copiare gli ultimi cambiamenti: mai più di 20 minuti, poi ripartono da soli. Scegli un momento tranquillo.', [], invio('Sì, salva tutto'), { invia: () => rispondi('si') });
  if (d.tipo === 'impronta') {
    const impronta = ultima(/SHA256:/)?.testo.match(/SHA256:\S+/)?.[0].replace(/\.$/, '');
    return carta('È la prima volta che questo PC si collega qui', `Se ${lavoro.macchina} è l’indirizzo giusto, continua: da ora in poi questa macchina sarà riconosciuta.`, impronta ? h('dl.dati', {}, h('dt', {}, 'Impronta'), h('dd', {}, h('code', {}, impronta))) : [], invio('È lei, continua'), { invia: () => rispondi('yes') });
  }
  if (d.tipo === 'indirizzo') {
    const atteso = lavoro.macchina.replace(/^.*@/, ''), scritto = campo('Indirizzo della macchina nuova'), via = invio('Cancella e ripristina', 'pericolo');
    via.disabled = true; scritto.addEventListener('input', () => { via.disabled = scritto.value.trim() !== atteso; });
    const disco = trova(/^Disco da riscrivere: /)?.testo.match(/^Disco da riscrivere: (.+), ora contiene «(.*)»/), copia = trova(/^Copia da rimettere: /)?.testo.replace(/^Copia da rimettere: /, '');
    return carta('Questo disco verrà cancellato', `Tutto ciò che contiene andrà perso. Per confermare scrivi qui sotto l’indirizzo ${atteso}.`,
      [h('dl.dati', {}, ...(disco ? [h('dt', {}, 'Disco'), h('dd', {}, disco[1]), h('dt', {}, 'Ora contiene'), h('dd', {}, disco[2])] : []), h('dt', {}, 'Copia'), h('dd', {}, copia || '')), scritto], via, { pericolo: true, invia: () => { if (!via.disabled) rispondi(atteso); } });
  }
  const testi = {
    sudo: ['Serve la password di sudo', `È la password del tuo utente su ${lavoro.macchina}. Va diretta alla VPS e qui non viene salvata.`],
    password: lavoro.azione === 'ripristina' ? ['Serve la password del Rescue System', 'È quella che hai scelto nel pannello Contabo quando hai avviato l’emergenza. Qui non viene salvata.'] : ['Serve la password della VPS', `È quella con cui ti colleghi a ${lavoro.macchina}. Qui non viene salvata.`],
    frase: ['Serve la frase della tua chiave SSH', 'È quella che protegge la chiave su questo PC. Qui non viene salvata.'],
    altro: ['La macchina chiede qualcosa', d.testo],
  }[d.tipo];
  const c = campo(testi[0], d.segreta);
  return carta(testi[0], testi[1], [d.di_nuovo && d.segreta ? avviso('rosso', 'La password non è giusta. Riprova.') : [], c].flat(), invio('Continua'), { invia: () => { if (c.value || !d.segreta) { rispondi(c.value); c.value = ''; } } });
}

function conseguenze() {
  const siti = lavoro.azione === 'salva' && ultima(/^Fermo i servizi$/) && !ultima(/^Servizi riaccesi$/);
  return { sposta: 'Le copie restano dove sono adesso. La prossima volta riprende da qui.', salva: siti ? 'Riaccendo subito i siti. La copia finale non sarà valida.' : 'Quello già scaricato resta e la prossima volta sarà più veloce.', ripristina: 'Se il disco è già stato cancellato, la VPS nuova non si avvia finché non rifai il ripristino.' }[lavoro.azione] || 'Puoi ricominciare quando vuoi.';
}
async function ferma() {
  if (await chiedi({ titolo: 'Fermare tutto?', testo: conseguenze(), si: 'Ferma', no: 'Continua', pericolo: true })) chiama('ferma', {}).catch(mostraErrore);
}

/* ---------- com’è andata ---------- */
function titoloFinale() {
  const cose = +(ultima(/^Da guardare: \d/)?.testo.match(/\d+/)?.[0] || 0);
  if (!riuscito()) return lavoro.fermato || trova(/ERRORE: annullato/) ? 'Fermato' : { salva: 'La copia non è riuscita', ripristina: 'Il ripristino non è riuscito', accendi: 'I servizi non si sono accesi', verifica: 'La verifica non è riuscita', sposta: 'Le copie sono rimaste dov’erano', autorizza: 'Il permesso non è stato dato', revoca: 'Il permesso è rimasto', controlla: 'Il controllo ha trovato un problema', prepara: 'La preparazione non è riuscita' }[lavoro.azione];
  return { sposta: 'Copie spostate', autorizza: 'Copie programmate attive', revoca: 'Permesso tolto', salva: lavoro.solo_caldo ? 'Prima parte copiata' : lavoro.lascia_spenta ? 'Copia finale pronta' : 'Copia pronta', ripristina: lavoro.controllo ? 'La macchina va bene' : 'VPS ripristinata', accendi: 'Servizi accesi', verifica: cose ? (cose === 1 ? 'Una cosa da guardare' : `${cose} cose da guardare`) : 'Tutto corrisponde', controlla: 'Le copie sono integre', prepara: 'Tutto pronto' }[lavoro.azione];
}
// Le azioni che finiscono con un passo successivo hanno già il loro pulsante.
const continua = () => h('.tasti', {}, tasto('Continua il trasloco', () => chiudi('trasloco'), 'primo'));
const PROSEGUI = { ripristina: () => riuscito(), accendi: () => riuscito() };

function esito() {
  const m = lavoro.macchina, attenzioni = lavoro.righe.filter(r => /^ATTENZIONE/.test(r.testo)).map(r => avviso('ambra', r.testo.replace(/^ATTENZIONE, (.)/, (_, c) => c.toUpperCase())));
  if (!riuscito()) return [avviso(lavoro.fermato ? 'ambra' : 'rosso', perche()), ...sitiDopo(), ...attenzioni, lavoro.trasloco && h('.tasti', {}, tasto('Torna al trasloco', () => chiudi('trasloco'), 'primo'))].filter(Boolean);
  if (lavoro.controllo) return [avviso('', 'Il disco basta e il sistema è quello giusto. Non ho cambiato nulla: la VPS di partenza è ancora accesa.'), continua()];
  if (lavoro.trasloco === 'indietro') return [avviso('', `${m} è di nuovo accesa, com’era al momento della copia finale. Se avevi già spostato i domini, riportali al suo indirizzo.`), ...attenzioni, continua()];
  if (lavoro.lascia_spenta) return [avviso('', 'La copia è stata riletta per intero ed è buona. I siti della VPS di partenza restano spenti, anche se si riavvia.'), ...attenzioni, lavoro.trasloco ? continua() : null].filter(Boolean);
  if (lavoro.trasloco === 'ripristina') return [...attenzioni, avviso('', 'Tutti i file sono al loro posto e sono stati riletti. Ora si riavvia dal pannello.'), continua()];
  if (lavoro.azione === 'sposta') return [avviso('', 'Le copie sono state rilette per intero nella cartella nuova, e da ora MoveMyBox usa quella. Quelle di prima ci sono ancora: quando vuoi liberare spazio, cancellale tu.')];
  if (lavoro.azione === 'autorizza') return [avviso('', `${stato.programmate ? cadenza(stato.programmate) + ', se il PC è acceso. ' : ''}La VPS accetta senza password solo il comando che fa la copia.`)];
  if (lavoro.azione === 'revoca') return [avviso('', 'Le copie programmate sono spente e sulla VPS non resta nulla.')];
  if (lavoro.azione === 'salva') {
    if (lavoro.solo_caldo) return [avviso('', 'I siti non si sono mai fermati. Per avere una copia da ripristinare serve ancora il salvataggio completo, che ora sarà più breve.')];
    const fermi = trova(/^Servizi spenti per \d+/)?.testo.match(/\d+/)[0], cont = trova(/^Container di nuovo su: /)?.testo.match(/\d+/)?.[0];
    return [avviso('', `I siti sono rimasti fermi ${durata(fermi)}${cont ? ` e tutti i ${cont} container sono ripartiti` : ''}. La copia è stata riletta per intero ed è buona.`), ...attenzioni];
  }
  if (lavoro.azione === 'prepara') return trova(/^Ho creato la chiave/) ? [avviso('ambra', 'Salva adesso la chiave nel gestore di password: senza, le copie non si aprono più. È nel file ', h('code', {}, stato.chiave.percorso), '.', h('.tasti', {}, apriFile('chiave', 'Apri la chiave')))] : [avviso('', 'Le copie e la chiave che avevi sono rimaste dove erano.')];
  if (lavoro.azione === 'ripristina') {
    const ip = m.replace(/^.*@/, ''), passo = (n, t, ...c) => h('li', {}, h('span.segno', {}, String(n)), h('h3', {}, t), h('.corpo', {}, h('p', {}, ...c)));
    return [...attenzioni, h('section.foglio.imbottito.modulo', {}, h('h2', {}, 'Cosa resta da fare'), h('ol.passi', {},
      passo(1, 'Riavviala normalmente', 'Dal pannello Contabo, uscendo dal Rescue System. Da qui in poi si entra con le chiavi e le password di prima.'),
      passo(2, 'Aggiorna i DNS', 'Fai puntare i tuoi domini a ', h('b', {}, ip), '.'),
      passo(3, 'Aggiorna SSH su questo PC', 'In ', h('code', {}, stato.config), ' cambia HostName in ', h('b', {}, ip), '. ', apriFile('config', 'Apri il file'))),
    h('.tasti', {}, tasto('Accendi i servizi', () => chiudi('accendi'), 'primo'), tasto('Più tardi', () => chiudi())))];
  }
  if (lavoro.azione === 'accendi') {
    const da = lavoro.righe.findIndex(r => /^Aspetto che i container/.test(r.testo));
    const voci = lavoro.righe.slice(da + 1).map(r => r.testo.match(/^([\w.-]+): (Up|Exited|Created|Restarting|Paused|Dead)\b(.*)$/)).filter(Boolean).map(([, nome, s, r]) =>
      s === 'Up' ? (/unhealthy/.test(r) ? ['nota', 'attenzione', nome, 'acceso ma non sano'] : /starting/.test(r) ? ['nota', 'nota', nome, 'si sta ancora avviando'] : ['', 'fatto', nome, 'acceso']) : ['spento', 'spento', nome, 'spento']);
    if (lavoro.trasloco) return [...attenzioni, elencoContainer(voci), continua()].filter(Boolean);
    return [...attenzioni, elencoContainer(voci),
      h('.tasti', {}, tasto('Verifica adesso', () => chiudi('verifica'), 'primo'), tasto('Torna all’inizio', () => chiudi()))].filter(Boolean);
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
  if (!trova(/^Fermo i servizi$/)) return [avviso('', 'I siti non si sono mai fermati.')];
  if (ultima(/^Servizi riaccesi$/) || trova(/i servizi di .* sono ripartiti/)) return [avviso('', 'I siti sono stati riaccesi.')];
  if (trova(/^Copia finale riuscita/)) return [avviso('ambra', 'La VPS di partenza sta riaccendendo i siti da sola: succede entro pochi minuti. Controlla che si aprano.')];
  return [avviso('ambra', 'I siti erano fermi e non ho visto la riaccensione. La VPS li riaccende da sola, di solito entro mezzo minuto e al più tardi dopo 22 minuti: controlla che si aprano.')];
}
function perche() {
  if (lavoro.fermato) return 'Hai fermato tu il lavoro.';
  const note = [[/MoveMyBox tiene spenti i servizi/, 'I servizi di questa VPS li tiene spenti MoveMyBox: accendila, poi rifai la copia.'], [/non ha ancora autorizzato/, 'Questa VPS non ha ancora dato il permesso. Apri «Copie programmate» e attivale di nuovo.'], [/Permission denied/, 'La macchina ha rifiutato l’accesso: la password o la chiave SSH non è quella giusta.'], [/REMOTE HOST IDENTIFICATION HAS CHANGED/, 'La macchina a questo indirizzo non è quella che questo PC conosceva. Se è normale, per esempio dopo una reinstallazione, togli la vecchia impronta con ssh-keygen -R e l’indirizzo.'],
    [/timed out|No route to host/, 'La macchina non risponde. Controlla che sia accesa e che l’indirizzo sia giusto.'], [/Connection refused/, 'La macchina è accesa ma non accetta ancora collegamenti. Aspetta un minuto e riprova.'], [/Could not resolve hostname/, 'Non trovo questa macchina: controlla come hai scritto il nome.'], [/incorrect password attempts|Maximum \d+ incorrect/, 'La password di sudo era sbagliata.']];
  const nota = note.find(([m]) => trova(m)); if (nota) return nota[1];
  if (lavoro.azione === 'salva' && trova(/ERRORE: salvataggio non riuscito/)) {
    const motivo = ultima(/: interrompo la copia finale/)?.testo.split(':')[0];
    return `${motivo ? motivo + '. ' : ''}Il salvataggio si è interrotto. Le copie buone già fatte restano valide.`;
  }
  const errore = ultima(/^ERRORE: /)?.testo.replace(/^ERRORE: (.)/, (_, c) => c.toUpperCase()) || lavoro.righe.at(-1)?.testo;
  return errore || 'Il comando si è fermato senza spiegazioni. Guarda i dettagli tecnici.';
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
  chiedi({ titolo: 'Non riesco a farlo', testo: e.message, si: 'Va bene', no: 'Chiudi' });
}
function scollegata(e) {
  vista = null; lavoro = null;
  if (stato?.programma) return PAGINA.replaceChildren(h('.titolone', {}, h('h1', {}, 'MoveMyBox si è chiuso'), h('p.guida', {}, 'Chiudi questa finestra e riapri il programma.')));
  PAGINA.replaceChildren(h('.titolone', {}, h('h1', {}, e instanceof Rifiutata ? 'Apri MoveMyBox dal terminale' : 'MoveMyBox è chiuso'),
    h('p.guida', {}, 'Questa pagina funziona solo mentre il programma è aperto. Nel terminale lancia:'), h('p', {}, h('code', {}, stato?.comando === null ? './movemybox interfaccia' : 'movemybox interfaccia'))));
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
$('.tema').append(...[['auto', 'Auto'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: 'tema', value: v, checked: (localStorage.getItem('tema') || 'auto') === v, onchange: () => { localStorage.setItem('tema', v); vesti(); } }), h('span', {}, t))));
sistema.addEventListener('change', vesti); vesti();

// La finestra del programma avvisa così, quando la si chiude con un lavoro in corso.
addEventListener('chiusura', async () => {
  if (!lavoro || lavoro.fine) return chiama('spegni', {}).catch(() => {});
  if (await chiedi({ titolo: 'Fermare tutto e chiudere?', testo: conseguenze(), si: 'Ferma e chiudi', no: 'Continua', pericolo: true })) chiama('spegni', {}).catch(mostraErrore);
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
