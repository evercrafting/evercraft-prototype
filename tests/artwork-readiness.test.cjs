const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const app=readFileSync('app.js','utf8'),worker=readFileSync('sw.js','utf8');
test('new release feed artwork is warmed when visible identities change, not just on the first feed',()=>{
 const first=app.indexOf('var magicThumbnailsWarmKey;'),last=app.indexOf('function releaseViewerEntry',first);
 let cards=['one'],releases={example:['art1']};
 const warm=[];
 const prepare=runInNewContext(app.slice(first,last)+'\n warmMagicThumbnails',{
  G:{},M:{base:'new',id:'revealed',q:{}},navigator:{connection:{}},magicReleaseTab:id=>id,Ma:()=>cards,oo:()=>{throw Error("speculative warming must not rank deck fit")},feedThumbnail:v=>v,
  releaseArtwork:releases,Zn:(urls,urgent)=>warm.push([Array.from(urls),urgent])
 });
 prepare();prepare();cards=['one','two'];prepare();releases.example=['art2'];prepare();
 assert.deepEqual(warm,[[['one'],true],[['art1'],undefined],[['one','two'],true],[['art1'],undefined],[['one','two'],true],[['art2'],undefined]]);
});
test('speculative image warmups are bounded and leave explicit image requests outside the admission cap',()=>{
 const first=app.indexOf('function Zn('),last=app.indexOf('function Qn(',first);
 const queue=[],issued=[],jobs={};
 const warm=runInNewContext(app.slice(first,last)+'\nZn',{
  Xa:queue,Ye:jobs,Ps:url=>url==='already',bn:(url,urgent)=>{issued.push([url,urgent]);queue.push(url);return Promise.resolve()}
 });
 const urls=['already',...Array.from({length:150},(_,i)=>'art'+i)];
 warm(urls,false);assert.equal(queue.length,12);
 warm(urls.map(v=>v+'high'),true);assert.equal(queue.length,32);
 assert.equal(issued.filter(v=>v[1]).length,20);
});
test('all bundled header and Explore icon assets use exact shell instead of old launch artwork',async()=>{
 const handlers=new Map(),cacheNames=[],stores=new Map();
 const version=worker.match(/^var V='([^']+)'/m)[1];
 const scope='https://example.test/evercraft/';
 const previous='ec5.0.release-prior-art';
 const marker=new Response(JSON.stringify({from:previous,ids:['prior']}),{headers:{'content-type':'application/json'}});
 const ctx={URL,Request,Response,AbortSignal,location:new URL(scope),
  self:{registration:{scope},addEventListener:(name,fn)=>handlers.set(name,fn)},
  caches:{async open(name){
   cacheNames.push(name);if(!stores.has(name))stores.set(name,new Map());
   return {match:async request=>{
    const url=typeof request==='string'?request:request.url;
    if(url===scope+'__evercraft-shell-handoff'&&name===version)return marker.clone();
    return stores.get(name).get(url)?.clone();
   },put:async (request,response)=>stores.get(name).set(request.url,response)};
  }},
  fetch:async(req,opts)=>{assert.equal(opts.cache,'reload');return new Response('current artwork',{headers:{'cache-control':'public, max-age=600'}})}
 };
 runInNewContext(worker,ctx);
 async function get(path,clientId){
  let body;const pending=[];
  handlers.get('fetch')({clientId,request:new Request(scope+path),respondWith:r=>body=r,waitUntil:p=>pending.push(p)});
  await Promise.all(pending);return await body;
 }
 const names=['img/primary-3x2/mountain-kingdom-888.webp','img/primary-3x2/golden-athenaeum-1674.webp',
  'img/explore/champagne-new-releases-v1.svg','img/explore/champagne-commander-discovery-v1.svg',
  'img/explore/champagne-grimoire-v1.svg','img/explore/champagne-inbox-v1.svg','img/explore/silver-tools-v1.svg'];
 for(const path of names){
  if(!stores.has(previous))stores.set(previous,new Map());
  stores.get(previous).set(scope+path,new Response('old shell artwork'));
  assert.equal(await (await get(path)).text(),'current artwork');
  assert.equal(await (await get(path)).text(),'current artwork');
  assert.equal(await (await get(path,'prior')).text(),'old shell artwork');
 }
 assert(!cacheNames.some(n=>n==='ec5-launch-art-v1'||n==='ec5-card-art-v1'));
});
