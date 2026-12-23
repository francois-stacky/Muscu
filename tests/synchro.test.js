// Vérifie la synchronisation contre un faux Google, puis l'ouverture hors ligne.
// Lancer : node tests/synchro.test.js (Playwright requis)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const racine = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
http.createServer((q, r) => {
  let f = path.join(racine, q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); r.end(f.endsWith('config.js') ? "const CONFIG={clientId:'test'};" : b); });
}).listen(8102);

const onglets = {}, numeros = {}; let fichiers = [], perdreReponse = false;
const lignes = t => onglets[t].map(l => { const m = [...l]; while (m.length && m.at(-1) === '') m.pop(); return m; });
async function faux(route) {
  const q = route.request(), u = decodeURIComponent(q.url()), c = q.postDataJSON?.() || {}, rep = o => route.fulfill({ json: o, headers: { 'access-control-allow-origin': '*' } });
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (u.includes('/about')) return rep({ user: { emailAddress: 'test@example.org' } });
  if (u.includes('/files?q=')) return rep({ files: fichiers });
  if (u.includes('/files?')) { fichiers = [{ id: 'F' }]; onglets['Feuille 1'] = []; return rep({ id: 'F' }); }
  if (u.includes('/files/F')) return rep({ trashed: false });
  if (u.includes('?fields=sheets')) return rep({ sheets: Object.keys(onglets).map((title, i) => ({ properties: { title, sheetId: numeros[title] ?? i } })) });
  if (u.includes('/values:batchGet')) return rep({ valueRanges: ['Programmes', 'Suggestions', 'Historique'].map(t => ({ values: lignes(t) })) });
  if (u.includes('/values:batchUpdate')) { for (const d of c.data) if (d.range.startsWith('Forme!')) onglets.Forme = d.values; else onglets.Historique[+d.range.match(/A(\d+)/)[1] - 1] = d.values[0]; return rep({}); }
  if (u.includes(':append')) { onglets.Historique.push(...c.values); if (perdreReponse) { perdreReponse = false; return route.abort(); } return rep({}); }
  if (u.includes(':batchUpdate')) {
    const ids = {};
    for (const r of c.requests) {
      if (r.addSheet) { const { sheetId, title } = r.addSheet.properties; assert(!Object.entries(numeros).some(([t, n]) => onglets[t] && n === sheetId), 'numéro d’onglet déjà pris'); numeros[title] = sheetId; ids[r.addSheet.properties.sheetId] = r.addSheet.properties.title; }
      if (r.updateCells) onglets[ids[r.updateCells.start.sheetId]] = r.updateCells.rows.map(l => l.values.map(v => v.userEnteredValue?.numberValue ?? v.userEnteredValue?.stringValue ?? ''));
      if (r.deleteSheet) delete onglets['Feuille 1'];
    }
    return rep({});
  }
  throw new Error('Appel imprévu ' + u);
}
const GIS = `window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,initTokenClient:o=>({requestAccessToken(){setTimeout(()=>o.callback({access_token:'j',expires_in:3600}))}})}}}`;

(async () => {
  const b = await chromium.launch(), telephone = async () => {
    const c = await b.newContext({ viewport: { width: 384, height: 800 }, locale: 'fr-FR' });
    await c.route('https://accounts.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: GIS }));
    await c.route('https://*.googleapis.com/**', faux);
    const p = await c.newPage(); p.on('pageerror', e => { throw e; });
    await p.goto('http://localhost:8102/'); await p.waitForFunction(() => window.google?.accounts);
    return { c, p };
  };
  const calme = p => p.waitForFunction(() => Synchro.etat().startsWith('À jour'), null, { timeout: 20000 });
  const hist = () => onglets.Historique.slice(1).filter(l => l[0]);
  const { c, p } = await telephone();
  await p.evaluate(() => { creerSeance('Salle'); S.seance.i = 1; sauver(); location.hash = 'seance'; });
  await p.click('[data-a=fait]'); await p.click('[data-a=fait]');
  await p.evaluate(() => Synchro.connecter()); await calme(p);
  assert.deepEqual(Object.keys(onglets).sort(), ['Forme', 'Historique', 'Lisez-moi', 'Programmes', 'Suggestions']);
  assert.equal(onglets.Programmes.length, 13); assert.equal(hist().length, 2);

  await p.click('[data-a=choisir][data-v="0"]'); await p.click('.pas button:last-child'); await p.click('[data-a=choisir][data-v="1"]'); await p.click('[data-a=annulerSerie]');
  await p.evaluate(() => Synchro.lancer()); await calme(p);
  assert.equal(hist().length, 1); assert.equal(hist()[0][7], 2.5);

  await c.setOffline(true); await p.click('[data-a=fait]'); await p.click('[data-a=fait]');
  assert.match(await p.evaluate(() => Synchro.etat()), /Hors ligne : 2/);
  await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload();
  assert.equal(await p.evaluate(() => S.seance.etapes[1].series.filter(s => s.fait).length), 3, 'séance intacte hors ligne');
  // La réponse de Google se perd après l'écriture : rien ne doit être écrit deux fois.
  perdreReponse = true; await c.setOffline(false);
  await p.waitForFunction(() => Synchro.etat().includes('injoignable'), null, { timeout: 20000 });
  await p.evaluate(() => Synchro.lancer()); await calme(p);
  assert.equal(hist().length, 3); assert.equal(new Set(hist().map(l => l[0])).size, 3);

  // Classeur créé par une version sans onglet Forme : il est ajouté sans toucher aux autres.
  delete onglets.Forme; await p.evaluate(() => { S.google.forme = ''; });
  onglets.Historique.push(['vieux', 'vieux', '2026-01-05', '', 'Salle', 'Rowing ou tirage horizontal', 1, 35, 10, '', '', '', '']);
  await p.evaluate(() => Synchro.lancer()); await calme(p);
  const { v, j } = await p.evaluate(() => ({ v: calculerForme().points.at(-1).v, j: +dateLocale(new Date()).replaceAll('-', '') }));
  assert.equal(onglets.Forme.length, 182); assert.equal(onglets.Forme.find(l => l[0] === j)[1], v, 'le widget lit le même score que l’appli');

  onglets.Suggestions.push(['Salle', 'Squat avant ou gobelet', 'augmenter', 25, 'Bien', '2026-12-24']);
  onglets.Programmes.push(['Hôtel', 1, 'Pompes', 'series', 'Pompes', 'reps', 3, 10, 15, '', 60, '', '']);
  const { p: p2 } = await telephone();
  await p2.evaluate(() => Synchro.connecter()); await calme(p2);
  assert.equal(await p2.evaluate(() => Object.keys(S.hist).length), 4, 'historique retrouvé sur un autre téléphone');
  assert(await p2.locator('text=Hôtel').count());
  await p2.click('[data-a=demarrer][data-v=Salle]'); await p2.click('.fil button:nth-child(2)');
  assert.equal(await p2.inputValue('.pas input'), '25');
  console.log('Synchronisation, hors ligne et second téléphone : OK'); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
