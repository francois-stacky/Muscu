// Indicateur de forme : 100 = niveau des premières séances, au rythme visé.
//
//   forme = 100 × niveau × (0,7 + 0,3 × régularité)
//
// Niveau : pour chaque exercice, meilleure série des 6 dernières semaines comparée à la première
// séance, puis moyenne géométrique. La fenêtre de 6 semaines évite qu'une semaine allégée compte
// comme une baisse. Un nouvel exercice démarre au niveau du moment, sans tirer la moyenne.
// Régularité : séances récentes, dont le poids s'efface en 4 semaines environ, rapportées au rythme visé.
const FENETRE = 42, OUBLI = 28;
const numeroJour = d => { const [a, m, j] = d.split('-').map(Number); return Math.round(Date.UTC(a, m - 1, j) / 864e5); };
const jourDepuis = n => new Date(n * 864e5).toISOString().slice(0, 10);

// Une série devient un nombre comparable d'une séance à l'autre.
function perfSerie(h, avecCharge) {
  // Répétitions gardées en réserve, d'après le ressenti. 8 par défaut : c'est la consigne du programme.
  const reserve = Math.min(4, 10 - (nb(h.ressenti) || 8));
  if (h.tours !== '') {
    const parTour = S.programmes.filter(l => l.format === 'amrap' && l.bloc === h.exercice && l.programme === h.programme).reduce((t, l) => t + nb(l.cible_min), 0) || 40;
    return nb(h.tours) + Math.min(.99, nb(h.reps) / parTour);
  }
  if (h.duree_s !== '') return nb(h.duree_s);
  // Séance recopiée d'un carnet sans répétitions : on suppose la cible basse du programme.
  const reps = h.reps !== '' ? nb(h.reps) : nb(S.programmes.find(l => l.exercice === h.exercice)?.cible_min);
  if (!reps) return 0;
  if (!avecCharge) return reps + reserve;
  return nb(h.charge_kg) * (1 + (reps + reserve) / 30); // formule d'Epley : charge maximale estimée
}

// horizon : nombre de jours à prolonger comme si aucune séance n'avait lieu d'ici là.
function calculerForme(aujourdhui = dateLocale(new Date()), horizon = 0) {
  const lignes = Object.values(S.hist).filter(h => /^\d{4}-\d\d-\d\d$/.test(h.date) && h.date <= aujourdhui);
  const jours = [...new Set(lignes.map(h => numeroJour(h.date)))].sort((a, b) => a - b);
  if (jours.length < 2) return null;
  const parExo = {};
  for (const h of lignes) (parExo[h.exercice] ??= []).push(h);
  const exos = Object.values(parExo).map(l => {
    const avecCharge = l.some(h => nb(h.charge_kg) > 0), m = {};
    for (const h of l) { const p = perfSerie(h, avecCharge), j = numeroJour(h.date); if (p > 0) m[j] = Math.max(m[j] || 0, p); }
    return { perfs: Object.entries(m).map(([j, p]) => [+j, p]).sort((a, b) => a[0] - b[0]) };
  }).filter(e => e.perfs.length);

  const objectif = OUBLI * (S.prefs.seances || 2) / 7, fin = numeroJour(aujourdhui), points = [];
  let niveau = 1;
  for (let j = jours[0]; j <= fin + horizon; j++) {
    const ratios = [], nouveaux = [];
    for (const e of exos) {
      const passees = e.perfs.filter(p => p[0] <= j);
      if (!passees.length) continue;
      if (!e.base) { nouveaux.push(e); continue; }
      const recentes = passees.filter(p => p[0] > j - FENETRE);
      ratios.push((recentes.length ? Math.max(...recentes.map(p => p[1])) : passees.at(-1)[1]) / e.base);
    }
    if (ratios.length) niveau = Math.exp(ratios.reduce((t, r) => t + Math.log(r), 0) / ratios.length);
    for (const e of nouveaux) e.base = e.perfs[0][1] / niveau;
    const regularite = Math.min(1, jours.filter(x => x <= j).reduce((t, x) => t + Math.exp((x - j) / OUBLI), 0) / objectif);
    points.push({ date: jourDepuis(j), v: Math.round(100 * niveau * (.7 + .3 * regularite)), niveau, regularite, recentes: jours.filter(x => x <= j && x > j - 28).length });
  }
  return { points, seances: jours.length, prevues: 4 * (S.prefs.seances || 2) };
}

// Onglet « Forme », lu par le widget : 90 jours passés et 90 jours à venir sans nouvelle séance,
// pour que le widget reste juste même si l'appli n'est pas ouverte. Que des entiers, lisibles dans toutes les langues.
const COL_FORME = ['jour', 'score', 'niveau_pct', 'seances_4_sem', 'objectif_4_sem', 'seances_total'], JOURS_FORME = 181;
function tableForme() {
  const f = calculerForme(undefined, 90), ent = d => +d.replaceAll('-', '');
  const l = f ? f.points.slice(-JOURS_FORME).map(p => [ent(p.date), p.v, Math.round(p.niveau * 100), p.recentes, f.prevues, f.seances]) : [];
  while (l.length < JOURS_FORME) l.push(COL_FORME.map(() => ''));
  return [COL_FORME, ...l];
}
