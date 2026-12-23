// Vérifie le comportement de l'indicateur de forme. Lancer : node tests/forme.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = vm.createContext({ window: {}, localStorage: { getItem: () => null, setItem() {} } });
vm.runInContext(['programmes.js', 'donnees.js', 'forme.js'].map(lire).join('\n') + '\nthis.S=S;this.calculerForme=calculerForme;this.jourDepuis=jourDepuis;', ctx);
const { S, calculerForme, jourDepuis } = ctx, D = 20000;
let n = 0;
const serie = (j, exercice, charge_kg, reps, o = {}) => { const id = 's' + n++; S.hist[id] = { id, seance: 'j' + j, date: jourDepuis(D + j), heure: '', programme: 'Salle', exercice, serie: 1, charge_kg, reps, duree_s: '', tours: '', ressenti: 8, note: '', ...o }; };
const forme = j => calculerForme(jourDepuis(D + j)).points.at(-1);
const cas = (nom, f) => { S.hist = {}; f(); console.log('OK', nom); };
const regulier = (jusque, f) => { for (let j = 0; j <= jusque; j += 3.5) serie(Math.floor(j), ...f(j)); };

cas('rien avant deux séances', () => { serie(0, 'Squat', 40, 8); assert.equal(calculerForme(jourDepuis(D)), null); });
cas('rythme tenu, même niveau : proche de 100', () => { regulier(100, () => ['Squat', 40, 8]); assert(forme(100).v >= 99 && forme(100).v <= 100); });
cas('charges en hausse : la forme monte', () => { regulier(100, j => ['Squat', 40 + j / 10, 8]); assert(forme(100).v > 115); });
cas('même série plus facile : le niveau monte', () => { serie(0, 'Squat', 40, 8, { ressenti: 9 }); serie(7, 'Squat', 40, 8, { ressenti: 7 }); assert(forme(7).niveau > 1); });
cas('semaine allégée : pas de baisse', () => { regulier(70, () => ['Squat', 40, 8]); serie(73, 'Squat', 25, 8); assert.equal(forme(73).niveau, 1); });
cas('arrêt : la forme baisse puis se stabilise', () => { regulier(70, () => ['Squat', 40, 8]); const a = forme(70).v, b = forme(91).v, c = forme(250).v; assert(a > b && b > c && c >= 70); });
cas('nouvel exercice : pas de saut', () => { regulier(70, j => ['Squat', 40 + j / 5, 8]); const a = forme(70).niveau; serie(70, 'Fentes', 10, 10); assert(Math.abs(forme(70).niveau - a) < 1e-9); assert(Math.abs(forme(71).niveau - a) < 1e-9); });
cas('poids du corps, temps et AMRAP', () => {
  serie(0, 'Pompes', 0, 10); serie(7, 'Pompes', 0, 12); assert(forme(7).niveau > 1);
  S.hist = {}; serie(0, 'Gainage', '', '', { duree_s: 40 }); serie(7, 'Gainage', '', '', { duree_s: 60 }); assert(Math.abs(forme(7).niveau - 1.5) < 1e-9);
  S.hist = {}; const a = { programme: 'Maison', tours: 7 }; serie(0, 'AMRAP 20 min', '', '', a); serie(7, 'AMRAP 20 min', '', 20, a); assert(Math.abs(forme(7).niveau - 7.5 / 7) < 1e-9);
});
