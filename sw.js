// Web Superpowers service worker: offline shell, share target, notifications, background sync.
const VERSION = 'v1';
const SHELL = `shell-${VERSION}`;
const SHARED = 'shared-files';
const ASSETS = [
  './', './index.html', './app.js', './styles.css', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/badge-96.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Share Target: other apps POST shared text/files here.
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      const form = await e.request.formData();
      const cache = await caches.open(SHARED);
      for (const k of await cache.keys()) await cache.delete(k);
      const meta = { title: form.get('title') || '', text: form.get('text') || '', url: form.get('url') || '', files: [], at: Date.now() };
      let i = 0;
      for (const f of form.getAll('files')) {
        if (!(f instanceof File)) continue;
        const key = `./shared/${i++}`;
        await cache.put(key, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name) } }));
        meta.files.push({ key, name: f.name, type: f.type, size: f.size });
      }
      await cache.put('./shared/meta.json', new Response(JSON.stringify(meta), { headers: { 'content-type': 'application/json' } }));
      return Response.redirect('./?open=share-target&shared=1', 303);
    })());
    return;
  }

  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  // Shared files are served straight from their cache.
  if (url.pathname.includes('/shared/')) {
    e.respondWith(caches.open(SHARED).then((c) => c.match(e.request)).then((r) => r || new Response('Not found', { status: 404 })));
    return;
  }

  // Navigations: network first so updates land quickly, cached shell when offline.
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => {
      const copy = r.clone(); caches.open(SHELL).then((c) => c.put('./index.html', copy)); return r;
    }).catch(() => caches.match('./index.html')));
    return;
  }

  // Assets: stale-while-revalidate.
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((cached) => {
    const net = fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => cached);
    return cached || net;
  }));
});

// Notification buttons and taps.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = e.action === 'vibrate' ? './?open=vibration' : './?open=notifications&clicked=' + (e.action || 'body');
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      c.postMessage({ type: 'notification-click', action: e.action || 'body' });
      if ('focus' in c) return c.focus();
    }
    return self.clients.openWindow(target);
  })());
});

// Background Sync: fires when connectivity returns, even if the app was closed.
self.addEventListener('sync', (e) => {
  if (e.tag === 'demo-sync') {
    e.waitUntil(self.registration.showNotification('Background Sync fired', {
      body: 'You were back online, so the queued task ran in the background.',
      icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'sync'
    }));
  }
});

// Periodic Background Sync (installed apps with site engagement only).
self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'demo-periodic') {
    e.waitUntil(self.registration.showNotification('Periodic sync', {
      body: 'The app woke up in the background on its own schedule.',
      icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'periodic'
    }));
  }
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});
