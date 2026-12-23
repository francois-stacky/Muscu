// Changer VERSION à chaque publication : le téléphone télécharge alors la nouvelle version
// en arrière-plan et l'utilise au lancement suivant, jamais au milieu d'une séance.
const VERSION = 'muscu-3';
const FICHIERS = ['./', 'index.html', 'style.css', 'config.js', 'programmes.js', 'donnees.js', 'forme.js', 'synchro.js', 'app.js', 'manifest.webmanifest',
  'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2', 'icons/icone.svg', 'icons/icone-192.png', 'icons/icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('muscu-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
