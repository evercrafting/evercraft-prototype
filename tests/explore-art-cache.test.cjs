const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {runInNewContext}=require('node:vm');
const {join}=require('node:path');

const source=readFileSync(join(__dirname,'../sw.js'),'utf8');
const shellVersion=source.match(/^var V='([^']+)';/m)?.[1];
assert(shellVersion,'versioned shell identifier');
const checks={
  888:'0c14ca84bd3adf252c565d24262deaa3188f118d35f4bdda9df0fe666126fb92',
  1290:'57a708f1b26629414d96f1777e61659b8aa9d543fc9222c5a55ff28a7b3108fc',
  1674:'492a31e04d4f23f770b0be1334b979da4135ba25371b442180900e31d4254df3'
};
test('only the compact Explore variant is precached; all three reflect the approved export',()=>{
  const assets=runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}});
  assert.deepEqual(Array.from(assets.filter(x=>x.includes('/uncharted-seas-'))),['img/primary-3x2/uncharted-seas-888.webp','img/primary-3x2/uncharted-seas-1290.webp']);
  for(const [width,digest] of Object.entries(checks)){
    const name=join(__dirname,'../img/primary-3x2/uncharted-seas-'+width+'.webp');
    assert.equal(createHash('sha256').update(readFileSync(name)).digest('hex'),digest);
  }
});

test('Explore and New Releases never use stale launch-art or persistent-art bytes',async()=>{
  for(const scope of ['https://example.test/','https://example.test/evercraft-prototype/']){
    const handlers=new Map(), cachesRead=[], stores=new Map();
    let requests=0;
    const ctx={
      self:{registration:{scope},addEventListener:(n,h)=>handlers.set(n,h)},
      location:new URL(scope),URL,Request,Response,AbortSignal,
      caches:{async open(name){
        cachesRead.push(name);
        if(!stores.has(name))stores.set(name,new Map());
        const map=stores.get(name);
        return {
          async match(request){return map.get(request.url)?.clone()||
            (name!==shellVersion?new Response('stale prior artwork'):undefined);},
          async put(request,response){map.set(request.url,response);}
        };
      }},
      async fetch(req,opts){requests++;assert.equal(opts.cache,'reload');return new Response('approved artwork',{headers:{'cache-control':'public, max-age=600'}});}
    };
    runInNewContext(source,ctx);
    async function request(w,name="voyager"){
      let body;const pending=[];
      handlers.get('fetch')({
        request:new Request(scope+'img/primary-3x2/'+name+'-'+w+'.webp'),
        respondWith:r=>body=r,waitUntil:p=>pending.push(p)
      });
      await Promise.all(pending);
      return (await body).text();
    }
    assert.equal(await request(1290),'approved artwork');
    assert.equal(await request(1290),'approved artwork');
    assert.equal(await request(1674),'approved artwork');
    assert.equal(await request(1290,'uncharted-seas'),'approved artwork');
    assert.equal(await request(1290,'ancient-multiverse-gateway'),'approved artwork');
    assert.equal(await request(1290,'ancient-multiverse-gateway'),'approved artwork');
    assert.equal(await request(1290,'cosmic-vortex'),'approved artwork');
    assert.equal(await request(1290,'cosmic-vortex'),'approved artwork');
    assert.equal(await request(1290,'cosmic-vortex-painted'),'approved artwork');
    assert.equal(await request(1290,'cosmic-vortex-painted'),'approved artwork');
    assert.equal(requests,6);
    assert(cachesRead.every(name=>name===shellVersion));
  }
});

test('historic Voyager artwork remains intact for earlier client shells',()=>{
 const originals={888:'425f4b23f480d48786884f9fe3d24bfa845d31b06cffcbd000a51aaaf8f0a255',1290:'58bc2a70ccf03b3a66481460a5121ebc67616650d9f42b08fb1c9cb2b770943a',1674:'ebebb7618e831b457476c66837d5406ba3d3818de33411535bc4ebd55867e91e'};
 for(const [w,d] of Object.entries(originals))assert.equal(createHash('sha256').update(readFileSync(join(__dirname,'../img/primary-3x2/voyager-'+w+'.webp'))).digest('hex'),d);
});

