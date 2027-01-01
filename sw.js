// Lets the app open with no connection. VERSION is stamped when the site is published.
const VERSION = 'dev', CACHE = 'grainy-' + VERSION;
const FILES = ['./', 'style.css', 'film.js', 'video.js', 'app.js', 'lib/mediabunny.min.js', 'lib/aac-encoder.min.js',
  'fonts/barlow-500.woff2', 'fonts/barlow-700.woff2', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('grainy-') && k !== CACHE) await caches.delete(k);
  await clients.claim();
})()));
// A new version waits until the person taps Update, so it can never interrupt a recording.
addEventListener('message', e => { if (e.data === 'update') skipWaiting(); });
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return await c.match(e.request.mode === 'navigate' && !/\.\w+$/.test(u.pathname) ? './' : e.request, { ignoreSearch: true }) || fetch(e.request);
  })());
});
