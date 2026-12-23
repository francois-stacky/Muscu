const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fr = n => nb(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const mmss = s => `${Math.floor(s / 60)}:${deux(Math.floor(s % 60))}`;
const jour = (d, o = { day: 'numeric', month: 'short' }) => { const [a, m, j] = String(d).split('-').map(Number); return a && m && j ? new Date(a, m - 1, j).toLocaleDateString('fr-FR', o) : ''; };
const charge = c => nb(c) ? fr(c) + ' kg' : 'poids du corps';

function annoncer(t) { const a = $('#annonce'); a.textContent = t; clearTimeout(a.m); a.m = setTimeout(() => a.textContent = '', 5000); }

/* ---------- Chrono : basé sur l'heure de fin, donc juste même après une mise en veille ---------- */
let audio, verrou;
function reveillerSon() {
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {}
}
function bip(f = 880, duree = .18, quand = 0) {
  if (!S.prefs.son || !audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + quand;
  o.frequency.value = f; g.gain.setValueAtTime(.4, t); g.gain.exponentialRampToValueAtTime(.001, t + duree);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + duree);
}
async function garderEcran() {
  if (!S.seance || document.hidden || verrou) return;
  try { verrou = await navigator.wakeLock.request('screen'); verrou.addEventListener('release', () => verrou = null); } catch (e) {}
}
function lancerChrono(type, duree, libelle, cible) {
  S.chrono = { type, duree, libelle, cible, fin: Date.now() + duree * 1000 }; sauver(); dessinerChrono();
}
const reste = () => S.chrono ? Math.max(0, (S.chrono.pause ?? S.chrono.fin - Date.now()) / 1000) : 0;
function arreterChrono(fini) {
  const c = S.chrono; S.chrono = null;
  if (c?.type === 'effort') {
    const e = S.seance?.etapes[c.cible.i], d = fini ? c.duree : Math.round(c.duree - Math.max(0, (c.fin - Date.now()) / 1000));
    if (e && d > 0) {
      if (e.format === 'series') { Object.assign(e.series[c.cible.n], { d, fait: true }); enregistrer(); suiteSerie(e); }
      else e.vals[c.cible.n].d = d;
    }
    dessiner();
  }
  sauver(); dessinerChrono();
}
let dernierBip = 0;
function battre() {
  const c = S.chrono;
  if (!c || c.pause != null) return;
  const r = reste();
  const s = Math.ceil(r);
  if (s <= 3 && s > 0 && s !== dernierBip) bip(620, .1);
  dernierBip = s;
  document.querySelectorAll('[data-t]').forEach(x => x.textContent = mmss(s));
  const j = $('#jauge'); if (j) j.style.transform = `scaleX(${r / c.duree})`;
  if (r <= 0) {
    if (Date.now() - c.fin < 5000) { bip(990, .25); bip(990, .25, .3); bip(1320, .5, .6); try { navigator.vibrate?.([300, 120, 300]); } catch (e) {} }
    annoncer({ repos: 'Repos terminé, série suivante', effort: 'Temps atteint', amrap: 'Temps écoulé. Note les répétitions du tour en cours.' }[c.type] || 'Temps écoulé');
    arreterChrono(true); if (c.type === 'amrap' || c.type === 'info') dessiner();
  }
}
setInterval(battre, 200);
function dessinerChrono() {
  const c = S.chrono, z = $('#chrono');
  z.hidden = !c || c.type === 'amrap' || c.type === 'info';
  if (z.hidden) { z.innerHTML = ''; return; }
  z.innerHTML = `<i id="jauge"></i><span>${esc(c.libelle)}</span><b data-t>${mmss(Math.ceil(reste()))}</b>
    ${c.type === 'repos' ? '<button data-a="ajuster" data-v="-15">−15</button><button data-a="ajuster" data-v="15">+15</button><button data-a="stop">Passer</button>' : '<button data-a="stop">Arrêter</button>'}`;
}

/* ---------- Accueil ---------- */
const BARRE = `<svg class="barre" viewBox="0 0 400 120" aria-hidden="true"><path d="M0 60h400" stroke="#c9d3ea" stroke-width="7"/>
${[[62, 108, '#d81e2c', 22], [86, 96, '#ffc91f', 18], [106, 74, '#fff', 14], [294, 108, '#d81e2c', 22, 1], [276, 96, '#ffc91f', 18, 1], [260, 74, '#fff', 14, 1]].map(([x, h, c, l]) => `<rect x="${x + (x > 200 ? 22 : 0)}" y="${60 - h / 2}" width="${l}" height="${h}" rx="4" fill="${c}"/>`).join('')}
<path d="M122 60h12M266 60h12" stroke="#c9d3ea" stroke-width="18"/></svg>`;

function dernierPassage(p) {
  const d = Object.values(S.hist).filter(h => h.programme === p && h.seance !== S.seance?.id).map(h => h.date).sort().at(-1);
  if (!d) return 'Pas encore faite';
  const [a, m, j] = d.split('-').map(Number), t = new Date(), n = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(a, m - 1, j)) / 864e5);
  return n <= 0 ? 'Faite aujourd’hui' : n === 1 ? 'Faite hier' : `Il y a ${n} jours`;
}
function resumeProgramme(p) {
  const e = etapesDe(p).filter(x => x.format !== 'info');
  return e.map(x => x.format === 'amrap' ? `${x.bloc} : ${x.exos.map(y => y.exercice.toLowerCase()).join(', ')}` : x.bloc).join(' · ');
}
function vueAccueil() {
  const se = S.seance;
  return `<header class="champ"><h1>${se ? 'Séance en cours' : 'On soulève quoi ?'}</h1>${BARRE}</header>
  <section class="page">
  ${se ? `<button class="prog encours" data-a="reprendre"><b>Reprendre : ${esc(se.programme)}</b><span>Commencée à ${esc(se.heure)}</span></button>` : ''}
  ${nomsProgrammes().map(p => `<button class="prog" data-a="demarrer" data-v="${esc(p)}"${se ? ' disabled' : ''}><b>${esc(p)}</b><em>${dernierPassage(p)}</em><span>${esc(resumeProgramme(p))}</span></button>`).join('')}
  <p class="etat" id="etat">${esc(Synchro.etat())}</p></section>`;
}

