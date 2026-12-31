import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileCommunityDestinationClient} from '../installed-social/installed-ui/profile-community-destination-client.mjs';

const id=n=>'41000000-0000-4000-8000-'+String(n).padStart(12,'0');
const creator=id(1),other=id(2),publication=id(10),next=id(11);
const deck=(idValue=publication,owner=creator,revision=1)=>({id:idValue,creator:{id:owner},revision,
  title:'Published deck',format:'commander',commanders:[{printingId:id(8),oracleId:id(9),quantity:1,finish:'nonfoil'}]});
const page=(...items)=>({items,next:null});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function fixture(overrides={}){
  const controller=new AbortController(),calls=[];
  let current=true,admitted=true,loss=0,rows=page(deck()),result=deck(),read;
  const client={
    async feed(filters,options){calls.push(['feed',filters,options]);return rows;},
    async detail(id,options){calls.push(['detail',id,options]);return read?read():result;},
    async comments(id,params,options){calls.push(['comments',id,params,options]);return page();},
    async react(params,options){calls.push(['react',params,options]);return {enabled:true};},
    async preparePublication(){throw Error('Private library must not be exposed');}
  };
  const options={client,creatorId:creator,signal:controller.signal,isCurrent:()=>current,
    authorize:async()=>admitted,onAccessLost:()=>loss++,...overrides};
  return {adapter:createProfileCommunityDestinationClient(options),calls,controller,
    result(v){result=v;},rows(v){rows=v;},read(v){read=v;},retire(){current=false;},revoke(){admitted=false;},loss:()=>loss};
}
test('creator mode preserves exact creator through shared feed filtering and pagination',async()=>{
  const f=fixture(),s=new AbortController().signal;
  await f.adapter.feed({query:'decks',sort:'top',bracket:3},{signal:s});
  await f.adapter.feed({cursor:next,colors:['U'],sort:'newest'},{signal:s});
  assert.deepEqual(f.calls.map(x=>x[1]),[
    {query:'decks',sort:'top',bracket:3,creatorId:creator},
    {cursor:next,colors:['U'],sort:'newest',creatorId:creator}
  ]);
  assert.equal(f.calls[0][2].signal,s);
  assert.equal(f.adapter.preparePublication,undefined);
  assert.equal((await f.adapter.detail(publication)).id,publication);
  assert.equal(f.loss(),0);
});
test('creator filter cannot be replaced, and mixed-creator pages fail closed without rendering',async()=>{
  const a=fixture();
  await assert.rejects(a.adapter.feed({creatorId:other}),{status:404});
  assert.equal(a.calls.length,0);assert.equal(a.loss(),1);
  const b=fixture();b.rows(page(deck(),deck(next,other)));
  await assert.rejects(b.adapter.feed(),{status:404});
  assert.equal(b.loss(),1);
  await assert.rejects(b.adapter.feed(),{status:404});
  assert.equal(b.calls.length,1);
});
test('creator detail requires a loaded publication and fresh matching creator',async()=>{
  const a=fixture();
  await assert.rejects(a.adapter.detail(publication),{status:404});
  assert.equal(a.calls.length,0);
  const b=fixture();await b.adapter.feed();b.result(deck(publication,other));
  await assert.rejects(b.adapter.detail(publication),{status:404});
  assert.equal(b.loss(),1);
});
test('direct detail must be the exact preview publication and revision, never a second feed',async()=>{
  const a=fixture({publicationId:publication,revision:1});
  assert.equal((await a.adapter.detail(publication)).revision,1);
  assert.equal(a.calls.length,1);
  await assert.rejects(a.adapter.feed(),{status:404});
  assert.equal(a.calls.length,1);
  const b=fixture({publicationId:publication,revision:1});b.result(deck(publication,creator,2));
  await assert.rejects(b.adapter.detail(publication),{status:404});
  assert.equal(b.loss(),1);
  const c=fixture({publicationId:publication,revision:1});
  await assert.rejects(c.adapter.detail(next),{status:404});assert.equal(c.calls.length,0);
});
test('existing discussion and reactions reuse selected publication and original shared client',async()=>{
  const f=fixture({publicationId:publication,revision:1}),s=new AbortController().signal;
  await assert.rejects(f.adapter.comments(publication),{status:404});
  assert.equal(f.calls.length,0);
  await f.adapter.detail(publication,{signal:s});
  await f.adapter.comments(publication,{sort:'top'},{signal:s});
  await f.adapter.react({publicationId:publication,kind:'like',enabled:true},{signal:s});
  await assert.rejects(f.adapter.react({publicationId:next,kind:'like',enabled:true}),{status:404});
  assert.deepEqual(f.calls.map(x=>x[0]),['detail','comments','react']);
  assert.equal(f.calls[2][2].signal,s);
});
test('revocation and stale route reject before transport, or discard pending result and clear destination',async()=>{
  const a=fixture({publicationId:publication,revision:1});a.revoke();
  await assert.rejects(a.adapter.detail(publication),{status:404});
  assert.equal(a.calls.length,0);assert.equal(a.loss(),1);
  const b=fixture({publicationId:publication,revision:1}),d=deferred();
  b.read(()=>d.promise);const pending=b.adapter.detail(publication);
  await new Promise(r=>setImmediate(r));b.retire();d.resolve(deck());
  await assert.rejects(pending,{status:404});assert.equal(b.loss(),1);
});
test('aborted pending detail cannot restore the old profile or trigger a second access-loss transition',async()=>{
  const f=fixture({publicationId:publication,revision:1}),d=deferred();
  f.read(()=>d.promise);const pending=f.adapter.detail(publication);
  await new Promise(r=>setImmediate(r));f.controller.abort();d.resolve(deck());
  await assert.rejects(pending,{name:'AbortError'});assert.equal(f.loss(),0);
});
test('republished creator-list row is revalidated rather than opening a different revision',async()=>{
  const f=fixture();await f.adapter.feed();f.result(deck(publication,creator,2));
  await assert.rejects(f.adapter.detail(publication),{status:404});assert.equal(f.loss(),1);
});
test('same-publication detail refresh preserves existing admitted discussion actions',async()=>{
  const f=fixture({publicationId:publication,revision:1});
  await f.adapter.detail(publication);
  const d=deferred();f.read(()=>d.promise);const refresh=f.adapter.detail(publication);
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(await f.adapter.comments(publication),page());
  d.resolve(deck());await refresh;
  assert.equal(f.loss(),0);
});
test('failed fresh authorization closes the active destination instead of leaving stale rows',async()=>{
  const f=fixture({publicationId:publication,revision:1,authorize:async()=>{throw Error('Network unavailable');}});
  await assert.rejects(f.adapter.detail(publication),/Network unavailable/);
  assert.equal(f.calls.length,0);assert.equal(f.loss(),1);
});
