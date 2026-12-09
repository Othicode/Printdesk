const CACHE_NAME = 'printdesk-v2';
const APP_SHELL = [
  './',
  './index.html',
  './chat.html',
  './style.css',
  './config.js',
  './common.js',
  './shop.js',
  './chat.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];
const CDN_HOSTS = new Set(['cdn.jsdelivr.net', 'cdnjs.cloudflare.com']);

function cacheResponse(request, response) {
  if (!response.ok && response.type !== 'opaque') return Promise.resolve();
  return caches.open(CACHE_NAME)
    .then(cache => cache.put(request, response.clone()))
    .catch(error => console.error('PrintDesk cache update failed:', error));
}

function navigationCacheRequest(request) {
  const url = new URL(request.url);
  url.search = '';
  return new Request(url.href, { headers: request.headers });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      const shellRequest = navigationCacheRequest(request);
      event.respondWith(
        fetch(request)
          .then(response => cacheResponse(shellRequest, response).then(() => response))
          .catch(async () =>
            (await caches.match(request)) ||
            (await caches.match(shellRequest)) ||
            caches.match(new URL('./index.html', self.registration.scope).href))
      );
    } else {
      event.respondWith(
        fetch(request)
          .then(response => cacheResponse(request, response).then(() => response))
          .catch(() => caches.match(request))
      );
    }
    return;
  }

  if (CDN_HOSTS.has(url.hostname)) {
    event.respondWith(
      fetch(request)
        .then(response => cacheResponse(request, response).then(() => response))
        .catch(() => caches.match(request))
    );
  }
});

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
