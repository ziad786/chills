/* Chills - the shareable copy's own offline cache.
   This worker lives in /chills/share/ and its scope is that folder, so it can
   only ever answer for this copy: it never sees the main app's pages, and the
   main app's worker never answers for these. Its cache name starts 'chillsx-',
   which is deliberately not 'chills-', so the main app's cleanup (which
   deletes anything beginning 'chills-') can never wipe it - and this worker
   deletes only its own. v1: first share copy. */
const V = 'chillsx-share-v1';
const PAGE = './index.html';
const SHELL = [PAGE, './manifest.webmanifest', '../posters.js', '../icons/favicon.png', '../icons/apple-touch-red.png', '../icons/icon-red-192.png', '../icons/icon-red-512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    self.skipWaiting();
    try{
      const c = await caches.open(V);
      await Promise.all(SHELL.filter(u => u !== PAGE).map(u => fetch(u, { cache: 'reload' }).then(r => r.ok && c.put(u, r)).catch(() => {})));
    }catch(x){}
    try{
      const res = await fetch(PAGE, { cache: 'reload' });
      if (res && res.ok) {
        const body = await res.text();
        if (body.length > 20000 && /<\/html>\s*$/i.test(body)) {
          const c = await caches.open(V);
          await c.put(PAGE, new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
        }
      }
    }catch(x){}
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    try{
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k.indexOf('chillsx-') === 0 && k !== V).map(k => caches.delete(k)));
    }catch(x){}
    try{ await self.clients.claim(); }catch(x){}
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const base = new URL(self.registration.scope).pathname;   // /chills/share/
  const root = base.replace(/share\/$/, '');                 // /chills/
  /* this copy's own pages, plus the two shared files it borrows from the main
     folder. Anything else - the main app above all - is left alone. */
  const mine = url.pathname.indexOf(base) === 0;
  const borrowed = url.pathname === root + 'posters.js' || url.pathname.indexOf(root + 'icons/') === 0;
  if (!mine && !borrowed) return;
  const isPage = req.mode === 'navigate' && (url.pathname === base || url.pathname === base + 'index.html');
  if (isPage) {
    e.respondWith((async () => {
      try{
        const net = await fetch(req, { cache: 'reload' });
        if (net && net.ok) {
          const body = await net.clone().text();
          if (body.length > 20000 && /<\/html>\s*$/i.test(body)) {
            try{ const c = await caches.open(V); await c.put(PAGE, new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } })); }catch(x){}
          }
          return net;
        }
      }catch(x){}
      try{ const hit = await caches.match(PAGE); if (hit) return hit; }catch(x){}
      return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#000;color:#f4e9d8;font:16px system-ui;padding:32px">Chills could not load. Check your connection and open the app again.</body>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    })());
    return;
  }
  e.respondWith((async () => {
    try{
      const hit = await caches.match(req);
      if (hit) { e.waitUntil(fetch(req).then(r => { if (r && r.ok) return caches.open(V).then(c => c.put(req, r)); }).catch(() => {})); return hit; }
    }catch(x){}
    try{
      const net = await fetch(req);
      if (net && net.ok) { try{ const c = await caches.open(V); c.put(req, net.clone()); }catch(x){} }
      return net;
    }catch(x){ return new Response('', { status: 504 }); }
  })());
});
