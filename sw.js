/* Evercraft prototype service worker. Caches only this site's own static files so the app opens offline-tolerant.
   Never caches Scryfall API responses or anything cross-origin; HTML is network-first so a new build shows up on next open. */
var V='ec5-mobilepolish1',SHELL=['./','index.html','app.js?v=5.0.mobilepolish1','data5.js?v=5.0.mobilepolish1','owner5.js?v=5.0.mobilepolish1','styles.css?v=5.0.mobilepolish1','fonts/inter.css','fonts/InterVariable-latin.woff2','brand/evercraft-logo-red.svg','brand/evercraft-icon-small-red.svg','brand/evercraft-wordmark-ivory.svg','icon-192.png','apple-touch-icon.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(V).then(function(c){return c.addAll(SHELL)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==V}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){var r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/\/v[234]\//.test(u.pathname))return;
  if(r.mode==='navigate'){e.respondWith(fetch(r).catch(function(){return caches.match('index.html')}));return}
  if (/\/feed5\.json$/.test(u.pathname)) {
    var refresh = fetch(r, {cache:'no-cache'}).then(function(res) {
      if (!res.ok) throw new Error('Feed unavailable');
      return res;
    });
    var fallback = function() {
      return caches.match(r).then(function(cached) {
        return cached || Response.error();
      });
    };
    e.respondWith(refresh.catch(fallback));
    e.waitUntil(refresh.then(function(res) {
      var copy = res.clone();
      return caches.open(V).then(function(cache) { return cache.put(r, copy); });
    }).catch(function() {}));
    return;
  }
  e.respondWith(caches.match(r).then(function(hit){return hit||fetch(r).then(function(res){if(res.ok&&/\.(js|css|woff2|svg|png|webp|json)$/.test(u.pathname.split('?')[0])&&u.pathname.indexOf('/v2/')<0&&u.pathname.indexOf('/v3/')<0&&u.pathname.indexOf('/v4/')<0){var cp=res.clone();caches.open(V).then(function(c){c.put(r,cp)})}return res})}))});
