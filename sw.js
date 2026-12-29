// Service Worker (seit v118): Die Seite kommt vom Server, damit Updates sofort ankommen – antwortet er nicht in NAV_TIMEOUT_MS,
// aus dem Cache. Alle Dateien der eigenen Version kommen direkt aus dem Cache (?v=… muss zu CACHE passen!).
// Die Routinen liegen nicht hier, sondern privat bei GitHub (die App speichert sie selbst zwischen).
const CACHE = 'milon-v121';
const VERSION = CACHE.replace('milon-v', '');
const NAV_TIMEOUT_MS = 3000;
const SCOPE = new URL(self.registration.scope);
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'sync.js',
  'app.js',
  'gym.js',
  'werte.js',
  'heute.js',
  'belastung.js',
  'push.js',
  'statistik.js',
  'jahr.js',
  'kraft.js',
  'effizienz.js',
  'kleidung-logik.js',
  'kleidung.js',
  'kleidung-seite.js',
  'einheit.js',
  'abend.js',
  'ausruestung.js',
  'garmin.js',
  'garmin-lesezeichen.js',
  'radkarte.js',
  'galaxy.js',
  'plan.js',
  'vendor/leaflet/leaflet.js',
  'vendor/leaflet/leaflet.css',
  'fonts/newsreader-latin-400-normal.woff2',
  'fonts/newsreader-latin-500-normal.woff2',
  'fonts/newsreader-latin-400-italic.woff2',
  'fonts/ibm-plex-sans-latin-400-normal.woff2',
  'fonts/ibm-plex-sans-latin-500-normal.woff2',
  'fonts/ibm-plex-sans-latin-600-normal.woff2',
  'fonts/ibm-plex-mono-latin-400-normal.woff2',
  'fonts/ibm-plex-mono-latin-500-normal.woff2',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

// Beim Installieren alles frisch vom Server prüfen (no-cache) – ab hier kommen diese Dateien ohne Rückfrage aus dem Cache.
// Passt index.html noch nicht zur Version (GitHub Pages verteilt gerade), schlägt die Installation fehl und der Browser versucht es später erneut.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' })));
    const html = await (await c.match('index.html')).text();
    if (!html.includes(`app.js?v=${VERSION}"`)) { await caches.delete(CACHE); throw new Error('index.html passt nicht zu ' + CACHE); }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // nur eigene alte Versionen löschen (auch die unter dem alten Namen „dehnapp-v…“) – nicht den Speicher der Ansage-Aufnahmen der App
      .then((keys) => Promise.all(keys.filter((k) => /^(dehnapp|milon)-v\d+$/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Push-Mitteilung aus der GitHub Action („Heute steht an“): anzeigen und die Zahl am App-Icon setzen.
// iOS verlangt, dass jede Push-Nachricht sichtbar angezeigt wird – sonst wird das Abo entzogen.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  const n = Number(d.badge) || 0;
  const badge = 'setAppBadge' in self.navigator
    ? (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(() => {})
    : Promise.resolve();
  event.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Milon', {
      body: d.body || '', tag: d.tag || 'milon', icon: 'icons/icon-192.png', data: { url: d.url || './' },
    }),
    badge,
  ]));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const win = list.find((c) => c.url.startsWith(self.registration.scope));
    return win ? win.focus().then((c) => (c && 'navigate' in c ? c.navigate(url) : c)) : self.clients.openWindow(url);
  }));
});

/** Antwort aus dem Cache dieser Version (ohne ?v=…). */
const fromCache = async (req) => (await caches.open(CACHE)).match(req, { ignoreSearch: true });
const isPage = (url) => url.pathname === SCOPE.pathname || url.pathname === `${SCOPE.pathname}index.html`;

/** Seite: zuerst der Server (Updates kommen beim ersten Öffnen an), nach NAV_TIMEOUT_MS oder bei einem Fehler die gespeicherte.
 *  Die Antwort wird NICHT in den Cache gelegt: Dort liegt immer ein zusammenpassender Satz Dateien einer Version. */
async function page(req) {
  const net = fetch(req.url, { cache: 'no-cache' });
  net.catch(() => {});
  const hit = await fromCache('index.html');
  if (!hit) return net;
  const late = new Promise((r) => { setTimeout(r, NAV_TIMEOUT_MS, null); });
  try {
    const res = await Promise.race([net, late]);
    return res && res.status < 500 ? res : hit;
  } catch { return hit; }
}

/** Dateien der eigenen Version, Schriften, Symbole und Leaflet: sofort aus dem Cache. Alles andere (z. B. schon die nächste Version): Server, sonst Cache. */
async function asset(req, url) {
  const fixed = /\/(fonts|icons|vendor)\//.test(url.pathname);
  if (fixed || url.searchParams.get('v') === VERSION) {
    const hit = await fromCache(req);
    if (hit) return hit;
  }
  try { return await fetch(req, { cache: 'no-cache' }); }
  catch { return (await fromCache(req)) || Response.error(); }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode !== 'navigate') event.respondWith(asset(req, url));
  else if (isPage(url)) event.respondWith(page(req));
});