/* ---------- Séance ---------- */
const cible = x => {
  const v = nb(x.cible_min) === nb(x.cible_max) || !nb(x.cible_max) ? nb(x.cible_min) : `${nb(x.cible_min)} à ${nb(x.cible_max)}`;
  return x.mesure === 'temps' ? v + ' s' : v + ' rép.';
};
const court = (x, v) => x.mesure === 'temps' ? `${fr(v.d)} s` : (x.mesure !== 'reps' && v.c ? fr(v.c) : '') + '×' + fr(v.r);

function rappel(x) {
  const d = derniere(x.exercice), s = suggestion(S.seance.programme, x.exercice);
  let t = '';
  if (d) {
    const groupes = [];
    for (const h of d) { const c = h.duree_s !== '' ? '' : charge(h.charge_kg), v = h.duree_s !== '' ? h.duree_s + ' s' : h.reps, g = groupes.at(-1); g && g.c === c ? g.v.push(v) : groupes.push({ c, v: [v] }); }
    const detail = groupes.map(g => [g.c, g.v.filter(v => v !== '').join(', ')].filter(Boolean).join(' × ')).join(' puis ');
    t = `<p class="avant">Dernière fois, ${jour(d[0].date)} : <b>${esc(detail)}</b>${d[0].ressenti ? `, ressenti ${esc(d[0].ressenti)}` : ''}</p>`;
  }
  if (s) {
    const verbe = { augmenter: '↑ Augmente', garder: '= Garde', baisser: '↓ Baisse' }[s.action] || esc(s.action);
    t += `<p class="sugg"><b>${verbe}${s.charge_kg !== '' ? ` : ${fr(s.charge_kg)} kg` : ''}</b> ${esc(s.commentaire)}</p>`;
  }
  return t;
}
const pas = (nom, chemin, v, p, unite) => `<div class="pas"><label for="${chemin}">${nom}</label>
  <button data-a="pas" data-c="${chemin}" data-v="${-p}" aria-label="${nom} : moins ${fr(p)}">−</button>
  <span><input id="${chemin}" data-c="${chemin}" inputmode="decimal" autocomplete="off" value="${String(v).replace('.', ',')}"><small>${unite}</small></span>
  <button data-a="pas" data-c="${chemin}" data-v="${p}" aria-label="${nom} : plus ${fr(p)}">+</button></div>`;

