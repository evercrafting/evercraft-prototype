// After an app release, the published Commander seal still names the previous
// Pages revision until the protected renewal runs. Game Changer badges must
// keep showing from the policy this browser verified before, but only while
// the published policy artifacts are unchanged and verified; tampered policy
// bytes never produce a current policy.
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
const previousAppBuild=appBuild.replace(/release-[a-f0-9]{8}/,'release-00000000');
const previousShellVersion='ec5.0.release-previous-shell';
const previousIndex=html.replaceAll(shellVersion,previousShellVersion).replaceAll(appBuild,previousAppBuild);

function memoryStorage(){
 const store=new Map();
 globalThis.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 return store;
}
function transport(routes,{blockApi=false}={}){
 return async url=>{url=String(url);
  if(blockApi&&new URL(url).hostname==='api.github.com')return new Response('{}',{status:403});
  const body=routes.get(url);
  return body?new Response(body,{status:200}):new Response('not found',{status:404});
 };
}
function withPreviousShell(routes){
 const next=new Map(routes);
 for(const url of next.keys())if(url.endsWith('/index.html'))next.set(url,Buffer.from(previousIndex));
 return next;
}
async function verifiedOnPreviousBuild(routes){
 const store=memoryStorage();
 const result=await bootPagesCommanderPolicy({appBuild:previousAppBuild,shellVersion:previousShellVersion,fetcher:transport(withPreviousShell(routes))});
 assert.equal(result.status,'current','previous build verifies the published policy');
 const saved=JSON.parse(store.get(key));
 assert.equal(saved.appBuild,previousAppBuild);
 return store;
}

test('new app build keeps Game Changer policy while the seal for the new revision is pending',async()=>{
 const {routes}=await commanderBrowserFixture();
 const store=await verifiedOnPreviousBuild(routes);
 const before=store.get(key);
 const result=await bootPagesCommanderPolicy({appBuild,shellVersion,fetcher:transport(withPreviousShell(routes))});
 assert.equal(result.status,'current',result.reason);
 assert.equal(result.reader.status,'current');
 assert.equal(store.get(key),before,'the pending shell does not record itself as verified');
});

test('new app build without an earlier verified policy stays unavailable',async()=>{
 const {routes}=await commanderBrowserFixture();
 memoryStorage();
 const result=await bootPagesCommanderPolicy({appBuild,shellVersion,fetcher:transport(withPreviousShell(routes))});
 assert.notEqual(result.status,'current');
 assert.equal(result.reason,'incompatible-running-pages-shell');
});

test('tampered stored policy never carries Game Changer data into a new app build',async()=>{
 const {routes}=await commanderBrowserFixture();
 for(const part of ['seal','commander','comprehensive']){
  const store=await verifiedOnPreviousBuild(routes);
  const saved=JSON.parse(store.get(key));
  const bytes=Buffer.from(saved.payload[part],'base64');
  const at=bytes.indexOf(part==='commander'?'gameChanger':'"');
  bytes[at>=0?at:10]^=1;
  saved.payload[part]=bytes.toString('base64');
  store.set(key,JSON.stringify(saved));
  const result=await bootPagesCommanderPolicy({appBuild,shellVersion,fetcher:transport(withPreviousShell(routes))});
  assert.notEqual(result.status,'current','tampered stored '+part);
 }
});

test('tampered published policy is refused on a new app build',async()=>{
 const {routes}=await commanderBrowserFixture();
 await verifiedOnPreviousBuild(routes);
 const tampered=withPreviousShell(routes);
 for(const [url,body] of tampered){
  if(url.endsWith('/commander/registry.json')){const bytes=Buffer.from(body);bytes[bytes.length-3]^=1;tampered.set(url,bytes);}
 }
 const result=await bootPagesCommanderPolicy({appBuild,shellVersion,fetcher:transport(tampered)});
 assert.notEqual(result.status,'current');
});

test('changed published policy artifacts are not replaced by the earlier verified policy',async()=>{
 const {routes}=await commanderBrowserFixture();
 const store=await verifiedOnPreviousBuild(routes);
 // The stored copy claims different registry bytes than the verified publication.
 const saved=JSON.parse(store.get(key));
 const bytes=Buffer.from(saved.payload.commander,'base64');
 saved.payload.commander=Buffer.concat([bytes,Buffer.from(' ')]).toString('base64');
 store.set(key,JSON.stringify(saved));
 const result=await bootPagesCommanderPolicy({appBuild,shellVersion,fetcher:transport(withPreviousShell(routes))});
 assert.notEqual(result.status,'current');
});

test('same-build fallback on api.github.com 403 is unchanged',async()=>{
 const {routes}=await commanderBrowserFixture();
 const store=memoryStorage();
 assert.equal((await bootPagesCommanderPolicy({appBuild,shellVersion,fetcher:transport(routes)})).status,'current');
 assert.ok(store.get(key));
 assert.equal((await bootPagesCommanderPolicy({appBuild,shellVersion,fetcher:transport(routes,{blockApi:true})})).status,'current');
});
