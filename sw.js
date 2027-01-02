const CACHE = 'shotcard-v13';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'db.js', 'golf.js', 'round.js', 'backup.js', 'shots.js', 'sync.js', 'picture.js', 'stats.js', 'team.js', 'desktop.html', 'desktop.js', 'desktop.css', 'courses.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('shotcard-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET') e.respondWith(
    caches.match(e.request, { cacheName: CACHE }).then(r => r || fetch(e.request)));
});