test('historic Ancient Multiverse Gateway remains intact for earlier client shells',()=>{
 const digests={888:'c2402d87980bce647b12bedc99aa32653633fed02b17e36535452d57c8c6504a',1290:'b80ee2b79377e761909fa59befbb4d8f141bff908c1607075f56e4262902c67e',1674:'168fdda59182f9c8b608b51099263dc9e8832f5103d4086de87e34f96874fe06'};
 for(const [width,digest] of Object.entries(digests))assert.equal(createHash('sha256').update(readFileSync(join(__dirname,'../img/primary-3x2/ancient-multiverse-gateway-'+width+'.webp'))).digest('hex'),digest);
});

test('historic Cosmic Vortex remains intact for earlier installed shells',()=>{
 const digests={888:'3d96ce4f8a3662ff83b8fcc9bc0212cf278a663b719949f50d1fd918ae471e32',1290:'b6288af5f131b51d306b3c536c6105589d9a2837b314d2a165926799ecff6d27',1674:'024b0486aabef6bef4567de3a12cd1b95b51926c0cb8100c89fed17a8b3ad902'};
 for(const [width,digest] of Object.entries(digests))assert.equal(createHash('sha256').update(readFileSync(join(__dirname,'../img/primary-3x2/cosmic-vortex-'+width+'.webp'))).digest('hex'),digest);
});

test('New Releases renders the owner-approved smoother Cosmic Vortex artwork',()=>{
 const assets=runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}});
 assert.deepEqual(Array.from(assets.filter(x=>x.includes('/cosmic-vortex-painted-'))),['img/primary-3x2/cosmic-vortex-painted-888.webp','img/primary-3x2/cosmic-vortex-painted-1290.webp']);
 assert(!Array.from(assets).includes('img/primary-3x2/cosmic-vortex-888.webp'),'do not preload the previous vortex version');
 assert(!Array.from(assets).includes('img/primary-3x2/voyager-888.webp'),'do not preload historical Voyager');
 assert(!Array.from(assets).includes('img/primary-3x2/ancient-multiverse-gateway-888.webp'),'do not preload the superseded gateway');
 const digests={888:'c271868d7de9e3726091b2f0481ba80fa2a0dc536cd6caf5fc839ae3c3752426',1290:'ab0b2fde6212b61b504e959123811eea4a6967d882e3af84703af12a0fcb5358',1674:'5c398c400ad0a7b2371a8c986a196db518d826ac0bb6b6cc398b2f3e64dc73ab'};
 for(const [width,digest] of Object.entries(digests)){
  const bytes=readFileSync(join(__dirname,'../img/primary-3x2/cosmic-vortex-painted-'+width+'.webp'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
  assert(bytes.length<340000);
 }
 const app=readFileSync(join(__dirname,'../app.js'),'utf8');
 const html=readFileSync(join(__dirname,'../index.html'),'utf8');
 for(const code of [app,html]){
  assert.match(code,/new:"cosmic-vortex-painted"/);
  assert.match(code,/commanders:"moonlit-citadel"/);
  assert.doesNotMatch(code,/new:"(?:voyager|ancient-multiverse-gateway|cosmic-vortex)"/);
 }
 assert.match(app,/primaryArtwork\("new","magic-original-art",caption\)/);
 assert.match(app,/explore-art" src="img\/primary-3x2\/uncharted-seas-888\.webp"/);
});

test('Commander Discovery uses its approved Citadel without changing Explore or New Releases artwork',()=>{
 const assets=Array.from(runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}}));
 assert.deepEqual(assets.filter(x=>x.includes('/moonlit-citadel-')),['img/primary-3x2/moonlit-citadel-888.webp','img/primary-3x2/moonlit-citadel-1290.webp']);
 const digests={888:'49b4bfc34d72e86fc10814d049ac22da5771737f6b181fa4a3c5aea614fa3fe2',1290:'4a56d23903e6a247edb4b6e0a73e631b36e6e73b91ed8f497a073aad43f87872',1674:'9684d376079f3197c347ab6f8226eac74c4c6b9c0b873eaa83d4afe4e061a6d8'};
 for(const [width,digest] of Object.entries(digests))assert.equal(createHash('sha256').update(readFileSync(join(__dirname,'../img/primary-3x2/moonlit-citadel-'+width+'.webp'))).digest('hex'),digest);
});

