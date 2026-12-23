// Synchronisation avec le Google Sheet de l'utilisateur.
// Portée « drive.file » : l'appli ne voit que le classeur qu'elle a créé.
const Synchro = (() => {
  const PORTEE = 'https://www.googleapis.com/auth/drive.file';
  const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
  const DRIVE = 'https://www.googleapis.com/drive/v3';
  const MIME = 'application/vnd.google-apps.spreadsheet';
  let minuterie = 0, enCours = null, erreur = '';

  const configure = () => !!CONFIG.clientId;
  const lie = () => !!S.google.lie;
  const jetonValide = () => S.google.jeton && S.google.expire > Date.now() + 60000;
  const enAttente = () => Object.keys(S.sales).length + Object.keys(S.suppr).length;

  function charger() {
    if (!configure() || window.google?.accounts || document.getElementById('gis')) return;
    const s = document.createElement('script');
    s.id = 'gis'; s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onerror = () => s.remove();
    document.head.append(s);
  }

  // À appeler depuis un appui : Google ouvre une fenêtre, qui se referme seule une fois l'accord donné.
  function connecter() {
    if (!window.google?.accounts) { charger(); erreur = 'Google n’est pas encore chargé. Réessaie dans un instant.'; rafraichir(); return; }
    google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.clientId, scope: PORTEE, login_hint: S.google.email || undefined,
      callback: r => {
        if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, PORTEE)) { erreur = 'L’accès à Google Drive n’a pas été accordé.'; return rafraichir(); }
        Object.assign(S.google, { lie: true, jeton: r.access_token, expire: Date.now() + r.expires_in * 1000 });
        erreur = ''; sauver(); lancer();
      },
      error_callback: () => { erreur = 'Connexion à Google interrompue.'; rafraichir(); }
    }).requestAccessToken({ prompt: '' });
  }

  // Profite d'un appui (démarrer, terminer) pour renouveler l'accès, qui dure une heure.
  function renouveler() { if (configure() && lie() && navigator.onLine && !jetonValide()) connecter(); else lancer(); }

  async function api(url, corps, methode) {
    const r = await fetch(url, {
      method: methode || (corps ? 'POST' : 'GET'),
      headers: { Authorization: 'Bearer ' + S.google.jeton, 'Content-Type': 'application/json' },
      body: corps && JSON.stringify(corps)
    });
    if (r.status === 401) S.google.expire = 0;
    if (!r.ok) throw Object.assign(new Error('Google a répondu ' + r.status), { status: r.status });
    return r.json();
  }

  async function trouverClasseur() {
    if (S.google.sheet) {
      try { if (!(await api(`${DRIVE}/files/${S.google.sheet}?fields=trashed`)).trashed) return; }
      catch (e) { if (e.status !== 404) throw e; }
      S.google.sheet = ''; S.google.forme = '';
    }
    if (!S.google.email) S.google.email = (await api(`${DRIVE}/about?fields=user(emailAddress)`)).user.emailAddress;
    const q = encodeURIComponent("appProperties has { key='appli' and value='muscu' } and trashed=false");
    const trouves = (await api(`${DRIVE}/files?q=${q}&orderBy=createdTime&fields=files(id)`)).files;
    S.google.sheet = trouves[0]?.id || (await api(`${DRIVE}/files?fields=id`, { name: 'Muscu', mimeType: MIME, appProperties: { appli: 'muscu' } })).id;
    // Classeur neuf ou retrouvé : les séries déjà présentes seront reconnues par leur id.
    for (const id in S.hist) S.sales[id] = 1;
    sauver();
  }

  async function preparerOnglets() {
    const base = `${SHEETS}/${S.google.sheet}`;
    const presents = (await api(`${base}?fields=sheets.properties(sheetId,title)`)).sheets.map(s => s.properties);
    // L'ordre fixe le numéro interne de chaque onglet : ajouter les nouveaux à la fin.
    const contenus = {
      Programmes: [COL_PROGRAMMES, ...S.programmes.map(l => COL_PROGRAMMES.map(c => l[c]))],
      Suggestions: [COL_SUGGESTIONS, ...S.suggestions.map(l => COL_SUGGESTIONS.map(c => l[c]))],
      Historique: [COL_HISTORIQUE], 'Lisez-moi': LISEZ_MOI, Forme: [COL_FORME]
    };
    const manquants = Object.keys(contenus).filter(t => !presents.some(p => p.title === t));
    if (!manquants.length) return;
    const neuf = manquants.length === Object.keys(contenus).length;
    // Les valeurs partent dans la même requête que les onglets : tout est créé, ou rien.
    const cellule = v => v === '' || v == null ? {} : { userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: String(v) } };
    const requests = manquants.flatMap((title, i) => {
      const sheetId = 1000 + Object.keys(contenus).indexOf(title);
      return [
        { addSheet: { properties: { sheetId, title, index: i, gridProperties: { frozenRowCount: 1 } } } },
        { updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue', rows: contenus[title].map(l => ({ values: l.map(cellule) })) } },
        { repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } }
      ];
    });
    if (neuf) requests.push({ deleteSheet: { sheetId: presents[0].sheetId } });
    await api(`${base}:batchUpdate`, { requests });
  }

  // Un nombre dans une colonne de date vient d'une cellule que Sheets a convertie en vraie date.
  const texteDate = v => typeof v === 'number' ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : String(v ?? '');
  const texteHeure = v => typeof v === 'number' ? `${deux(Math.floor(v * 24 + 1e-6))}:${deux(Math.round(v * 1440) % 60)}` : String(v ?? '');

  function lireTable(valeurs, cols, obligatoires) {
    const tete = (valeurs?.[0] || []).map(x => String(x).trim());
    if (obligatoires.some(c => !tete.includes(c))) return null;
    return valeurs.slice(1).map(l => Object.fromEntries(cols.map(c => [c, tete.includes(c) ? l[tete.indexOf(c)] ?? '' : ''])));
  }

  async function synchroniser() {
    await trouverClasseur();
    await preparerOnglets();
    const base = `${SHEETS}/${S.google.sheet}/values`;
    const lu = (await api(`${base}:batchGet?ranges=Programmes&ranges=Suggestions&ranges=Historique&valueRenderOption=UNFORMATTED_VALUE`)).valueRanges.map(r => r.values || []);

    const prog = lireTable(lu[0], COL_PROGRAMMES, ['programme', 'exercice', 'format'])?.filter(l => l.programme && l.exercice);
    if (prog?.length) S.programmes = prog.map(l => ({ ...l, programme: String(l.programme), exercice: String(l.exercice) }));
    const sugg = lireTable(lu[1], COL_SUGGESTIONS, ['exercice', 'action']);
    if (sugg) S.suggestions = sugg.filter(l => l.exercice).map(l => ({ ...l, date: texteDate(l.date) }));

    const tete = lu[2][0] || [];
    if (COL_HISTORIQUE.some((c, i) => tete[i] !== c)) throw new Error('Les en-têtes de l’onglet Historique ont changé');
    const rang = {}, distant = {};
    lu[2].forEach((l, i) => {
      if (!i || !l[0]) return;
      const h = Object.fromEntries(COL_HISTORIQUE.map((c, k) => [c, l[k] ?? '']));
      h.date = texteDate(h.date); h.heure = texteHeure(h.heure);
      rang[h.id] = i + 1; distant[h.id] = h;
    });

    const envoyees = Object.fromEntries(Object.keys(S.sales).filter(id => S.hist[id]).map(id => [id, JSON.stringify(S.hist[id])]));
    const retirees = Object.keys(S.suppr);
    const valeurs = id => { const h = JSON.parse(envoyees[id]); return COL_HISTORIQUE.map(c => h[c]); };
    const plage = id => `Historique!A${rang[id]}:M${rang[id]}`;
    const corrections = [
      ...Object.keys(envoyees).filter(id => rang[id]).map(id => ({ range: plage(id), values: [valeurs(id)] })),
      ...retirees.filter(id => rang[id]).map(id => ({ range: plage(id), values: [COL_HISTORIQUE.map(() => '')] }))
    ];
    if (corrections.length) await api(`${base}:batchUpdate`, { valueInputOption: 'RAW', data: corrections });
    const ajouts = Object.keys(envoyees).filter(id => !rang[id]).map(valeurs);
    if (ajouts.length) await api(`${base}/Historique!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values: ajouts });

    // Une série modifiée pendant l'envoi reste à envoyer.
    for (const id in envoyees) if (JSON.stringify(S.hist[id]) === envoyees[id]) delete S.sales[id];
    for (const id of retirees) if (!S.hist[id]) delete S.suppr[id];
    // Le Sheet fait foi pour tout le reste, sauf pour la séance en cours.
    const garder = id => S.sales[id] || envoyees[id] || S.hist[id].seance === S.seance?.id;
    for (const id in S.hist) if (!garder(id) && !distant[id]) delete S.hist[id];
    for (const id in distant) if (!S.suppr[id] && !retirees.includes(id) && !(S.hist[id] && garder(id))) S.hist[id] = distant[id];

    const forme = tableForme(), empreinte = JSON.stringify(forme);
    if (S.google.forme !== empreinte) {
      await api(`${base}:batchUpdate`, { valueInputOption: 'RAW', data: [{ range: `Forme!A1:F${forme.length}`, values: forme }] });
      S.google.forme = empreinte;
    }
    S.google.derniere = Date.now();
  }

  function lancer() {
    clearTimeout(minuterie);
    if (!configure() || !lie() || !navigator.onLine || !jetonValide() || enCours) return rafraichir();
    enCours = synchroniser()
      .then(() => { erreur = ''; })
      .catch(e => { erreur = e.status === 401 ? '' : e instanceof TypeError ? 'Google injoignable, nouvel essai plus tard' : e.message; })
      .finally(() => {
        const reste = enAttente() && !erreur && jetonValide();
        enCours = null; sauver(); rafraichir(true);
        if (reste) bientot(15000);
      });
    rafraichir();
  }

  function bientot(delai = 3000) { clearTimeout(minuterie); minuterie = setTimeout(lancer, delai); }

  function etat() {
    const n = enAttente(), s = n > 1 ? 's' : '';
    if (!configure() || !lie()) return 'Enregistré sur ce téléphone';
    if (erreur) return erreur;
    if (enCours) return 'Synchronisation en cours';
    if (!n) return 'À jour dans ton Google Sheet';
    if (!navigator.onLine) return `Hors ligne : ${n} ligne${s} à envoyer`;
    return `${n} ligne${s} à envoyer au prochain accès Google`;
  }

  function demarrer() {
    charger(); lancer();
    addEventListener('online', () => { charger(); lancer(); });
    addEventListener('offline', () => rafraichir());
    document.addEventListener('visibilitychange', () => document.hidden || lancer());
  }
  function deconnecter() { S.google = {}; erreur = ''; sauver(); }
  return { configure, lie, connecter, renouveler, lancer, bientot, etat, demarrer, deconnecter };
})();
