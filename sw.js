/* Service worker: caches the app shell so the app opens instantly / offline.
 * API calls (script.google.com) are never cached here - data freshness is
 * handled in the app (last synced state is kept in localStorage).
 * Bump CACHE when you deploy a new version.
 */
var CACHE = 'splitapp-v1';
var SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css?v=1',
  './js/config.js?v=1', './js/split-engine.js?v=1', './js/core.js?v=1', './js/charts.js?v=1',
  './js/views-auth.js?v=1', './js/views-main.js?v=1', './js/views-expense.js?v=1', './js/views-group.js?v=1',
  './js/views-more.js?v=1', './js/main.js?v=1',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Network first, fall back to cache (so updates show up when online).
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (r) { return r || caches.match('./index.html'); });
  }));
});
