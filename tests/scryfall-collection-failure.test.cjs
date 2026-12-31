// Exercise the production rejection paths separately from deterministic
// visual snapshots. A failed remote lookup must not behave like a price or
// token success and must permit the existing retry/recovery behavior.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const part=(a,b)=>{
 const start=source.indexOf(a),end=source.indexOf(b,start);
 assert(start>=0&&end>start,a);return source.slice(start,end);
};
const uuid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const card={n:'Card',oid:uuid,s:'card'};
const collection='https://api.scryfall.com/cards/collection';
const response=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json',...headers}});
function fixture(fetcher){
 const calls=[],attempts=[],quotes=[],tokenUpdates=[];
 const env={
   AbortController,DOMException,Date,Response,setTimeout,clearTimeout,
   In:{next:{slow:0,fast:0},lock:0},fetch:(url,options)=>{calls.push([url,options]);return fetcher(url,options)},
   priceRunning:false,pricePending:new Map([[uuid,'exact']]),priceUUID:/^[a-f0-9-]{36}$/,
   priceWrite:false,priceRelated:new Map(),priceQuotes:new Map(),priceStoreKey:'prices',document:{hidden:false,querySelector:()=>null},navigator:{onLine:true},
   quoteUI:()=>{},planPriceRequests:()=>{},rememberPriceAttempt:(...args)=>attempts.push(args),rememberPriceRow:row=>quotes.push(row),
   ms:()=>[card],_: {seq:0,st:'idle',byCard:{},info:{},searchedArtwork:new Set()},
   Pa:c=>c.oid,on:()=>[],M:{base:'list'},No:()=>{},cacheTokenParts:(c,raw)=>{env._.byCard[c.oid]=raw.all_parts||[]},
   Po:()=>{},warmTokenArtwork:()=>{},zn:()=>tokenUpdates.push(env._.st),
   quickAddSelection:()=>null,Xl:()=>false
 };
 vm.createContext(env);
 vm.runInContext(part('function checkScryfallCooldown()','const DIGITAL_ONLY_SETS=')+
   part('async function fetchPrices()','window.addEventListener("online",()=>{quoteUI();planPriceRequests()})')+
   part('async function Ro(force)','function No(card,wanted)')+
   part('async function hydrateQuickAddCards(cards,signal)','function bindDecklistQuickAdd(input)'),env);
 return {env,calls,attempts,quotes,tokenUpdates};
}
test('background price collection access-control rejection settles without a fake quote',async()=>{
 const f=fixture(()=>Promise.reject(new TypeError('Fetch API cannot load '+collection+' due to access control checks.')));
 await f.env.fetchPrices();
 assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],collection);
 assert.deepEqual(f.attempts,[[uuid,false]]);assert.deepEqual(f.quotes,[]);
 assert.equal(f.env.pricePending.size,0);assert.equal(f.env.priceRunning,false);
 // Allow a leaked Promise rejection to reach the node:test unhandled-rejection
 // observer rather than installing an error suppression handler.
 await new Promise(resolve=>setImmediate(resolve));
});
test('malformed Scryfall JSON and malformed collection shape fail safely',async()=>{
 for(const upstream of [()=>new Response('{not-json',{status:200}),()=>response({object:'error'}),()=>response({data:'unexpected',not_found:[]})]){
   const f=fixture(upstream);
   await f.env.fetchPrices();
   assert.deepEqual(f.attempts,[[uuid,false]]);assert.equal(f.env.priceRunning,false);
   assert.deepEqual(f.quotes,[]);assert.equal(f.env.pricePending.size,0);
 }
});
test('429 observes Retry-After and suppresses another collection call during cooldown',async()=>{
 const f=fixture(()=>response({object:'error'},429,{'Retry-After':'30'}));
 const before=Date.now();await f.env.fetchPrices();
 assert(f.env.In.lock>=before+30000);assert(f.env.In.lock<=Date.now()+30000);
 f.env.pricePending.set(uuid,'exact');await f.env.fetchPrices();
 assert.equal(f.calls.length,1);assert.deepEqual(f.attempts,[[uuid,false],[uuid,false]]);
 assert.equal(f.env.priceRunning,false);
});
test('token collection CORS rejection becomes visible error, then successful retry resolves it',async()=>{
 let count=0;
 const f=fixture(()=>++count===1?Promise.reject(new TypeError('Fetch API cannot load '+collection+' due to access control checks.')):
   response({object:'list',data:[{oracle_id:uuid,name:'Card',all_parts:[]}],has_more:false,not_found:[]}));
 await f.env.Ro(false);
 assert.equal(f.env._.st,'error');assert.match(f.env._.err,/access control checks/);
 await f.env.Ro(true);
 assert.equal(f.env._.st,'ready');assert.equal(f.env._.err,'');
 assert.deepEqual(f.tokenUpdates,['error','ready']);assert.equal(f.calls.length,2);
});
test('quick-add hydration keeps original cards on collection fetch rejection',async()=>{
 const f=fixture(()=>Promise.reject(new TypeError('Fetch API cannot load '+collection+' due to access control checks.')));
 const cards=[card];
 assert.equal(await f.env.hydrateQuickAddCards(cards,new AbortController().signal),cards);
 assert.equal(f.calls.length,1);
});
test('a delayed direct Scryfall caller still receives the original rejection without a leaked event',async()=>{
 const failure=new TypeError('Fetch API cannot load '+collection+' due to access control checks.');
 const f=fixture(()=>Promise.reject(failure));
 const pending=f.env.Ee(collection);
 // A slow caller attaches its handler on a later task. The requester must
 // observe the original failure, without an earlier global unhandled event.
 await new Promise(resolve=>setImmediate(resolve));
 await assert.rejects(pending,error=>error===failure);
 assert.equal(f.calls.length,1);
 assert.deepEqual(f.quotes,[]);
});
