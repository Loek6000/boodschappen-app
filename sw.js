// Werkt zonder internet: eerst het net proberen, anders de bewaarde kopie.
const KAST = 'boodschappen';
const BESTANDEN = ['./', 'index.html', 'css/stijl.css', 'js/config.js', 'js/samenvoegen.js', 'js/emoji.js', 'js/winkels.js', 'js/github.js', 'js/app.js', 'js/aanbiedingen.js', 'js/scanner.js', 'js/vaak.js', 'js/soorten.js', 'js/afdelingen.js', 'js/prijzen.js',
  'manifest.webmanifest', 'iconen/icoon-192.png', 'iconen/icoon-512.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(KAST).then(k => k.addAll(BESTANDEN.map(b => new Request(b, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  // Alleen de eigen bestanden: de verzoeken aan GitHub (met token) blijven erbuiten.
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(antwoord => {
      const kopie = antwoord.clone();
      if (antwoord.ok && !e.request.url.includes('versie.json')) caches.open(KAST).then(k => k.put(e.request.url.split('?')[0], kopie));
      return antwoord;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