function reglages(x, base, v) {
  if (x.mesure === 'temps') return pas('Durée', base + '.d', v.d, 5, 's');
  return (x.mesure === 'reps' ? '' : pas('Charge', base + '.c', v.c, nb(x.pas_kg) || 2.5, 'kg')) + pas('Répétitions', base + '.r', v.r, 1, '');
}
const ressenti = e => `<fieldset class="ressenti"><legend>Ressenti <small>1 facile, 10 à bout</small></legend>
  ${Array.from({ length: 10 }, (_, i) => `<button data-a="ressenti" data-v="${i + 1}" aria-pressed="${e.ressenti === i + 1}">${i + 1}</button>`).join('')}</fieldset>
  <label class="note">Remarque<textarea id="note" rows="2" placeholder="Douleur, machine utilisée, forme du jour…">${esc(e.note)}</textarea></label>`;

function etapeSeries(e, i) {
  const x = e.exos[0];
  if (e.choix == null) e.choix = e.series.findIndex(s => !s.fait);
  const n = e.choix, v = e.series[n];
  return `<h1>${esc(x.exercice)}</h1><p class="cible">${e.series.length} × ${cible(x)}${nb(x.repos_s) ? ` · repos ${mmss(nb(x.repos_s))}` : ''}</p>
  ${x.consigne ? `<p class="consigne">${esc(x.consigne)}</p>` : ''}${rappel(x)}
  <div class="series">${e.series.map((s, k) => `<button data-a="choisir" data-v="${k}" class="${s.fait ? 'fait' : ''}" ${k === n ? 'aria-current="true"' : ''}><small>Série ${k + 1}</small>${s.fait ? court(x, s) : '–'}</button>`).join('')}
  <button data-a="plusSerie" class="ajout" aria-label="Ajouter une série">+</button></div>
  ${v ? `<div class="saisie">${reglages(x, `series.${n}`, v)}
    ${x.mesure === 'temps' && !v.fait ? `<button class="fort" data-a="effort" data-v="${n}">Lancer le chrono</button>` : ''}
    <button class="${x.mesure === 'temps' && !v.fait ? 'doux' : 'fort'}" data-a="${v.fait ? 'refermer' : 'fait'}">${v.fait ? 'Série corrigée' : `Série ${n + 1} faite`}</button>
    ${v.fait ? '<button class="doux" data-a="annulerSerie">Marquer comme non faite</button>' : ''}
    ${e.series.length > 1 && !v.fait ? '<button class="doux" data-a="moinsSerie">Retirer cette série</button>' : ''}</div>`
    : '<p class="bravo">Toutes les séries sont faites.</p>'}
  ${ressenti(e)}`;
}
function etapeCircuit(e) {
  const total = nb(e.exos[0].series) || 1, n = e.tours.length;
  return `<h1>${esc(e.bloc)}</h1><p class="cible">${total} tours, peu de repos</p>
  <div class="tours">${Array.from({ length: Math.max(total, n) }, (_, k) => `<i class="${k < n ? 'fait' : ''}">${k + 1}</i>`).join('')}</div>
  ${e.exos.map((x, k) => `<div class="exo"><h2>${esc(x.exercice)}</h2><p>${cible(x)}${x.consigne ? ` · ${esc(x.consigne)}` : ''}</p>${rappel(x)}${reglages(x, `vals.${k}`, e.vals[k])}
    ${x.mesure === 'temps' ? `<button class="doux" data-a="effort" data-v="${k}">Lancer le chrono</button>` : ''}</div>`).join('')}
  <button class="fort" data-a="tour">Tour ${n + 1} fait</button>
  ${n ? '<button class="doux" data-a="moinsTour">Annuler le dernier tour</button>' : ''}${ressenti(e)}`;
}
function etapeAmrap(e, i) {
  const c = S.chrono?.type === 'amrap' && S.chrono.cible.i === i ? S.chrono : null, min = nb(e.exos[0].minutes) || 20;
  const d = derniere(e.bloc)?.[0], s = suggestion(S.seance.programme, e.bloc);
  return `<h1>${esc(e.bloc)}</h1><p class="cible">Autant de tours que possible</p>
  ${d ? `<p class="avant">Dernière fois, ${jour(d.date)} : <b>${esc(d.tours)} tours${d.reps ? ` + ${esc(d.reps)} rép.` : ''}</b>${d.ressenti ? `, ressenti ${esc(d.ressenti)}` : ''}</p>` : ''}
  ${s ? `<p class="sugg">${esc(s.commentaire)}</p>` : ''}
  <div class="horloge"><b data-t>${c ? mmss(Math.ceil(reste())) : mmss(min * 60)}</b>
  ${c ? `<button data-a="pause">${c.pause != null ? 'Reprendre' : 'Pause'}</button><button data-a="stop">Arrêter</button>` : `<button data-a="amrap" data-v="${min * 60}">Démarrer</button>`}</div>
  <ul class="liste">${e.exos.map(x => `<li><b>${nb(x.cible_min)}${x.mesure === 'temps' ? ' s' : ''}</b><span>${esc(x.exercice)}${x.consigne ? `<small>${esc(x.consigne)}</small>` : ''}</span></li>`).join('')}</ul>
  <button class="fort compteur" data-a="tourAmrap"><b>${e.tours}</b> ${e.tours > 1 ? 'tours' : 'tour'} · toucher à chaque tour fini</button>
  ${e.tours ? '<button class="doux" data-a="moinsTourAmrap">Retirer un tour</button>' : ''}
  <div class="saisie">${pas('Répétitions en plus', 'plus', e.plus, 1, '')}</div>${ressenti(e)}`;
}
function etapeInfo(e, i) {
  const x = e.exos[0], c = S.chrono?.type === 'info' && S.chrono.cible.i === i;
  return `<h1>${esc(x.exercice)}</h1><p class="consigne grande">${esc(x.consigne)}</p>
  ${nb(x.minutes) ? `<div class="horloge"><b data-t>${mmss(c ? Math.ceil(reste()) : nb(x.minutes) * 60)}</b>${c ? '<button data-a="stop">Arrêter</button>' : `<button data-a="info" data-v="${nb(x.minutes) * 60}">Démarrer</button>`}</div>` : ''}`;
}
const faite = e => e.format === 'series' ? e.series.every(s => s.fait) : e.format === 'circuit' ? e.tours.length >= (nb(e.exos[0].series) || 1) : e.format === 'amrap' ? e.tours > 0 : e.vue;
function vueSeance() {
  const se = S.seance;
  if (!se) { location.hash = 'accueil'; return ''; }
  const i = se.i, e = se.etapes[i], tete = `<header class="tete"><button data-a="aller" data-v="accueil" aria-label="Retour à l’accueil">‹</button><b>${esc(se.programme)}</b>
  <div class="fil">${se.etapes.map((x, k) => `<button data-a="etape" data-v="${k}" class="${faite(x) ? 'fait' : ''}" ${k === i ? 'aria-current="step"' : ''} aria-label="${esc(x.bloc)}"></button>`).join('')}</div></header>`;
  if (!e) {
    const lignes = Object.values(S.hist).filter(h => h.seance === se.id), noms = [...new Set(lignes.map(h => h.exercice))];
    return `${tete}<section class="page"><h1>Bilan</h1><p class="cible">${Math.max(1, Math.round((Date.now() - se.debut) / 6e4))} min</p>
    ${noms.length ? `<ul class="bilan">${noms.map(n => { const l = lignes.filter(h => h.exercice === n), h = l[0]; return `<li><b>${esc(n)}</b><span>${h.tours !== '' ? `${h.tours} tours${h.reps ? ` + ${h.reps}` : ''}` : l.map(x => x.duree_s !== '' ? x.duree_s + ' s' : (nb(x.charge_kg) ? fr(x.charge_kg) + ' × ' : '') + x.reps).join(' · ')}</span></li>`; }).join('')}</ul>` : '<p>Aucune série notée : cette séance ne sera pas gardée.</p>'}
    <button class="fort" data-a="terminer">Terminer la séance</button><button class="doux" data-a="etape" data-v="${se.etapes.length - 1}">Revenir aux exercices</button></section>`;
  }
  const corps = { series: etapeSeries, circuit: etapeCircuit, amrap: etapeAmrap, info: etapeInfo }[e.format](e, i);
  return `${tete}<section class="page">${corps}
  <div class="pied"><button data-a="etape" data-v="${i - 1}"${i ? '' : ' disabled'}>Précédent</button><button data-a="etape" data-v="${i + 1}">${i + 1 < se.etapes.length ? esc(se.etapes[i + 1].bloc) + ' ›' : 'Bilan ›'}</button></div></section>`;
}
function suiteSerie(e) { e.choix = e.series.findIndex(s => !s.fait); }

