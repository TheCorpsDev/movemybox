// Per le prove: da una frase inglese, anche solo un pezzo, a ciò che si legge a schermo nella lingua voluta.
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = (lingua, file = path.join(__dirname, '../interfaccia/pagina/lingue.js')) => {
  if (lingua !== 'it') return t => t;
  const { ITALIANO, MOTORE } = vm.runInNewContext(fs.readFileSync(file, 'utf8') + ';({ ITALIANO, MOTORE })', { navigator: { language: 'it' }, document: { documentElement: {} } });
  const voci = Object.entries({ ...MOTORE, ...ITALIANO }), fisso = s => s.split(/\{\d\}/).sort((a, b) => b.length - a.length)[0].trim();
  const modelli = voci.filter(([k]) => /\{\d\}/.test(k) && fisso(k).length > 3).map(([k, v]) => [new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+)')}$`), v]);
  const dice = t => {
    if (ITALIANO[t]) return ITALIANO[t];
    for (const [m, v] of modelli) { const x = t.match(m); if (x) return v.replace(/\{(\d)\}/g, (_, i) => ITALIANO[x[+i + 1]] || x[+i + 1]); }
    const intera = voci.find(([k]) => k.startsWith(t)) || voci.find(([k]) => k.includes(t)); if (!intera) throw new Error('frase sconosciuta: ' + t);
    return fisso(intera[1]);
  };
  return dice;
};
