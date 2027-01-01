// A first visit has no stored Commander policy. When unauthenticated
// api.github.com reads are rate-limited (403/429), Game Changer badges must
// still come from the protected rules-data files served by
// raw.githubusercontent.com, and only when they match what the seal attests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {commanderBrowserFixture}=require('./support/commander-policy-browser.cjs');
const {bootPagesCommanderPolicy}=await import('../commander-policy/v1/pages-commander-runtime-v1.mjs');

const key='evercraft:commander-policy:last-verified:v1';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const appBuild=html.match(/"app\.js\?v=(5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?)/)[1];
const shellVersion=html.match(/<meta name="evercraft-shell-version" content="([^"]+)">/)[1];
const branch='https://raw.githubusercontent.com/evercrafting/evercraft-prototype/rules-data/';

function memoryStorage(){
 const store=new Map();
 globalThis.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 return store;
}
function transport(routes,{apiStatus=403}={}){
 return async url=>{url=String(url);
  if(new URL(url).hostname==='api.github.com')return new Response('{}',{status:apiStatus});
  const body=routes.get(url);
  return body?new Response(body,{status:200}):new Response('not found',{status:404});
 };
}
const boot=fetcher=>bootPagesCommanderPolicy({appBuild,shellVersion,fetcher});
function flip(routes,path){
 const next=new Map(routes),url=branch+path,bytes=Buffer.from(next.get(url));
 bytes[bytes.length-3]^=1;next.set(url,bytes);return next;
}

for(const apiStatus of [403,429]){
 test('first visit shows the verified Game Changer policy when api.github.com returns '+apiStatus,async()=>{
  const {routes}=await commanderBrowserFixture();
  const store=memoryStorage();
  const result=await boot(transport(routes,{apiStatus}));
  assert.equal(result.status,'current',result.reason);
  assert.equal(result.reader.status,'current');
  assert.ok(store.get(key),'the verified branch policy is remembered for this exact shell');
 });
}

test('first visit refuses rules-data bytes that differ from what the seal attests',async()=>{
 const {routes}=await commanderBrowserFixture();
 for(const path of ['commander/registry.json','commander/comprehensive.json','commander/seal.json','format-observation.json']){
  memoryStorage();
  const result=await boot(transport(flip(routes,path)));
  assert.notEqual(result.status,'current','tampered '+path);
 }
});

test('first visit refuses the branch policy when the sealed Pages revision serves another shell',async()=>{
 const {routes}=await commanderBrowserFixture();
 memoryStorage();
 const other=new Map(routes);
 for(const url of other.keys())if(url.endsWith('/index.html'))other.set(url,Buffer.from(html.replace(/<meta name="evercraft-shell-version" content="([^"]+)">/,'<meta name="evercraft-shell-version" content="ec5.0.release-other-shell">')));
 const result=await boot(transport(other));
 assert.notEqual(result.status,'current');
});

test('first visit without the rules-data branch files stays unavailable',async()=>{
 const {routes}=await commanderBrowserFixture();
 memoryStorage();
 const missing=new Map([...routes].filter(([url])=>!url.startsWith(branch)));
 const result=await boot(transport(missing));
 assert.notEqual(result.status,'current');
});
