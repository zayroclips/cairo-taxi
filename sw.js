/* Cairo Taxi 3.0 offline cache — GitHub Pages compatible
   Strategy: network-first for the page and code, cache fallback when offline.
   The cache name carries the build number: bump it on every deploy so an old
   cache can never outlive a new build. */
'use strict';
const CACHE_NAME = 'cairo-taxi-v3-2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './css/style.css',
  './js/loader.js',
  './js/carkit.js',
  './js/utils.js',
  './js/config.js',
  './js/save.js',
  './js/data.js',
  './js/audio.js',
  './js/map.js',
  './js/vehicles.js',
  './js/camera.js',
  './js/world.js',
  './js/traffic.js',
  './js/peds.js',
  './js/fx.js',
  './js/game.js',
  './js/ui.js',
  './js/main.js',
  './js/upgrade.js',
  './libs/three.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      // add one by one: a single missing file must not break the whole install
      Promise.all(CORE_ASSETS.map(url => cache.add(url).catch(() => null)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('cairo-taxi-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const NETWORK_FIRST = /\/(?:[^/?]+\.(?:html|js|css|json)|)$/i;

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // The page and its code are always asked for from the network first, so a new
  // deploy reaches the player on the next load. The cache is the offline fallback.
  if (request.mode === 'navigate' || NETWORK_FIRST.test(url.pathname)) {
    event.respondWith(
      fetch(request).then(response => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => caches.match(request).then(hit => hit || (request.mode === 'navigate' ? caches.match('./index.html') : null))
        .then(hit => hit || new Response('', {status: 503, statusText: 'Offline'})))
    );
    return;
  }

  // Images, fonts and the rest: cache first, refreshed in the background.
  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request).then(response => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => cached || new Response('', {status: 503, statusText: 'Offline'}));
      return cached || network;
    })
  );
});