test('Grimoire preview retains guarded route and prior artwork for rollback',()=>{
  const app=readFileSync(join(__dirname,'../app.js'),'utf8');
  assert.match(app,/const grimoireExploreDestination=\{href:"#\/collections",title:"Grimoire",icon:/);
  assert.match(app,/href:mountedCollectionsSurface\(\)\?grimoireExploreDestination.href:null/);
  assert(app.includes('role="link" aria-disabled="true" title="Coming soon"'));
  assert(app.includes('link.getAttribute("aria-disabled")==="true"'));
  const assets=runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}});
  assert(!Array.from(assets).includes('img/explore/ancient-codex-320.webp'),'superseded icon not precached');
  const artwork=readFileSync(join(__dirname,'../img/explore/ancient-codex-320.webp'));
  assert.equal(createHash('sha256').update(artwork).digest('hex'),'fa49ce018635e913d81e690a70646f2d12519adbd64078682d1fde483b9fb1f1');
  assert(artwork.length<48*1024,'Compact artwork must not penalize launch');
});


test('original Explore artwork remains intact for rollback and Inbox is an inert visual preview',()=>{
 const app=readFileSync(join(__dirname,'../app.js'),'utf8');
 const assets=Array.from(runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}}));
 const expected={
  'dragon-awakening':'a785f0bc9e4ec0b15500e3843b17dda239e4a4bd88fdd607389d4957179cd73f',
  'iron-crown':'61218f2e2012708e091943210d2494e4d5242212d4cda1080116b52db57d5847',
  'raven-courier':'2e209087d3afef1373cd513c490387c73972bcb56c9adab8384e517c01591061'
 };
 assert(app.includes('const inboxExploreDestination={href:null,title:"Inbox",icon:'));
 assert(app.includes('href:mountedCollectionsSurface()?grimoireExploreDestination.href:null},inboxExploreDestination,toolsExploreDestination]'));
 for(const [name,digest] of Object.entries(expected)){
  const path='img/explore/'+name+'-320.webp',bytes=readFileSync(join(__dirname,'../'+path));
  assert(!assets.includes(path),'superseded icon not precached');assert(!app.includes('src="'+path+'"'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);assert(bytes.length<48*1024);
 }
});

test('Explore applies scoped native iOS callout and drag suppression without changing route admission',()=>{
 const app=readFileSync(join(__dirname,'../app.js'),'utf8');
 const css=readFileSync(join(__dirname,'../styles.css'),'utf8');
 assert.match(css,/\.explore-choice\{[^}]*-webkit-touch-callout:none;[^}]*-webkit-user-drag:none;/);
 assert.match(css,/\.explore-choice :is\(\.explore-destination-icon,\.explore-destination-art,b\)\{[^}]*pointer-events:none;-webkit-touch-callout:none;/);
 assert.match(app,/<a class="explore-choice" draggable="false"/);
 for(const name of ["champagne-new-releases-v1","champagne-commander-discovery-v1","champagne-grimoire-v1","champagne-inbox-v1","silver-tools-v1"]){
  assert.match(app,new RegExp('img/explore/'+name+'\\.svg"[^>]*draggable="false"'));
 }
});

test('the exact EverCraft Silver White glyph set is cached and rendered as decorative artwork',()=>{
 const app=readFileSync(join(__dirname,'../app.js'),'utf8');
 const assets=Array.from(runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}}));
 const paths=["img/explore/champagne-new-releases-v1.svg","img/explore/champagne-commander-discovery-v1.svg","img/explore/champagne-grimoire-v1.svg","img/explore/champagne-inbox-v1.svg","img/explore/silver-tools-v1.svg"];
 const titles=['New Releases','Commander Discovery','Grimoire','Inbox','Tools'];
 for(let i=0;i<paths.length;i++){
  const path=paths[i],bytes=readFileSync(join(__dirname,'../'+path)),svg=bytes.toString('utf8');
  assert.equal(assets.filter(v=>v===path).length,1);
  assert(app.includes('title:"'+titles[i]+'",icon:\'<img class="explore-destination-art" src="'+path+'"'));
  assert(app.includes('src="'+path+'" width="320" height="320" alt="" decoding="async" draggable="false"'));
  assert.match(svg,/width="320" height="320" viewBox="0 0 80 80" fill="none" stroke="#ECECEE" stroke-width="2.25"/);
  assert.doesNotMatch(svg,/<(?:image|script|foreignObject|filter)\b|\bhref=/i);
  assert(bytes.length<1024,'compact local vector');
 }
 assert(app.includes('const exploreArtPaths='+JSON.stringify(paths)));
 assert.equal(new Set(paths.map(path=>readFileSync(join(__dirname,'../'+path),'utf8'))).size,5);
});
