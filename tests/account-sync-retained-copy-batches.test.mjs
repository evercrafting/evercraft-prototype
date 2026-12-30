import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createNativeCatalog} from '../account-sync/native-catalog.mjs';
import {createGuestAdoption} from '../account-sync/guest-adoption.mjs';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={subject:id(1),generation:1};
const card=n=>({s:'fixture-'+n,n:'Fixture card '+n,sid:id(n+1000),set:'abc',cn:String(n),fin:['nonfoil','foil']});
const row=n=>({...card(n),sid:null});
const deck=n=>({id:'deck-'+n,name:'Deck '+n,kind:'built',cmd:['fixture-'+(n*100+1)],cards:Object.fromEntries(Array.from({length:100},(_,i)=>['fixture-'+(n*100+i+1),1])),pr:{}});
const catalog=createNativeCatalog({readCard:key=>row(Number(key.slice(8))),findCard:()=>null,lookupExact:()=>{throw Error('Unbatched remote lookup');}});
const batch=async requests=>requests.map(q=>card(Number(q.collectorNumber)));
test('seven 100-card reviews use at most fourteen bounded exact requests; no writes before consent, then exact recheck',async()=>{
  const decks=Array.from({length:7},(_,n)=>deck(n));
  const sources=new Map(decks.map(d=>[d.id,{deck:d,pinned:false}]));
  const counts=[],progress=[],writes=[];
  const original=JSON.stringify(decks);
  const adoption=createGuestAdoption({currentScope:()=>scope,readGuestDeck:s=>sources.get(s),
    prepareDeck:(d,_source,{signal})=>catalog.prepareDeck(d,{signal,batchLookup:async (qs,opts)=>{
      assert.equal(opts.signal,signal);assert(!signal.aborted);counts.push(qs.length);return batch(qs);
    }}),enqueueGuestCopy:async (deckId,fingerprint,payload)=>{writes.push({deckId,fingerprint,payload});return {existing:false,record:{}};}});
  const review=await adoption.prepare(decks.map(d=>d.id),{onProgress:p=>progress.push(p)});
  assert.equal(review.decks.length,7);assert(review.decks.every(d=>d.cards===100));assert.deepEqual(counts,Array(7).fill([75,25]).flat());
  assert.deepEqual(progress,Array.from({length:7},(_,i)=>({index:i+1,total:7})));
  assert.equal(writes.length,0);
  await adoption.confirm({confirmationId:review.confirmationId,choice:'copy-privately'});
  assert.equal(writes.length,7);assert.equal(counts.length,28);
  for(const w of writes){assert.equal(w.payload.cards.length,100);assert(w.payload.cards.every(c=>c.printing_id&&c.finish==='nonfoil'));}
  assert.equal(JSON.stringify(decks),original);
});
test('selected printing, exact fallback and missing/wrong response stay fail-closed',async()=>{
  const d=deck(0),key=d.cmd[0];
  d.pr[key]={id:id(1001),set:'abc',cn:'1',finish:'foil'};
  const good=await catalog.prepareDeck(d,{batchLookup:batch});
  assert.equal(good(key,d.pr[key]).finish,'foil');assert.equal(good(key,d.pr[key]).printingId,id(1001));
  for(const corrupt of [rows=>[null,...rows.slice(1)], rows=>[{...rows[0],sid:id(9)},...rows.slice(1)], rows=>[{...rows[0],n:'Different',fin:['foil']},...rows.slice(1)], rows=>[{...rows[0],fin:['nonfoil']},...rows.slice(1)],rows=>rows.slice(1)]){
    await assert.rejects(catalog.prepareDeck(d,{batchLookup:async q=>corrupt(await batch(q))}),/Exact card identity or printing unavailable/);
  }
});
test('cancellation aborts verification; a late response cannot create a confirmation or write',async()=>{
  const d=deck(0);let release,observed,writes=0;
  const adoption=createGuestAdoption({currentScope:()=>scope,readGuestDeck:()=>({deck:d,pinned:false}),
    prepareDeck:(draft,_source,{signal})=>catalog.prepareDeck(draft,{signal,batchLookup:(qs,opts)=>{
      observed=opts.signal;return new Promise(resolve=>{release=()=>resolve(batch(qs));});
    }}),enqueueGuestCopy:async()=>{writes++;}});
  const pending=adoption.prepare([d.id]);while(!release)await Promise.resolve();
  adoption.cancel();assert(observed.aborted);release();
  await assert.rejects(pending);assert.equal(writes,0);
  await assert.rejects(adoption.confirm({choice:'copy-privately',confirmationId:id(9)}));
});
test('real shell batch port maps out-of-order results by exact identifiers, with no deck data transmitted',async()=>{
  const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const begin=src.indexOf('  async lookupExactBatch('),end=src.indexOf('  createView(guard,actions)',begin);
  assert(begin>0&&end>begin);
  const calls=[];
  const raw=n=>({id:id(n+1000),name:'Fixture card '+n,set:'abc',collector_number:String(n),finishes:['nonfoil']});
  const ctx={AbortController,DOMException,setTimeout,clearTimeout,h:{cardDB:{}},N:{cards:{'fixture-1':card(1)}},te:{},Wt:r=>({sid:r.id,n:r.name,set:r.set,cn:r.collector_number}),nt:n=>n.toLowerCase().replaceAll(' ','-'),
    Ee:async(url,req)=>{calls.push({url,body:JSON.parse(req.body)});return {data:[raw(2),raw(1)],not_found:[]};}};
  const port=vm.runInNewContext('({'+src.slice(begin,end)+'})',ctx);
  const result=await port.lookupExactBatch([{printingId:id(1001),setCode:'abc',collectorNumber:'1'},{printingId:null,setCode:'abc',collectorNumber:'2'}]);
  assert.equal(result[0].sid,id(1001));assert.equal(result[0].s,'fixture-1');assert.equal(result[1].sid,id(1002));
  assert.deepEqual(calls,[{url:'https://api.scryfall.com/cards/collection',body:{identifiers:[{id:id(1001)},{set:'abc',collector_number:'2'}]}}]);
  const wrong=await port.lookupExactBatch([{printingId:id(1001),setCode:'abc',collectorNumber:'1'},{printingId:null,setCode:'abc',collectorNumber:'3'}]);
  assert.equal(wrong[1],null);
});
