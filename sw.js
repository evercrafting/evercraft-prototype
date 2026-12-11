/* Keep artwork between app-shell releases. */
var V='ec5.0.username2-library-heading1-social-header1-library-display1-tools-heading1-home-greeting-stack1-home-title-scale1-username-lowercase1-library-motion1-page-title-motion1-library-stationary-fade1-score-profile1-username-help1-score-spacing1-phone-signin2-red-header1-red-menu1-printing-save1-score-sheet1-token-grid1-overview-score1-in-app-feedback1-profile-save1-profile-confirm2-printing-dates1-scan-camera-recovery1-caesar-dm1-composer-focus1-manual-recommendations1-analyzer-beta1-save1-import-art1-upgrade-art1-guided-stack1-rules-slang1-cart-gap1-import-art-late1-public-invite1-fresh-share1-invite-copy1-invite-label1-native-share1-inbox-polish1-request-tabs1-add-friend1-qr-motion1-request-rows1-density1-verified-handle1-profile-gif-warm1-home-launch1-overview-cover-warm1-decklist-printing-warm1-commander-header-warm1-recent-price-link1-tcg-viewer1-tools-center1-camera-reopen1-social-return1-menu-focus1-drawer-back1-camera-pending1-shell-perf1-interactions1-persistence1-mobile-viewport1-visual-polish1-reliability1-network1-resources1-integrity1-scanresume1-a11y1-shell-assets1-security1-handoff1-messaging-bundle18-avatar-share1-presence1';
var ART='ec5-tile-art-v1';
// Match the classic script manifest and stylesheet in index.html.
const SHELL=[
  'score-lab/analyzer-beta.mjs?v=plan-beta-1',
  './',
  'index.html',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2',
  'installed-social/auth/settings.mjs?v=account-settings-session1',
  'installed-social/auth/app-account.mjs?v=phone-signin1',
  'installed-social/pages-client.mjs?v=account-entry1',
  'installed-social/pages-client.mjs?v=social-session-recovery1',
  'installed-social/device-renewal.mjs',
  'installed-social/feedback-form.mjs?v=installed-feedback3',
  'installed-social/installed-ui/friends.css?v=profile-layout1-composer-focus1-inbox-polish1-request-tabs1-add-friend1-qr-motion1-request-rows1-density1-social-return1-presence1',
  'installed-social/installed-ui/friends.mjs?v=profile-confirm2-inbox-polish1-request-tabs1-add-friend1-qr-motion1-request-rows1-verified-handle1-home-launch1-social-return1-drawer-back1',
  'installed-social/installed-ui/dm-wallpaper.mjs?v=dm-wallpaper1',
  'installed-social/installed-ui/profile-account.mjs?v=profile-confirm2',
  'installed-social/installed-ui/profile-account.mjs?v=profile-confirm2-request-tabs1',
  'installed-social/installed-ui/username-setup.mjs?v=username-lowercase1',
  'installed-social/installed-ui/installed-transport.mjs',
  'installed-social/installed-ui/friend-invite.mjs',
  'installed-social/installed-ui/message-interaction.mjs',
  'installed-social/social-actions.mjs',
  'combo-snapshot.js?v=3',
  'rules-interactions.js?v=6',
  'game-night-coach.js?v=5',
  'vendor/lz-string-1.5.0.min.js?v=1',
  'app.js?v=5.0.manual-recommendations1-analyzer-beta1-save1-import-art1-upgrade-art1-guided-stack1-rules-slang1-import-art-late1-public-invite1-fresh-share1-invite-copy1-invite-label1-native-share1-profile-gif-warm1-overview-cover-warm1-decklist-printing-warm1-commander-header-warm1-recent-price-link1-tcg-viewer1-camera-reopen1-menu-focus1-drawer-back1-camera-pending1-shell-perf1-interactions1-persistence1-mobile-viewport1-visual-polish1-reliability1-network1-resources1-integrity1-scanresume1-a11y1-shell-assets1-security1-handoff1',
  'data5.js?v=5.0.mobilepolish18i-headers62-synergy-art',
  'owner5.js?v=5.0.mobilepolish18i-headers62-synergy-art',
  'styles.css?v=5.0.in-app-feedback1-caesar-dm1-composer-focus1-guided-stack1-cart-gap1-invite-copy1-tools-center1-menu-focus1-drawer-back1-persistence1-mobile-viewport1-visual-polish1-reliability1-network1-resources1-integrity1-scanresume1-a11y1',
  'fonts/inter.css',
  'fonts/InterVariable-latin.woff2',
  'brand/evercraft-logo-ivory.svg',
  'brand/evercraft-icon-small-ivory.svg',
  'brand/evercraft-icon-small-red.svg',
  'brand/evercraft-wordmark-ivory.svg',
  'img/decks-cloud-canyon.webp',
  'img/decks-cloud-canyon-tall.webp',
  'img/home-citadel.webp',
  'img/deck-library.webp',
  'img/cards-masthead.webp',
  'img/magic-eclipse.webp',
  'img/ask-caesar.webp',
  'feed5.json?v=zeta-sale-details1',
  'printing-art.json?v=1',
  'printing-thumbnails.js?v=1',
  'upgrade-thumbnails.js?v=1',
  'icon-192.png',
  'apple-touch-icon.png',
  'installed-social/pages-client-messaging.mjs',
  'installed-social/installed-ui/group-dm-release.mjs?v=messaging2',
  'installed-social/installed-ui/friends-messaging.mjs?v=messaging8',
  'installed-social/pages-client-avatar.mjs',
  'installed-social/installed-ui/friends-avatar.mjs?v=avatar1-presence1',
  'installed-social/installed-ui/dm-shared-wallpaper.css',
  'installed-social/installed-ui/dm-shared-wallpaper.mjs',
  'installed-social/installed-ui/dm-wallpaper-messaging.mjs',
  'installed-social/installed-ui/message-interaction-messaging.mjs',
  'installed-social/installed-ui/dm-media-picker.mjs',
  'installed-social/installed-ui/realtime-feed.mjs',
  'installed-social/installed-ui/dm-media-transport.mjs',
  'installed-social/installed-ui/conversation-avatar.mjs',
  'installed-social/installed-ui/avatar-view.mjs',
  'installed-social/installed-ui/list-avatars.mjs',
  'installed-social/installed-ui/peer-avatar-share.mjs',
  'installed-social/installed-ui/profile-account-avatar.mjs',
  'installed-social/installed-ui/presence-ui.mjs',
  'installed-social/installed-ui/presence-source.mjs',
  'installed-social/installed-ui/presence-lifecycle.mjs',
  'installed-social/installed-ui/peer-avatar-share.css',
  'installed-social/installed-ui/catalog-client.mjs',
  'installed-social/installed-ui/group-dm-pane.mjs?v=groups6',
  'installed-social/installed-ui/group-dm-transport.mjs?v=groups6',
  'installed-social/installed-ui/group-dm-pane.css?v=groups6'
];
var OCR='ec5-ocr-v1';
var CARD_ART='ec5-card-art-v1', cardRequests=new Map(), cardWrites=0;
const LAUNCH_ART='ec5-launch-art-v1';
let launchWarmup=Promise.resolve();
function isLaunchArtwork(url) {
  const scope=new URL(self.registration.scope);
  if(url.username||url.password||(url.port&&url.origin!==scope.origin))return false;
  return url.origin===scope.origin&&url.pathname.startsWith(scope.pathname+'img/')||
    url.origin==='https://cards.scryfall.io'||
    (url.protocol==='https:'&&/^media[0-9]*\.giphy\.com$/.test(url.hostname));
}
async function warmLaunchArtwork(entries) {
  const urls=[];
  for(const entry of entries.slice(0,24)){
    if(typeof entry!=='string'||entry.length>2048)continue;
    try{
      const url=new URL(entry,self.registration.scope);
      if(isLaunchArtwork(url))urls.push(url.href);
    }catch(error){}
  }
  if(!urls.length)return;
  const cache=await caches.open(LAUNCH_ART);
  const existing=[await caches.open(ART),await caches.open(CARD_ART),await caches.open(V)];
  // The working set stays separate from the evictable, long-tail card cache.
  for(let i=0;i<urls.length;i+=3){
    await Promise.allSettled(urls.slice(i,i+3).map(async source=>{
      if(await cache.match(source))return;
      let response;
      for(const store of existing){
        response=await store.match(source);
        if(response)break;
      }
      if(!response)response=await fetch(source,{mode:'cors',credentials:'omit',signal:AbortSignal.timeout?.(8000)});
      if(response.ok&&response.headers.get('content-type')?.startsWith('image/')){
        const body=await response.blob();
        if(body.size<=2*1024*1024)await cache.put(source,new Response(body,{headers:{'Content-Type':response.headers.get('content-type')}}));
      }
    }));
  }
  const entriesInCache=await cache.keys();
  const excess=entriesInCache.length-36;
  if(excess>0){
    const current=new Set(urls);
    await Promise.all(entriesInCache.filter(entry=>!current.has(entry.url)).slice(0,excess).map(entry=>cache.delete(entry)));
  }
}
async function launchArtworkHit(request) {
  try { return await (await caches.open(LAUNCH_ART)).match(request); }
  catch(error) { return undefined; }
}
async function persistCardArtwork(cache, url, response) {
  try {
    await cache.put(url,response);
    if(++cardWrites%32===1){
      var entries=await cache.keys();
      await Promise.all(entries.slice(0,Math.max(0,entries.length-900)).map(entry=>cache.delete(entry)));
    }
  } catch(error) {}
}
async function cardArtwork(request) {
  var launchHit=await launchArtworkHit(request);
  if(launchHit)return {response:launchHit};

  var cache;
  try {
    cache=await caches.open(CARD_ART);
    var hit=await cache.match(request);
    if(hit)return {response:hit};
  } catch(error) {}

  var response;
  try {
    response=await fetch(request.url,{mode:'cors',credentials:'omit'});
  } catch(error) {
    return {response:await fetch(request)};
  }
  var persist;
  if(cache&&response.ok&&response.headers.get('content-type')?.startsWith('image/')){
    persist=persistCardArtwork(cache,request.url,response.clone());
  }
  return {response,persist};
}
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(V).then(cache => cache.addAll(SHELL.map(asset => new Request(asset,{cache:"reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    /^ec5(?:-|\.0\.)mobilepolish/.test(key) && key !== V
  ).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
function isScopedUrl(url,scope) {
  return url.origin===scope.origin&&url.pathname.startsWith(scope.pathname);
}
function fromAppWindow(client) {
  if(client?.type!=="window")return false;
  try{return isScopedUrl(new URL(client.url),new URL(self.registration.scope))}
  catch{return false}
}
function canCachePublicResponse(response) {
  return response.ok&&response.status!==206&&!response.redirected&&
    !/(?:^|,)\s*(?:private|no-store)\b/i.test(response.headers.get("cache-control")||"");
}
self.addEventListener("message",event=>{
  if(!fromAppWindow(event.source))return;
  if(event.data?.type==="shell-version")event.ports[0]?.postMessage(V);
  if(event.data?.type==="warm-launch-art"&&Array.isArray(event.data.urls)){
    launchWarmup=launchWarmup.then(()=>warmLaunchArtwork(event.data.urls)).catch(()=>{});
    event.waitUntil(launchWarmup);
  }
});
async function cachedLaunch(shell, networkResponse) {
  if(!shell) return networkResponse || Response.error();
  const notice=`<aside id="offline-shell-notice" aria-label="Connection status"
    style="position:fixed;z-index:500;right:12px;bottom:calc(env(safe-area-inset-bottom) + 96px);left:12px;max-width:30rem;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid #45495a;border-radius:12px;background:#171a24;color:#f3efe7;font:14px system-ui">
    <span role="status">Live site unavailable. Showing the saved version.</span>
    <button type="button" onclick="location.reload()" style="flex:none;min-height:44px;padding:0 10px;border:1px solid #777bd1;border-radius:8px;background:#28294b;color:#fff;font:inherit">Try again</button>
  </aside>`;
  const html=(await shell.text()).replace('</body>',notice+'</body>');
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
// Give a fresh page a short head start. A warm launch should not have to
// wait for a slow connection; the existing Worker upgrade flow owns the cache.
async function fastLaunch(request) {
  const controller=new AbortController();
  const network=fetch(request,{cache:'no-cache',signal:controller.signal}).catch(()=>null);
  const timedOut=Symbol('cached shell is ready');
  let timer;
  const quick=new Promise(resolve=>{timer=setTimeout(()=>resolve(timedOut),100);});
  try{
    let shell;
    try{shell=await (await caches.open(V)).match('index.html');}catch{}
    if(!shell){clearTimeout(timer);return (await network) || Response.error();}
    const first=await Promise.race([network,quick]);
    if(first===timedOut){controller.abort();return shell;}
    return first&&first.status<500 ? first : cachedLaunch(shell,first);
  }finally{clearTimeout(timer);}
}
self.addEventListener('fetch', function (event) {
  if (event.request.url.split(/[?#]/)[0] === new URL('account-social-callback.html', self.registration.scope).href) {
    event.respondWith(fetch(event.request, {cache:'no-store'}));
    return;
  }
  var request = event.request, url = new URL(request.url);
  if(request.method!=='GET'||request.cache==="no-store"||request.headers?.has("authorization"))return;
  var exactPrintingImage=url.origin==='https://api.scryfall.com'&&
    /^\/cards\/[^/]+\/[^/]+$/.test(url.pathname)&&url.searchParams.get('format')==='image';
  if(request.destination==='image'&&(url.origin==='https://cards.scryfall.io'||exactPrintingImage)){
    var job=cardRequests.get(request.url);
    if(!job){
      const result=cardArtwork(request);
      // Deliver the response as it streams. Keep sharing it until the cache write settles.
      const finished=result.then(entry=>entry.persist).catch(()=>{}).finally(()=>cardRequests.delete(request.url));
      job={result,finished};
      cardRequests.set(request.url,job);
    }
    event.respondWith(job.result.then(entry=>entry.response.clone()));
    event.waitUntil(job.finished);
    return;
  }
  if(request.destination==='image'&&url.origin!==location.origin&&isLaunchArtwork(url)){
    event.respondWith(launchArtworkHit(request).then(hit=>hit||fetch(request)));
    return;
  }
  const scope=new URL(self.registration.scope);
  if(!isScopedUrl(url,scope)||/\/v[234]\//.test(url.pathname))return;
  if (request.mode === 'navigate') {
    const isLaunch=url.pathname===scope.pathname||url.pathname===scope.pathname+'index.html';
    if(isLaunch){
      event.respondWith(fastLaunch(request));
    }else{
      event.respondWith(fetch(request,{cache:'no-cache'}).catch(()=>caches.open(V).then(cache=>cache.match('index.html'))));
    }
    return;
  }
  if(url.pathname.endsWith("/feed5.json")){
    const cache=caches.open(V);
    const live=fetch(request,{cache:"no-cache"}).then(response=>{
      if(!response.ok)throw new Error("Feed unavailable");
      const copy=canCachePublicResponse(response)?response.clone():null;
      return {response,persist:copy?cache.then(store=>store.put(request,copy)):undefined};
    }).catch(async error=>{
      const response=await (await cache).match(request);
      if(!response)throw error;
      return {response};
    });
    event.respondWith(live.then(result=>result.response));
    event.waitUntil(live.then(result=>result.persist).catch(()=>{}));
    return;
  }
  if(url.pathname.startsWith(new URL('installed-social/',self.registration.scope).pathname)&&url.pathname.endsWith('.mjs')){
    event.respondWith(caches.open(V).then(async cache=>await cache.match(request)||fetch(request)));
    return;
  }
  var localArt = /\/img\/.+\.webp$/.test(url.pathname);
  var ocrAsset=/\/vendor\/tesseract\/(?:[a-z.-]+\.js|eng\.traineddata\.gz)$/.test(url.pathname);
  const recommendationAsset=/\/upgrade-catalog-[0-5]\.bin$/.test(url.pathname);
  const scopedStatic = url.pathname.slice(new URL(self.registration.scope).pathname.length)+url.search;
  const pinnedModule = url.pathname.endsWith(".mjs") && SHELL.includes(scopedStatic);
  if (!pinnedModule && !ocrAsset && !recommendationAsset && !/\.(js|css|woff2|svg|png|webp|gif|json)$/.test(url.pathname)) return;
  var result = caches.open(ocrAsset ? OCR : localArt && !SHELL.includes(url.pathname.slice(new URL(self.registration.scope).pathname.length)) ? ART : V).then(async function (cache) {
    var hit = localArt&&await launchArtworkHit(request)||await cache.match(request);
    if (hit) return {response: hit};
    var response = await fetch(request);
    var persist = canCachePublicResponse(response) ? cache.put(request, response.clone()) : undefined;
    return {response: response, persist: persist};
  });
  event.respondWith(result.then(entry => entry.response));
  event.waitUntil(result.then(entry => entry.persist).catch(() => {}));
});

self.addEventListener("notificationclick",event=>{
  if(event.notification.data?.kind!=="evercraft-device-test")return;
  event.notification.close();
  const route=new URL("./#/new?notification-test=opened",self.registration.scope);
  event.waitUntil((async()=>{
    const open=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const client=open.find(client=>{
      const url=new URL(client.url);
      return url.origin===route.origin&&url.pathname===route.pathname;
    });
    if(client){
      try{
        const target=await client.navigate(route.href);
        if(target){await target.focus();return}
      }catch(error){}
    }
    await self.clients.openWindow(route.href);
  })());
});
