// يعمل بدون إنترنت وبنفس السرعة: يُقدَّم كل شيء من الذاكرة المحلية فورًا، ثم يُحدَّث بصمت عند توفر الإنترنت.
const C = 'pk-v5';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const EXCEL = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(C);
    await c.addAll(FILES);
    try { await c.add(new Request(EXCEL, { mode: 'cors' })); } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin && r.url !== EXCEL) return;
  e.respondWith((async () => {
    const c = await caches.open(C);
    const hit = await c.match(r, { ignoreSearch: true });
    const net = fetch(r).then(async res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const oe = hit && hit.headers.get('etag'), ne = res.headers.get('etag');
        c.put(r, res.clone());
        if (hit && oe && ne && oe !== ne && (r.mode === 'navigate' || u.pathname.endsWith('index.html') || u.pathname.endsWith('/'))) {
          (await self.clients.matchAll()).forEach(x => x.postMessage('upd'));
        }
      }
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (r.mode === 'navigate') return (await c.match('./index.html')) || Response.error();
    return Response.error();
  })());
});
