/* The app shell updates by version. Small deck tile images have their own cache. */
var V='ec5-mobilepolish14f', ART='ec5-tile-art-v1', SHELL=['./','index.html','app.js?v=5.0.mobilepolish14f','data5.js?v=5.0.mobilepolish14f','owner5.js?v=5.0.mobilepolish14f','styles.css?v=5.0.mobilepolish14f','fonts/inter.css','fonts/InterVariable-latin.woff2','brand/evercraft-logo-red.svg','brand/evercraft-icon-small-red.svg','brand/evercraft-wordmark-ivory.svg','icon-192.png','apple-touch-icon.png'];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(V).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    /^ec5-mobilepolish/.test(key) && key !== V
  ).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', function (event) {
  var request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || /\/v[234]\//.test(url.pathname)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.open(V).then(cache => cache.match('index.html'))));
    return;
  }
  var tileArt = /\/img\/(?:tiles\/[^/]+|t\/(?:gandalf-the-white|kaalia-of-the-vast|ghoulcaller-gisa)|(?:gandalf-the-white|kaalia-of-the-vast|ghoulcaller-gisa)-art)\.webp$/.test(url.pathname);
  if (!/\.(js|css|woff2|svg|png|webp|gif|json)$/.test(url.pathname)) return;
  var result = caches.open(tileArt ? ART : V).then(async function (cache) {
    var hit = await cache.match(request);
    if (hit) return {response: hit};
    var response = await fetch(request);
    var persist = response.ok ? cache.put(request, response.clone()) : undefined;
    return {response: response, persist: persist};
  });
  event.respondWith(result.then(entry => entry.response));
  event.waitUntil(result.then(entry => entry.persist).catch(() => {}));
});
