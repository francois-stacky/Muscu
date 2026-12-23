// État local : tout est écrit sur le téléphone à chaque saisie.
const CLE = window.DEMO ? 'muscu-demo' : 'muscu';
let S = { programmes: null, suggestions: [], hist: {}, sales: {}, suppr: {}, seance: null, chrono: null, prefs: { son: true }, google: {} };
try { Object.assign(S, JSON.parse(localStorage.getItem(CLE)) || {}); } catch (e) {}

const enObjets = (cols, lignes) => lignes.map(l => Object.fromEntries(cols.map((c, i) => [c, l[i] ?? ''])));
if (!S.programmes) {
  S.programmes = enObjets(COL_PROGRAMMES, PROGRAMMES_DEPART);
  if (window.DEMO) {
    S.suggestions = DEMO.suggestions;
    for (const h of DEMO.historique) S.hist[h.id] = h;
  }
}

function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(S)); return true; }
  catch (e) { return false; }
}

const nb = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const deux = n => String(n).padStart(2, '0');
const dateLocale = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
const heureLocale = d => `${deux(d.getHours())}:${deux(d.getMinutes())}`;

const nomsProgrammes = () => [...new Set(S.programmes.map(l => l.programme))];

// Regroupe les lignes d'un programme en étapes : une étape = un écran.
function etapesDe(programme) {
  const etapes = [];
  const lignes = S.programmes.filter(l => l.programme === programme).sort((a, b) => nb(a.ordre) - nb(b.ordre));
  for (const l of lignes) {
    const f = ['circuit', 'amrap', 'info'].includes(l.format) ? l.format : 'series';
    const p = etapes.at(-1);
    if (p && (f === 'circuit' || f === 'amrap') && p.format === f && p.bloc === l.bloc) p.exos.push(l);
    else etapes.push({ format: f, bloc: String(l.bloc || l.exercice), exos: [l] });
  }
  return etapes;
}

// Séries de la dernière séance contenant cet exercice, hors séance en cours.
function derniere(exercice) {
  const r = Object.values(S.hist).filter(h => h.exercice === exercice && h.seance !== S.seance?.id);
  if (!r.length) return null;
  const cle = h => h.date + h.heure;
  const m = r.reduce((a, b) => cle(b) > cle(a) ? b : a);
  return r.filter(h => h.seance === m.seance).sort((a, b) => a.serie - b.serie);
}

const suggestion = (programme, exercice) =>
  S.suggestions.find(s => s.exercice === exercice && s.programme === programme) ||
  S.suggestions.find(s => s.exercice === exercice && !s.programme);

function valeursInitiales(exo, serie, precedente) {
  const d = derniere(exo.exercice), s = suggestion(S.seance?.programme, exo.exercice);
  const avant = d && (d.find(h => h.serie === serie) || d.at(-1));
  let c = avant ? nb(avant.charge_kg) : 0;
  if (s && s.charge_kg !== '') c = nb(s.charge_kg);
  if (precedente) c = precedente.c;
  return { c, r: nb(avant?.reps) || nb(exo.cible_min), d: nb(exo.cible_min) };
}

function creerSeance(programme) {
  const t = new Date();
  S.seance = {
    id: t.getTime().toString(36) + Math.random().toString(36).slice(2, 5),
    programme, date: dateLocale(t), heure: heureLocale(t), debut: t.getTime(), vu: t.getTime(), i: 0, etapes: etapesDe(programme)
  };
  for (const e of S.seance.etapes) {
    e.ressenti = ''; e.note = '';
    if (e.format === 'series') e.series = Array.from({ length: nb(e.exos[0].series) || 1 }, (_, i) => ({ ...valeursInitiales(e.exos[0], i + 1), fait: false }));
    if (e.format === 'circuit') { e.vals = e.exos.map(x => valeursInitiales(x, 1)); e.tours = []; }
    if (e.format === 'amrap') { e.tours = 0; e.plus = 0; }
  }
}

// Traduit une étape en lignes d'historique, puis ajoute, corrige ou retire ce qui a changé.
function lignesDe(se, e, i) {
  const L = [];
  const ligne = (k, exercice, serie, v) => L.push({
    id: `${se.id}-${i}-${k}-${serie}`, seance: se.id, date: se.date, heure: se.heure, programme: se.programme, exercice, serie,
    charge_kg: '', reps: '', duree_s: '', tours: '', ressenti: e.ressenti, note: L.length ? '' : e.note, ...v
  });
  const mesure = (x, v) => x.mesure === 'temps' ? { duree_s: v.d } : { charge_kg: x.mesure === 'reps' ? 0 : v.c, reps: v.r };
  if (e.format === 'series') e.series.forEach((v, n) => v.fait && ligne(0, e.exos[0].exercice, n + 1, mesure(e.exos[0], v)));
  if (e.format === 'circuit') e.exos.forEach((x, k) => e.tours.forEach((t, n) => ligne(k, x.exercice, n + 1, mesure(x, t[k]))));
  if (e.format === 'amrap' && (e.tours || e.plus)) ligne(0, e.bloc, 1, { tours: e.tours, reps: e.plus });
  return L;
}

function enregistrer() {
  const se = S.seance;
  if (!se) return;
  se.vu = Date.now();
  const lignes = se.etapes.flatMap((e, i) => lignesDe(se, e, i));
  const ids = new Set(lignes.map(l => l.id));
  for (const l of lignes) {
    delete S.suppr[l.id];
    if (JSON.stringify(S.hist[l.id]) !== JSON.stringify(l)) { S.hist[l.id] = l; S.sales[l.id] = 1; }
  }
  for (const id in S.hist) if (S.hist[id].seance === se.id && !ids.has(id)) { delete S.hist[id]; delete S.sales[id]; S.suppr[id] = 1; }
  if (!sauver()) annoncer('Mémoire du téléphone pleine : la saisie n’est pas enregistrée.');
  Synchro.bientot();
}