/* ---------- Progrès ---------- */
let exoChoisi = '';
function pointsDe(exo) {
  const par = {};
  for (const h of Object.values(S.hist)) if (h.exercice === exo) (par[h.seance] ??= []).push(h);
  const l = Object.values(par).map(a => a.sort((x, y) => x.serie - y.serie)).sort((a, b) => (a[0].date + a[0].heure).localeCompare(b[0].date + b[0].heure));
  const max = (a, c) => Math.max(...a.map(h => nb(h[c]))), a = l.some(x => max(x, 'tours')) ? ['tours', 'Tours complets', ''] : l.some(x => max(x, 'duree_s')) ? ['duree_s', 'Durée la plus longue', ' s'] : l.some(x => max(x, 'charge_kg')) ? ['charge_kg', 'Charge maximale', ' kg'] : ['reps', 'Répétitions, meilleure série', ''];
  return { titre: a[1], unite: a[2], pts: l.map(x => ({ date: x[0].date, v: max(x, a[0]), series: x })) };
}
function blocForme() {
  const f = calculerForme();
  if (!f) return '<h2>Forme générale</h2><p class="consigne">Ton score apparaîtra après deux séances.</p>';
  const d = f.points.at(-1), avant = f.points.at(-31), n = Math.round((d.niveau - 1) * 100), e = avant && d.v - avant.v;
  return `<h2>Forme générale</h2><div class="forme"><b>${d.v}</b><p>${avant ? (e ? `${e > 0 ? '+' : '−'}${Math.abs(e)} point${Math.abs(e) > 1 ? 's' : ''} en 30 jours` : 'Stable sur 30 jours') : 'Première mesure'}${f.seances < 6 ? '<small>Provisoire : encore peu de séances</small>' : ''}</p></div>
  <div id="courbeForme" class="courbe"></div>
  <dl><div><dt>Niveau</dt><dd>${n ? `${n > 0 ? '+' : '−'}${Math.abs(n)} % depuis tes débuts` : 'Comme à tes débuts'}</dd></div><div><dt>Régularité</dt><dd>${d.recentes} séance${d.recentes > 1 ? 's' : ''} sur ${f.prevues} en 4 semaines</dd></div></dl>
  <details><summary>Comment c’est calculé</summary><p>100 correspond à ton niveau de départ en tenant ton rythme de séances. Le niveau compare tes meilleures séries des 6 dernières semaines à tes premières, en tenant compte de la charge, des répétitions et du ressenti. La régularité compte pour 30 % : le score baisse quand tu t’arrêtes. Tes courses ne sont pas prises en compte. C’est un repère d’entraînement, pas une mesure médicale.</p></details>`;
}
function vueProgres() {
  const noms = [...new Set(Object.values(S.hist).map(h => h.exercice))].sort((a, b) => a.localeCompare(b, 'fr'));
  if (!noms.includes(exoChoisi)) exoChoisi = noms[0] || '';
  if (!noms.length) return '<section class="page"><h1>Progrès</h1><p>Ta courbe apparaîtra ici après ta première séance.</p></section>';
  const p = pointsDe(exoChoisi);
  return `<section class="page"><h1>Progrès</h1>${blocForme()}
  <h2>Par exercice</h2><label class="choix">Exercice<select id="exo">${noms.map(n => `<option${n === exoChoisi ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
  <h3>${p.titre}</h3><div id="courbe" class="courbe"></div>
  <table><thead><tr><th>Date</th><th>Séries</th><th>Ressenti</th></tr></thead><tbody>${[...p.pts].reverse().map(x => `<tr><td>${jour(x.date)}</td><td>${x.series.map(h => h.tours !== '' ? `${esc(h.tours)} tours${h.reps ? ` + ${esc(h.reps)}` : ''}` : h.duree_s !== '' ? `${esc(h.duree_s)} s` : `${nb(h.charge_kg) ? fr(h.charge_kg) + ' kg' : ''}${h.reps !== '' ? (nb(h.charge_kg) ? ' × ' : '') + esc(h.reps) : ''}`).join('<br>')}${x.series.map(h => h.note).filter(Boolean).map(n => `<small>${esc(n)}</small>`).join('')}</td><td>${esc(x.series[0].ressenti || '–')}</td></tr>`).join('')}</tbody></table></section>`;
}
function dessinerCourbes() {
  const p = $('#courbe'); if (!p) return;
  const e = pointsDe(exoChoisi); tracer(p, e.pts, e.unite, `${e.titre}, ${exoChoisi}`, true);
  const f = $('#courbeForme'); if (f) tracer(f, calculerForme().points, '', 'Forme générale', false);
}
function tracer(z, pts, unite, titre, marques) {
  const L = z.clientWidth, H = 220, g = 40, d = 56, h = 24, b = 28;
  const vs = pts.map(p => p.v), t0 = pts.map(p => Date.parse(p.date));
  let mi = Math.min(...vs), ma = Math.max(...vs);
  const p10 = 10 ** Math.floor(Math.log10(Math.max(ma - mi, ma * .2, 1))), q = [1, 2, 5, 10].map(k => k * p10 / 2).find(k => (ma - mi || 1) / k <= 4) || p10;
  mi = Math.max(0, Math.floor(mi / q) * q - q); ma = Math.ceil(ma / q) * q + (mi === ma ? q : 0);
  const e = t0.at(-1) - t0[0], X = i => pts.length < 2 ? (g + L - d) / 2 : g + (e ? (t0[i] - t0[0]) / e : i / (pts.length - 1)) * (L - g - d), Y = v => H - b - (v - mi) / (ma - mi) * (H - b - h);
  let s = '';
  for (let v = mi; v <= ma + 1e-9; v += q) s += `<path class="grille" d="M${g} ${Y(v)}H${L - d}"/><text x="${g - 8}" y="${Y(v) + 4}" text-anchor="end">${fr(v)}</text>`;
  s += `<path class="ligne" d="M${pts.map((p, i) => `${X(i)} ${Y(p.v)}`).join('L')}"/>` + pts.map((p, i) => !marques && i < pts.length - 1 ? '' : `<circle cx="${X(i)}" cy="${Y(p.v)}" r="5"/>`).join('');
  s += `<text class="fin" x="${X(pts.length - 1) + 9}" y="${Y(vs.at(-1)) + 5}">${fr(vs.at(-1))}${unite}</text>`;
  s += `<text x="${X(0)}" y="${H - 6}" text-anchor="${pts.length < 2 ? 'middle' : 'start'}">${jour(pts[0].date)}</text>` + (pts.length > 1 ? `<text x="${X(pts.length - 1)}" y="${H - 6}" text-anchor="end">${jour(pts.at(-1).date)}</text>` : '');
  z.innerHTML = `<svg width="${L}" height="${H}" role="img" aria-label="${esc(titre)} : ${(marques ? pts : [pts[0], pts.at(-1)]).map(p => `${jour(p.date)} ${fr(p.v)}${unite}`).join(', ')}">${s}<path class="mire"/></svg><p class="bulle" hidden></p>`;
  const viser = ev => {
    const x = ev.clientX - z.getBoundingClientRect().left, i = pts.reduce((m, _, k) => Math.abs(X(k) - x) < Math.abs(X(m) - x) ? k : m, 0), u = z.querySelector('.bulle');
    z.querySelector('.mire').setAttribute('d', `M${X(i)} ${h - 10}V${H - b}`); u.hidden = false; u.innerHTML = `<b>${fr(vs[i])}${unite}</b> ${jour(pts[i].date)}`;
    u.style.left = Math.min(Math.max(X(i), 50), L - 60) + 'px';
  };
  z.onpointerdown = z.onpointermove = viser; z.onpointerleave = () => { z.querySelector('.bulle').hidden = true; z.querySelector('.mire').removeAttribute('d'); };
}

/* ---------- Réglages ---------- */
let installer;
function vueReglages() {
  const lie = Synchro.lie();
  return `<section class="page"><h1>Réglages</h1>
  <h2>Google Sheet</h2><p id="etat">${esc(Synchro.etat())}</p>
  ${!Synchro.configure() ? `<p class="consigne">${window.DEMO ? 'La synchronisation n’est pas active dans cette version d’essai.' : 'La connexion Google reste à configurer. Tes séances sont gardées sur ce téléphone.'}</p>`
    : lie ? `<button class="fort" data-a="google">Synchroniser maintenant</button>${S.google.sheet ? `<a class="doux" target="_blank" rel="noopener" href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(S.google.sheet)}">Ouvrir mon Google Sheet</a>` : ''}<button class="doux" data-a="delier">Déconnecter ce téléphone</button>`
    : '<p class="consigne">L’appli crée un classeur « Muscu » dans ton Drive et ne voit aucun autre fichier.</p><button class="fort" data-a="google">Se connecter à Google</button>'}
  <h2>Objectif</h2><label class="choix">Séances de musculation par semaine<select id="objectif">${[1, 2, 3, 4, 5, 6].map(n => `<option${n === (S.prefs.seances || 2) ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
  <h2>Chrono</h2><label class="case"><input type="checkbox" id="son" ${S.prefs.son ? 'checked' : ''}>Bip à la fin du chrono</label>
  ${installer ? '<h2>Installation</h2><button class="fort" data-a="installer">Installer l’appli</button>' : ''}</section>`;
}

/* ---------- Rendu et actions ---------- */
const route = () => { const r = location.hash.slice(1); return ['seance', 'progres', 'reglages'].includes(r) ? r : 'accueil'; };
function dessiner(haut) {
  const r = route(), y = scrollY;
  $('#vue').innerHTML = { accueil: vueAccueil, seance: vueSeance, progres: vueProgres, reglages: vueReglages }[r]();
  $('#nav').hidden = r === 'seance';
  document.querySelectorAll('#nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + r));
  if (r === 'progres') dessinerCourbes();
  scrollTo(0, haut ? 0 : y);
}
// Après une synchro, ne redessine pas un écran où l'on est peut-être en train d'écrire.
function rafraichir(tout) {
  if (tout && (route() === 'accueil' || route() === 'progres' && document.activeElement?.id !== 'exo')) return dessiner();
  const e = $('#etat'); if (e) e.textContent = Synchro.etat();
  if (route() === 'reglages') dessiner();
}
const acces = (e, c) => { const m = c.split('.'), k = m.pop(); return [m.reduce((o, x) => o[x], e), k]; };
const etapeActive = () => S.seance?.etapes[S.seance.i];

const ACTIONS = {
  demarrer(v) { creerSeance(v); sauver(); Synchro.renouveler(); garderEcran(); location.hash = 'seance'; },
  reprendre() { garderEcran(); location.hash = 'seance'; },
  aller(v) { location.hash = v; },
  etape(v) { const e = etapeActive(); if (e?.format === 'info') e.vue = true; if (e) e.choix = null; S.seance.i = Math.max(0, +v); sauver(); dessiner(true); },
  choisir(v, e) { e.choix = +v; sauver(); dessiner(); },
  refermer(v, e) { suiteSerie(e); sauver(); dessiner(); },
  pas(v, e, b) { const [o, k] = acces(e, b.dataset.c); o[k] = Math.max(0, Math.round((nb(o[k]) + +v) * 100) / 100); enregistrer(); $(`input[data-c="${b.dataset.c}"]`).value = String(o[k]).replace('.', ','); },
  fait(v, e) {
    const s = e.series[e.choix], x = e.exos[0]; s.fait = true;
    if (x.mesure === 'charge') for (const t of e.series.slice(e.choix + 1)) if (!t.fait) t.c = s.c;
    enregistrer(); suiteSerie(e);
    if (nb(x.repos_s) && e.choix >= 0) lancerChrono('repos', nb(x.repos_s), 'Repos');
    dessiner();
  },
  annulerSerie(v, e) { e.series[e.choix].fait = false; enregistrer(); dessiner(); },
  plusSerie(v, e) { e.series.push({ ...e.series.at(-1), fait: false }); suiteSerie(e); sauver(); dessiner(); },
  moinsSerie(v, e) { e.series.splice(e.choix, 1); if (S.chrono?.type === 'effort') S.chrono = null; suiteSerie(e); enregistrer(); dessinerChrono(); dessiner(); },
  ressenti(v, e) { e.ressenti = e.ressenti === +v ? '' : +v; enregistrer(); dessiner(); },
  tour(v, e) { e.tours.push(e.vals.map(x => ({ ...x }))); e.vals.forEach((x, k) => { if (e.exos[k].mesure === 'temps') x.d = nb(e.exos[k].cible_min); }); enregistrer(); dessiner(); },
  moinsTour(v, e) { e.tours.pop(); enregistrer(); dessiner(); },
  tourAmrap(v, e) { e.tours++; try { navigator.vibrate?.(40); } catch (x) {} enregistrer(); dessiner(); },
  moinsTourAmrap(v, e) { e.tours--; enregistrer(); dessiner(); },
  effort(v, e) { const s = (e.series || e.vals)[+v]; if (nb(s.d)) lancerChrono('effort', nb(s.d), e.format === 'series' ? e.exos[0].exercice : e.exos[+v].exercice, { i: S.seance.i, n: +v }); },
  amrap(v) { lancerChrono('amrap', +v, '', { i: S.seance.i }); dessiner(); },
  info(v) { lancerChrono('info', +v, '', { i: S.seance.i }); dessiner(); },
  pause() { const c = S.chrono; if (c.pause != null) { c.fin = Date.now() + c.pause; delete c.pause; } else c.pause = c.fin - Date.now(); sauver(); dessiner(); },
  stop() { arreterChrono(false); dessiner(); },
  ajuster(v) { const c = S.chrono; c.fin += v * 1000; c.duree = Math.max(1, c.duree + +v); sauver(); battre(); },
  terminer() { enregistrer(); S.seance = null; S.chrono = null; sauver(); dessinerChrono(); verrou?.release(); Synchro.renouveler(); location.hash = 'accueil'; },
  google() { Synchro.lie() ? Synchro.renouveler() : Synchro.connecter(); },
  delier() { Synchro.deconnecter(); dessiner(); },
  installer() { installer.prompt(); installer = null; dessiner(); }
};
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  reveillerSon(); ACTIONS[b.dataset.a](b.dataset.v, etapeActive(), b);
});
document.addEventListener('input', ev => {
  const t = ev.target, e = etapeActive();
  if (t.dataset.c && e) { const [o, k] = acces(e, t.dataset.c); o[k] = Math.max(0, nb(t.value)); enregistrer(); }
  if (t.id === 'note' && e) { e.note = t.value; enregistrer(); }
  if (t.id === 'objectif') { S.prefs.seances = +t.value; sauver(); }
  if (t.id === 'son') { S.prefs.son = t.checked; sauver(); }
  if (t.id === 'exo') { exoChoisi = t.value; dessiner(); }
});
document.addEventListener('focusin', ev => { if (ev.target.dataset?.c && ev.target.select) ev.target.select(); });
addEventListener('hashchange', () => dessiner(true));
addEventListener('resize', dessinerCourbes);
document.addEventListener('visibilitychange', garderEcran);
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installer = ev; if (route() === 'reglages') dessiner(); });

// Une séance oubliée se ferme seule : ses séries sont déjà enregistrées.
if (S.seance && Date.now() - S.seance.vu > 6 * 36e5) { S.seance = null; S.chrono = null; sauver(); }
Synchro.demarrer();
dessinerChrono(); dessiner(true); garderEcran();
if (!window.DEMO) {
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
