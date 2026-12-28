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

const riprova = primo => tasto('Try again', avvia, primo);
const PROBLEMI = {
  wsl: () => mostra('Ubuntu is needed inside Windows', ['MoveMyBox works with WSL, the part of Windows that runs Linux. This PC does not have it yet, or has no distribution installed.',
    'Windows installs it: it asks for permission, downloads Ubuntu and has you choose a name and a password. It may ask you to restart the PC. Then open MoveMyBox again.'],
    tasto('Install Ubuntu', async () => { try { await invoke('installa_wsl'); } catch (e) { mostra('Ubuntu was not installed', [String(e)], riprova(true)); } }, true), riprova()),
  utente: () => mostra('One last Ubuntu step is missing', ['Open Ubuntu from the Start menu: the first time, it has you choose a name and a password. Then come back here.'], riprova(true)),
  pezzi: cosa => mostra('Some programs are missing in Ubuntu', [`MoveMyBox needs: ${cosa.split(' ').join(', ')}. It can install them for you.`],
    tasto('Install', async () => { attesa('Installing what is missing', 'It may take a minute or two.'); try { await invoke('installa_pezzi'); avvia(); } catch (e) { mostra('The installation failed', [String(e)], riprova(true)); } }, true), riprova()),
  rete: porta => mostra('Windows cannot talk to Ubuntu', [`The engine started, but from Windows it does not respond on port ${porta}. The cause is usually an antivirus, a firewall or a VPN.`], riprova(true)),
  guasto: testo => mostra('MoveMyBox did not start', [testo ? h('pre', 'registro', testo) : 'The reason is unknown.'], riprova(true)),
};
async function avvia() {
  attesa('Opening MoveMyBox', 'One moment.');
  const lento = setTimeout(() => attesa('Opening MoveMyBox', 'Starting Ubuntu. The first time it can take a minute.'), 6000);
  try { await invoke('avvia'); } catch (e) { (PROBLEMI[e?.tipo] || PROBLEMI.guasto)(e?.testo ?? String(e)); } finally { clearTimeout(lento); }
}
if (location.hash === '#fermo') mostra('MoveMyBox has stopped', ['Ubuntu was closed or restarted. If a save was running with the sites down, the VPS starts them again by itself.'], tasto('Open again', avvia, true));
else avvia();
