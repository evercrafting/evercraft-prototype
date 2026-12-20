// Regression for the old-client Status module handoff; no network or account access.
const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {runInNewContext}=require('node:vm');
const scope='https://fixture.invalid/evercraft-prototype/';
const prior='ec5.0.release-fixture-prior';
const modulePath='installed-social/pages-client-messaging.mjs';
const worker=process.env.EC_STATUS_HANDOFF_WORKER||resolve(__dirname,'../sw.js');
function fixture(){
  const handlers={}, network=[];
  const self={registration:{scope},addEventListener:(type,fn)=>{handlers[type]=fn;}};
  let current;
  const caches={open:async version=>({match:async input=>{
    const url=typeof input==='string'?input:input.url;
    if(version===current&&url===scope+'__evercraft-shell-handoff')
      return new Response(JSON.stringify({id:'outgoing',from:prior}));
    if(url===scope+modulePath) return new Response(version===prior?'old module':'new module');
    return undefined;
  }})};
  current=runInNewContext(readFileSync(worker,'utf8')+'\nV',{
    self,caches,URL,Response,location:{origin:new URL(scope).origin},
    fetch:async req=>{network.push(req.url);return new Response('network module');}
  });
  async function request(clientId,path){
    let result;
    handlers.fetch({clientId,request:{url:scope+path,method:'GET',cache:'no-cache',mode:'cors',destination:'',headers:new Headers()},
      respondWith:value=>{result=value;},waitUntil:()=>{}});
    assert(result,'module must use shell-specific handler');
    return result;
  }
  return {request,network};
}
test('outgoing client receives only its exact previous Social module and refuses unpinned module',async()=>{
  const f=fixture();
  assert.equal(await (await f.request('outgoing',modulePath)).text(),'old module');
  const missing=await f.request('outgoing',modulePath+'?unpinned=1');
  assert.equal(missing.type,'error');
  assert.deepEqual(f.network,[]);
});
test('new or unbound client preserves current module cache and allowed current network fallback',async()=>{
  const f=fixture();
  assert.equal(await (await f.request('fresh',modulePath)).text(),'new module');
  assert.equal(await (await f.request('',modulePath+'?new=1')).text(),'network module');
  assert.deepEqual(f.network,[scope+modulePath+'?new=1']);
});
