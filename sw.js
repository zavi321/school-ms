// SchoolMS: opens from the saved copy at once, and works offline after one online visit.
const CACHE = 'sms-shell-v1';
const SUPABASE = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.4/dist/umd/supabase.js';
const SHELL = new URL('index.html', self.location).href;
const FILES = [SHELL, new URL('manifest.json', self.location).href, SUPABASE];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.add(new Request(SHELL, { cache: 'no-cache' }));            // the app itself must be saved
  await Promise.all(FILES.slice(1).map(f => c.add(f).catch(() => {})));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('sms-shell-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

async function save(key, res) {
  if (res && (res.ok || res.type === 'opaque')) await (await caches.open(CACHE)).put(key, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url), home = new URL('./', self.location).pathname;

  // The app page: show the saved copy immediately, fetch the newer one for next time.
  if (req.mode === 'navigate' && url.origin === location.origin && (url.pathname === home || url.pathname === home + 'index.html')) {
    const fresh = fetch(SHELL, { cache: 'no-cache' }).then(r => save(SHELL, r));
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(caches.match(SHELL).then(hit => hit || fresh));
    return;
  }
  // Library and fonts never change for the same address: saved copy first.
  if (req.url === SUPABASE || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => save(req, r))));
    return;
  }
  // Other files of the app: internet first, saved copy when offline. School data (Supabase) is not touched.
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(r => save(req, r)).catch(() => caches.match(req).then(h => h || Response.error())));
  }
});
