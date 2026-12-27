// Inselreich offline: Das Spiel liegt im Zwischenspeicher und startet sofort. Vor jedem Start wird kurz
// geprüft, ob es online eine neuere Version gibt – so spielen alle immer mit derselben.
const CACHE = 'inselreich-1', PAGE = new URL('./', self.registration.scope).href, BASE = self.registration.scope;
const EXTRA = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

async function loadPage() {
  const r = await fetch(PAGE, { cache: 'reload' });
  if (!r.ok || r.redirected) throw new Error('page');
  const txt = await r.text(), m = /const APP_VERSION = '([^']+)'/.exec(txt);
  if (!m) throw new Error('version');
  const mk = () => new Response(txt, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Version': m[1] } });
  await (await caches.open(CACHE)).put(PAGE, mk());
  return mk();
}
async function page() {
  const have = await (await caches.open(CACHE)).match(PAGE);
  if (!have) return loadPage().catch(() => fetch(PAGE));
  try {
    const v = await limit(fetch(BASE + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()), 2500);
    if (v && v.v && v.v !== have.headers.get('X-Version')) return await limit(loadPage(), 20000);
  } catch (e) { } // offline oder langsam: gespeicherte Fassung
  return have;
}
async function stored(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req, r.clone()).catch(() => { });
  return r;
}
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(Promise.all([loadPage(), caches.open(CACHE).then(c => c.addAll(EXTRA.map(x => BASE + x)))])); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('inselreich-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const base = u.origin + u.pathname;
  if (e.request.mode === 'navigate') { if (base === PAGE || base === PAGE + 'index.html') e.respondWith(page()); return; }
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname) || EXTRA.some(x => base === BASE + x)) e.respondWith(stored(e.request));
});
