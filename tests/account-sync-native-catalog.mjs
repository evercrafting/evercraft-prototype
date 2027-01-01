import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativeCatalog} from '../account-sync/native-catalog.mjs';
import {createGuestDeviceSource} from '../account-sync/guest-device-source.mjs';
import {contentFromNativeDeck} from '../account-sync/canonical-codec.mjs';
import {createGuestAdoption} from '../account-sync/guest-adoption.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const D=id(1),P=id(2),Q=id(3),A=id(4);
const base={s:'sol-ring',n:'Sol Ring',sid:P,set:'CMM',cn:'1',fin:['nonfoil'],tl:'Artifact'};
const alternate={...base,sid:Q,set:'LTR',cn:'001',fin:['foil','nonfoil']};
const source=(selected=null)=>({id:'guest',kind:'built',name:'Actual native shape',cards:{'sol-ring':1},cmd:[],pr:selected?{'sol-ring':selected}:{},notes:[],tests:[],runs:[]});
function setup(answer=alternate){
  const calls=[];
  const catalog=createNativeCatalog({readCard:key=>key===base.s?base:null,findCard:name=>name===base.n?base:null,
    lookupExact:async query=>{calls.push(query);return answer;}});
  return {catalog,calls};
}
test('actual native bundled and selected-print records convert to precise canonical identity, not guessed price/art fields',async()=>{
  const {catalog,calls}=setup(),deck=source(),resolver=await catalog.prepareDeck(deck);
  const row=contentFromNativeDeck({deckId:D,deck,resolveCard:resolver}).cards[0];
  assert.equal(row.printing_id,P);assert.equal(row.set_code,'cmm');assert.equal(row.collector_number,'1');assert.equal(row.finish,'nonfoil');assert.deepEqual(calls,[]);
  const chosen={id:Q,set:'ltr',cn:'001',finish:'foil',normal:'derived img',usd:4.2};
  const selected=source(chosen),prepared=await catalog.prepareDeck(selected);
  const saved=contentFromNativeDeck({deckId:D,deck:selected,resolveCard:prepared}).cards[0];
  assert.equal(saved.printing_id,Q);assert.equal(saved.collector_number,'001');assert.equal(saved.finish,'foil');
  assert.deepEqual(calls,[{printingId:Q,setCode:'ltr',collectorNumber:'001'}]);
  assert.throws(()=>prepared(base.s,{...chosen,finish:'nonfoil'}),/unavailable/);
});
test('reject catalog mismatch, wrong finish, wrong exact name, partial print and colliding slugs',async()=>{
  for(const bad of [{...alternate,sid:P},{...alternate,n:'Mana Crypt'},{...alternate,fin:['nonfoil']},{...alternate,cn:'1'}]){
    const {catalog}=setup(bad);
    await assert.rejects(catalog.prepareDeck(source({id:Q,set:'ltr',cn:'001',finish:'foil'})),/unavailable/);
  }
  const {catalog,calls}=setup();
  await assert.rejects(catalog.prepareDeck(source({set:'ltr',finish:'foil'})),/unavailable/);
  assert.deepEqual(calls,[]);
  const collision=createNativeCatalog({readCard:()=>({...base,n:'Other card'}),findCard:()=>null,lookupExact:async()=>alternate});
  await assert.rejects(collision.resolveRow({name:'Sol Ring',printing_id:Q,set_code:'ltr',collector_number:'001',finish:'foil'}),/unavailable/);
});
test('canonical projection preserves hosted selected casing/unspecified finish without substituting printing',async()=>{
  const {catalog}=setup();
  const result=await catalog.resolveRow({name:'Sol Ring',printing_id:Q,set_code:'LTR',collector_number:'001',finish:null});
  assert.equal(result.slug,'sol-ring');assert.equal(result.setCode,'LTR');assert.equal(result.printingId,Q);assert.equal(result.finish,null);assert.deepEqual(result.card,alternate);
});
test('legacy reader only reads persisted ec5 on demand, filters showcase, keeps cardDB/private fields separate, never writes',()=>{
  let reads=0;
  const deck=source(),raw=JSON.stringify({decks:{guest:deck,showcase:{...deck,id:'showcase',kind:'showcase'}},
    pins:['guest'],cardDB:{'sol-ring':base},profile:{private:'never expose'},shares:{private:'never expose'}});
  const p=createGuestDeviceSource({storage:{getItem:key=>{assert.equal(key,'ec5');reads++;return raw;},setItem(){throw Error('must never write');}}});
  assert.equal(reads,0);assert.deepEqual(p.list(),[{id:'guest',name:deck.name,kind:'built'}]);
  assert.deepEqual(Object.keys(p.readGuestDeck('guest')).sort(),['cardDB','deck','pinned']);
  assert.equal(p.readGuestDeck('guest').pinned,true);assert.throws(()=>p.readGuestDeck('showcase'));
  assert.throws(()=>createGuestDeviceSource({storage:{getItem:()=>'{bad'}}).list());
});
test('async exact catalog wait fences account withdrawal and changed persisted deck before guest confirmation',async()=>{
  let scope={subject:A,generation:1},deck=source({id:Q,set:'ltr',cn:'001',finish:'foil'}),writes=0,release,entered;
  const lookupGate=new Promise(r=>entered=r),wait=new Promise(r=>release=r);
  const catalog=createNativeCatalog({readCard:()=>base,findCard:()=>base,lookupExact:async()=>{entered();await wait;return alternate;}});
  const adoption=createGuestAdoption({currentScope:()=>scope,readGuestDeck:async()=>({deck:structuredClone(deck),pinned:false}),
    prepareDeck:catalog.prepareDeck,enqueueGuestCopy:async()=>{writes++;}});
  const review=adoption.prepare(['guest']);await lookupGate;deck.name='changed';release();
  await assert.rejects(review,/changed during review/);assert.equal(writes,0);
  const plan=await adoption.prepare(['guest']);scope={subject:id(5),generation:2};
  await assert.rejects(adoption.confirm({confirmationId:plan.confirmationId,choice:'copy-privately'}),/verified account/);
  assert.equal(writes,0);
});

