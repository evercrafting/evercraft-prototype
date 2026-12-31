import test from 'node:test';
import assert from 'node:assert/strict';
import {createGuestAdoption} from '../account-sync/guest-adoption.mjs';
import {createNativeCatalog} from '../account-sync/native-catalog.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={subject:id(1),generation:1};
const card=n=>({s:'card-'+n,n:'Fixture card '+n,sid:id(n+1000),set:'abc',cn:String(n),fin:['nonfoil','foil']});
const deck=n=>({id:'deck-'+n,name:'Fixture deck '+n,kind:'built',cmd:['card-'+(n*100+1)],cards:Object.fromEntries(Array.from({length:100},(_,i)=>['card-'+(n*100+i+1),1])),pr:{['card-'+(n*100+1)]:{id:id(n*100+1001),set:'abc',cn:String(n*100+1),finish:'foil'}}});
function setup(decks){
  const sources=new Map(decks.map(d=>[d.id,{deck:d,pinned:true}]));
  const writes=[],catalog=createNativeCatalog({readCard:key=>card(Number(key.slice(5))),findCard:()=>null,lookupExact:()=>{throw Error('Unexpected network')}});
  const adoption=createGuestAdoption({currentScope:()=>scope,readGuestDeck:id=>sources.get(id),prepareDeck:(d,_s,{signal})=>catalog.prepareDeck(d,{signal}),
    enqueueGuestCopy:async(deckId,fingerprint,payload)=>{writes.push({deckId,fingerprint,payload});return {existing:false,record:{}};},verifyGuestCopies:()=>{throw Error('Publication must never activate sync')}});
  return {adoption,writes,sources};
}
test('seven real legacy lists can publish without requiring a lossless history transfer; backup remains strict',async()=>{
  const ds=Array.from({length:7},(_,n)=>deck(n));
  ds[0].futureLegacyMetadata={anything:'private'};
  ds[1].cover={art:'https://legacy.invalid/cover.jpg'};
  ds[2].protect=['removed-card'];
  ds[3].commanderPlayProfile={oldVersion:true};
  ds[4].runs=[{large:'x'.repeat(2*1024*1024)}];
  ds[5].notes=['PRIVATE NOTE'];ds[6].tests=[{PRIVATE:'history'}];
  const before=JSON.stringify(ds),{adoption,writes}=setup(ds),ids=ds.map(d=>d.id);
  await assert.rejects(adoption.prepare(ids),error=>error.deckFailures.length===5&&error.deckFailures.some(f=>f.reason==='size'));
  assert.equal(writes.length,0);
  const review=await adoption.prepare(ids,{purpose:'publication'});
  assert.equal(review.decks.length,7);assert(review.decks.every(d=>d.cards===100));
  await assert.rejects(adoption.confirm({confirmationId:review.confirmationId,choice:'copy-privately'}));
  await assert.rejects(adoption.confirm({confirmationId:review.confirmationId,choice:'copy-decklist-privately',activate:true}));
  assert.equal(writes.length,0);
  await adoption.confirm({confirmationId:review.confirmationId,choice:'copy-decklist-privately'});
  assert.equal(writes.length,7);
  const initialIds=writes.map(w=>w.deckId);
  for(const {payload} of writes){
    assert.equal(payload.cards.length,100);
    assert.equal(payload.cards.filter(c=>c.commander).length,1);
    assert.equal(payload.cards.find(c=>c.commander).finish,'foil');
    assert.equal(payload.notes,'');
    assert.deepEqual(Object.keys(payload.details.native).sort(),['commanderOrder','pinned']);
    assert.equal(payload.details.native.pinned,false);
    assert.deepEqual(payload.versions,[]);
  }
  assert.equal(JSON.stringify(ds),before);
  const again=await adoption.prepare(ids,{purpose:'publication'});
  await adoption.confirm({confirmationId:again.confirmationId,choice:'copy-decklist-privately'});
  assert.deepEqual(writes.slice(7).map(w=>w.deckId),initialIds,'identical review must use the same durable receipt ID');
});
test('publication refuses incomplete, sample, unresolved or changed card lists before any write',async()=>{
  const d=deck(0),{adoption,writes}=setup([d]);
  for(const change of [
    ()=>{d.kind='sample';},()=>{d.kind='built';d.unresolved=['unknown'];},
    ()=>{delete d.unresolved;d.cards['card-100']=0;},
    ()=>{d.cards['card-100']=1;d.pr['card-1'].id=id(999);}
  ]){change();await assert.rejects(adoption.prepare([d.id],{purpose:'publication'}));}
  d.pr['card-1'].id=id(1001);
  const review=await adoption.prepare([d.id],{purpose:'publication'});
  d.cards['card-100']=0;
  await assert.rejects(adoption.confirm({confirmationId:review.confirmationId,choice:'copy-decklist-privately'}));
  assert.equal(writes.length,0);
});
