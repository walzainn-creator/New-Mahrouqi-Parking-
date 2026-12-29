// مواقف السيارات — يعمل بدون إنترنت وبنفس السرعة، ويتحدّث بصمت عند توفر الإنترنت.

/* ============ نواة العمل بدون إنترنت — Design Wail Elzain ============
   مهم: كل تطبيقات walzainn-creator.github.io تتشارك نفس ذاكرة المتصفح،
   لذلك هذا الملف يحذف ذاكرته القديمة فقط ولا يلمس ذاكرة أي تطبيق آخر. */
const PREFIX = "pk-";                 // بادئة خاصة بهذا التطبيق فقط
const CACHE = "pk-v49";                   // ملفات التطبيق (غيّر الرقم عند كل تحديث)
const RT = "pk-rt";                         // المكتبات والخطوط الخارجية
const KEEP = [CACHE, RT].concat([]);
const CORE = ["./", "./index.html", "./card.js", "./link.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
const EXTERNAL = ["https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"];
const STATIC_HOSTS = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)$/;
const NET_TIMEOUT = 3500;                  // إن كان الإنترنت ضعيفاً: افتح النسخة المحفوظة بعد 3.5 ثانية
const NOTIFY_UPDATE = true;
const abs = u => new URL(u, self.registration.scope).href;
const INDEX = abs('./index.html'), ROOT = abs('./');
const sleep = ms => new Promise(r => setTimeout(r, ms));

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(async u => {
      try {
        const res = await fetch(new Request(u, { cache: 'reload' }));
        if (res.ok) return c.put(u, res);
      } catch (_) {}
      const old = await caches.match(u, { ignoreSearch: true });   // احتفظ بالنسخة السابقة إن فشل التحميل
      if (old) await c.put(u, old);
    }));
    const r = await caches.open(RT);
    await Promise.all(EXTERNAL.map(async u => {
      try {
        if (await r.match(u)) return;
        let res; try { res = await fetch(u, { mode: 'cors' }); } catch (_) { res = await fetch(u, { mode: 'no-cors' }); }
        if (res && (res.ok || res.type === 'opaque')) await r.put(u, res);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && !KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const pageKey = url => (url.pathname.endsWith('/') ? INDEX : url.origin + url.pathname);

async function cachedPage(url) {
  const c = await caches.open(CACHE);
  return (await c.match(pageKey(url), { ignoreSearch: true })) || (await c.match(INDEX)) || (await c.match(ROOT)) ||
         (await caches.match(INDEX)) || null;
}

async function page(e, req, url) {
  const hit = await cachedPage(url);
  const net = (async () => {
    let res = await fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' });
    if (res.redirected) res = await fetch(req);
    if (res.ok && !res.redirected && (res.headers.get('content-type') || '').includes('text/html')) {
      const c = await caches.open(CACHE);
      if (NOTIFY_UPDATE && hit) {
        const a = hit.headers.get('etag'), b = res.headers.get('etag');
        if (a && b && a !== b) (await self.clients.matchAll()).forEach(x => x.postMessage('upd'));
      }
      await c.put(pageKey(url), res.clone());
      if (pageKey(url) === INDEX) await c.put(ROOT, res.clone());
    }
    return res;
  })();
  if (!hit) return net.catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body dir="rtl" style="font-family:sans-serif;text-align:center;padding:40px">' +
    '<h2>لا يوجد اتصال بالإنترنت</h2><p>افتح التطبيق مرة واحدة والإنترنت متصل ليُحفظ على جهازك، وبعدها يعمل بدون إنترنت.</p></body>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  e.waitUntil(net.catch(() => {}));
  return Promise.race([net.then(r => (r.ok ? r : hit)).catch(() => hit), sleep(NET_TIMEOUT).then(() => hit)]);
}

self.addEventListener('notificationclick', e => {          // إشعار طلب جديد: يفتح شاشة طلبات الرابط
  e.notification.close();
  if (e.notification.data !== 'lk') return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const w = l.find(c => c.url.split(/[?#]/)[0].replace(/index\.html$/, '') === ROOT);
    if (w) { w.postMessage('lk'); return w.focus(); }
    return self.clients.openWindow(ROOT + '#lk');
  }));
});

async function local(e, req) {
  if (/\.sql$/.test(new URL(req.url).pathname)) return fetch(req, { cache: 'no-store' });   // كود التفعيل: الأحدث دائماً
  const c = await caches.open(CACHE);
  const hit = (await c.match(req)) || (await c.match(req, { ignoreSearch: true })) || (await caches.match(req, { ignoreSearch: true }));
  const net = fetch(req).then(res => { if (res.ok) { const cp = res.clone(); c.put(req, cp).catch(() => {}); } return res; });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  return net.catch(() => new Response('', { status: 504, statusText: 'Offline' }));
}

async function external(req) {
  const c = await caches.open(RT);
  const hit = await c.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') c.put(req, res.clone()).catch(() => {});
    return res;
  } catch (_) { return Response.error(); }
}

async function networkFirst(req, key) {          // للملفات التي يجب أن تكون أحدث نسخة دائماً
  const c = await caches.open(CACHE);
  try {
    const res = await Promise.race([fetch(req, { cache: 'no-store' }), sleep(NET_TIMEOUT).then(() => { throw 0; })]);
    if (res.ok) c.put(key || req, res.clone()).catch(() => {});
    return res;
  } catch (_) {
    return (await c.match(key || req, { ignoreSearch: true })) || fetch(req);
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!/^https?:$/.test(url.protocol)) return;
  const sp = special(e, req, url);
  if (sp === false) return;                 // يذهب للإنترنت مباشرة (بيانات حيّة)
  if (sp) return e.respondWith(sp);
  if (req.mode === 'navigate' && url.origin === location.origin) return e.respondWith(page(e, req, url));
  if (url.origin === location.origin) return e.respondWith(local(e, req));
  if (STATIC_HOSTS.test(url.hostname)) return e.respondWith(external(req));
  // أي طلب خارجي آخر (سحابة، عدّادات، API) يذهب للإنترنت كما هو
});

// صفحة بطاقة العميل تُفتح من الإنترنت دائماً ولا تدخل في مقارنة تحديث التطبيق
function special(e, req, url) { return url.origin === location.origin && /\/(card|c)(\.html)?$/.test(url.pathname) ? false : null; }
