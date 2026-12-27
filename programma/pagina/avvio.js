'use strict';
// Si vede solo mentre il motore parte, o quando non può partire. Poi al suo posto
// arriva l'interfaccia vera, servita dal motore.
const { invoke } = window.__TAURI__.core;
const PAGINA = document.querySelector('#pagina');

const sistema = matchMedia('(prefers-color-scheme: dark)');
const vesti = () => { document.documentElement.dataset.tema = sistema.matches ? 'scuro' : 'chiaro'; };
sistema.addEventListener('change', vesti); vesti();

function h(nome, classe, ...figli) {
  const e = document.createElement(nome); if (classe) e.className = classe;
  e.append(...figli); return e;
}
function tasto(testo, fai, primo) {
  const b = h('button', 'tasto' + (primo ? ' primo' : ''), testo); b.type = 'button'; b.onclick = fai; return b;
}
function mostra(titolo, testi, ...tasti) {
  PAGINA.replaceChildren(h('div', 'titolone entra', h('h1', '', titolo), ...testi.map(t => typeof t === 'string' ? h('p', 'guida', t) : t)), h('div', 'tasti', ...tasti));
  PAGINA.querySelector('.primo')?.focus();
}
function attesa(titolo, testo) {
  const scatola = document.createElement('img'); scatola.src = 'icona.svg'; scatola.alt = '';
  PAGINA.replaceChildren(h('div', 'attesa-avvio', scatola, h('h1', '', titolo), h('p', '', testo)));
}

const riprova = primo => tasto('Riprova', avvia, primo);
const PROBLEMI = {
  wsl: () => mostra('Serve Ubuntu dentro Windows', ['MoveMyBox lavora con WSL, la parte di Windows che fa girare Linux. Su questo PC non c’è ancora, o non ha una distribuzione installata.',
    'La installa Windows: chiede il permesso, scarica Ubuntu e ti fa scegliere un nome e una password. Può chiederti di riavviare il PC. Poi riapri MoveMyBox.'],
    tasto('Installa Ubuntu', async () => { try { await invoke('installa_wsl'); } catch (e) { mostra('Ubuntu non è stato installato', [String(e)], riprova(true)); } }, true), riprova()),
  utente: () => mostra('Manca un ultimo passo di Ubuntu', ['Apri Ubuntu dal menu Start: la prima volta ti fa scegliere un nome e una password. Poi torna qui.'], riprova(true)),
  pezzi: cosa => mostra('Mancano alcuni programmi in Ubuntu', [`MoveMyBox ha bisogno di: ${cosa.split(' ').join(', ')}. Posso installarli io.`],
    tasto('Installa', async () => { attesa('Installo ciò che manca', 'Può volerci un minuto o due.'); try { await invoke('installa_pezzi'); avvia(); } catch (e) { mostra('L’installazione non è riuscita', [String(e)], riprova(true)); } }, true), riprova()),
  rete: porta => mostra('Windows non riesce a parlare con Ubuntu', [`Il motore è partito, ma da Windows non risponde sulla porta ${porta}. Di solito è un antivirus, un firewall o una VPN.`], riprova(true)),
  guasto: testo => mostra('MoveMyBox non è partito', [testo ? h('pre', 'registro', testo) : 'Non so dirti perché.'], riprova(true)),
};
async function avvia() {
  attesa('Apro MoveMyBox', 'Un momento.');
  const lento = setTimeout(() => attesa('Apro MoveMyBox', 'Sto avviando Ubuntu. La prima volta può volerci un minuto.'), 6000);
  try { await invoke('avvia'); } catch (e) { (PROBLEMI[e?.tipo] || PROBLEMI.guasto)(e?.testo ?? String(e)); } finally { clearTimeout(lento); }
}
if (location.hash === '#fermo') mostra('MoveMyBox si è fermato', ['Ubuntu è stato chiuso o si è riavviato. Se c’era un salvataggio con i siti fermi, la VPS li riaccende da sola.'], tasto('Riapri', avvia, true));
else avvia();
