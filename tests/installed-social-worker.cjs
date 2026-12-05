const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const test=require('node:test');
const scope='https://evercrafting.github.io/evercraft-prototype/';
test('callback always uses the network, including offline; cross-origin Social requests bypass shell cache',async()=>{
  const handlers={},requests=[];let offline=false;
  const sandbox={URL,Request,Response,Promise,Map,Set,location:new URL(scope),self:{registration:{scope},addEventListener:(event,f)=>{handlers[event]=f}},
    caches:new Proxy({},{get(){throw Error('unexpected cache use')}}),
    fetch:async(req,options)=>{requests.push(options);if(offline)throw Error('offline');return new Response('callback');}};
  vm.runInNewContext(fs.readFileSync('sw.js','utf8'),sandbox);
  function dispatch(url){
    let result;handlers.fetch({request:new Request(url),respondWith(promise){result=promise;}});return result;
  }
  const callback=scope+'account-social-callback.html';
  assert.equal(await (await dispatch(callback)).text(),'callback');
  offline=true;await assert.rejects(dispatch(callback),/offline/);
  assert.deepEqual(requests.map(r=>r.cache),['no-store','no-store']);
  assert.equal(dispatch('https://evercraft-owner-social.evercraft-app.workers.dev/account/social/action'),undefined);
});