test('legacy bundled card without sid resolves its original set/collector/finish exactly; name-only hosted row stays representable',async()=>{
  // Actual bundled data5 record shape: Gandalf has set/cn/fin and no sid.
  const legacy={s:'gandalf-the-white',n:'Gandalf the White',set:'LTR',cn:'19',fin:['nonfoil']};
  const calls=[],exact={...legacy,sid:Q};
  const catalog=createNativeCatalog({readCard:()=>legacy,findCard:()=>legacy,lookupExact:async key=>{calls.push(key);return exact;}});
  const deck={id:'guest',kind:'built',name:'Legacy bundled',cards:{[legacy.s]:1},cmd:[legacy.s],pr:{}};
  const resolver=await catalog.prepareDeck(deck);
  const content=contentFromNativeDeck({deckId:D,deck,resolveCard:resolver});
  assert.equal(content.cards[0].printing_id,Q);assert.equal(content.cards[0].collector_number,'19');
  assert.deepEqual(calls,[{printingId:null,setCode:'LTR',collectorNumber:'19'}]);
  const projected=await catalog.resolveRow({name:legacy.n,printing_id:null,set_code:null,collector_number:null,finish:null});
  assert.equal(projected.slug,legacy.s);assert.equal(projected.printingId,Q);
});

test('prefetchRows batches missing remote printings via lookupExactBatch and caches them for resolveRow',async()=>{
  const P1='33333333-3333-4333-8333-333333333331';
  const P2='33333333-3333-4333-8333-333333333332';
  const remote={
    [P1]:{s:'sol-ring',n:'Sol Ring',sid:P1,set:'cmm',cn:'1',fin:['nonfoil']},
    [P2]:{s:'arcane-signet',n:'Arcane Signet',sid:P2,set:'cmm',cn:'2',fin:['nonfoil','foil']}
  };
  let serialCalls=0;
  const batchCalls=[];
  const catalog=createNativeCatalog({
    readCard:()=>null,
    findCard:()=>null,
    lookupExact:async()=>{serialCalls++;throw Error('should not call serial lookupExact');},
    lookupExactBatch:async reqs=>{batchCalls.push(reqs);return reqs.map(q=>remote[q.printingId]??null);}
  });
  const rows=[
    {name:'Sol Ring',printing_id:P1,set_code:'cmm',collector_number:'1',finish:'nonfoil'},
    {name:'Arcane Signet',printing_id:P2,set_code:'cmm',collector_number:'2',finish:'foil'},
    {name:'Sol Ring',printing_id:P1,set_code:'cmm',collector_number:'1',finish:'nonfoil'}
  ];
  await catalog.prefetchRows(rows);
  assert.equal(batchCalls.length,1);
  assert.equal(batchCalls[0].length,2);
  const r1=await catalog.resolveRow(rows[0]);
  const r2=await catalog.resolveRow(rows[1]);
  assert.equal(r1.slug,'sol-ring');assert.equal(r2.slug,'arcane-signet');
  assert.equal(serialCalls,0);
  // Second prefetch for same rows hits cache and makes no new batch calls
  await catalog.prefetchRows(rows);
  assert.equal(batchCalls.length,1);
});

