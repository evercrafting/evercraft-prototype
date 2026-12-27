import test from 'node:test';
import assert from 'node:assert/strict';
import {projectProfileDeckPreview,createProfileDeckPreviewReader} from '../installed-social/installed-ui/profile-public-decks.mjs';
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const creatorId=id(1);
const card={printingId:id(8),oracleId:id(9),quantity:1,finish:'nonfoil'};
const deck=(n,owner=creatorId)=>({id:id(n),revision:1,format:'commander',title:'Public deck '+n,creator:{id:owner,name:'Fixture'},commanders:[card],cards:['PRIVATE SENTINEL'],viewer:{liked:true}});
const page=(...items)=>({items,next:null});
const context=()=>{const parent=new AbortController(),states=[];let active=true;
 return {parent,states,setCurrent(value){active=value;},options:{enabled:true,creatorId,signal:parent.signal,isCurrent:()=>active,onState:value=>states.push(value)}};};
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};}
test('project only verified bounded public previews, never totals or raw deck contents',()=>{
 const v=projectProfileDeckPreview(page(deck(10),deck(11),deck(12),deck(13)),creatorId);
 assert.equal(v.status,'ready');assert.equal(v.items.length,3);assert.equal(v.hasMore,true);
 assert.deepEqual(Object.keys(v.items[0]).sort(),['commanders','id','title']);
 assert.deepEqual(v.items[0].commanders,[{printingId:card.printingId,oracleId:card.oracleId,finish:'nonfoil'}]);
 assert(!JSON.stringify(v).includes('PRIVATE SENTINEL'));assert(!Object.hasOwn(v,'total'));
 assert(Object.isFrozen(v)&&Object.isFrozen(v.items)&&Object.isFrozen(v.items[0].commanders));
});
test('only confirmed empty is empty; a bounded page cursor is not a public-deck total',()=>{
 assert.deepEqual(projectProfileDeckPreview(page(),creatorId),{status:'empty',items:[],hasMore:false});
 assert.equal(projectProfileDeckPreview({items:[deck(10)],next:id(100)},creatorId).hasMore,true);
 assert.throws(()=>projectProfileDeckPreview({items:[],next:id(100)},creatorId));
});
test('fail closed on any cross-creator item including one beyond the preview, malformed page or duplicate',()=>{
 for(const value of [page(deck(10,id(2))),page(deck(10),deck(11),deck(12),deck(13,id(2))),page(deck(10),deck(10)),page({...deck(10),title:' '}),page({...deck(10),commanders:[{...card,quantity:2}]}),page({...deck(10),format:'standard'}),{items:[],next:'false'},null]){
   assert.throws(()=>projectProfileDeckPreview(value,creatorId));
 }
});
test('default off, missing lifecycle or revoked scope do not read the service',()=>{
 let calls=0;const ctx=context(),client={feed(){calls++;return page();}};
 assert.equal(createProfileDeckPreviewReader({...ctx.options,enabled:false,client}),null);
 assert.equal(createProfileDeckPreviewReader({...ctx.options,signal:undefined,client}),null);
 ctx.setCurrent(false);assert.equal(createProfileDeckPreviewReader({...ctx.options,client}),null);
 assert.equal(calls,0);assert.equal(ctx.states.length,0);
});
test('exact creator-filtered read, current preview only may open',async()=>{
 const ctx=context(),calls=[];
 const reader=createProfileDeckPreviewReader({...ctx.options,client:{async feed(filters,{signal}){calls.push({filters,signal});return page(deck(10));}}});
 await reader.refresh();assert.deepEqual(calls[0].filters,{creatorId,sort:'newest'});
 assert.equal(ctx.states.at(-1).status,'ready');assert.equal(reader.publicDeck(id(10)),id(10));
 assert.equal(reader.publicDeck(id(11)),null);assert.equal(reader.canBrowse(),false);
 ctx.parent.abort();assert.deepEqual(ctx.states.at(-1),{status:'hidden',items:[],hasMore:false});
 assert.equal(reader.publicDeck(id(10)),null);
});
test('refresh clears the previous result before a new request and both late response and route abort are fenced',async()=>{
 const ctx=context(),a=deferred(),b=deferred(),signals=[],client={feed(_,options){signals.push(options.signal);return signals.length===1?a.promise:b.promise;}};
 const reader=createProfileDeckPreviewReader({...ctx.options,client});
 const first=reader.refresh(),second=reader.refresh();
 assert.equal(signals[0].aborted,true);assert.equal(ctx.states.at(-1).status,'loading');
 b.resolve(page(deck(11)));await second;a.resolve(page(deck(10)));await first;
 assert.equal(reader.publicDeck(id(11)),id(11));assert.equal(reader.publicDeck(id(10)),null);
 ctx.parent.abort();assert.equal(ctx.states.at(-1).status,'hidden');
});
test('unconfirmed failures and cross-creator pages are unavailable, not falsely empty',async()=>{
 const ctx=context();let next=0;
 const reader=createProfileDeckPreviewReader({...ctx.options,client:{async feed(){if(next++===0)throw Error('offline');return page(deck(10,id(2)));}}});
 await reader.refresh();assert.equal(ctx.states.at(-1).status,'unavailable');
 await reader.refresh();assert.equal(ctx.states.at(-1).status,'unavailable');assert.equal(reader.publicDeck(id(10)),null);
});
test('revocation during a request or after rendering clears the exact profile preview',async()=>{
 const ctx=context(),wait=deferred();
 const reader=createProfileDeckPreviewReader({...ctx.options,client:{feed:()=>wait.promise}});
 const active=reader.refresh();ctx.setCurrent(false);wait.resolve(page(deck(10)));await active;
 assert.equal(ctx.states.at(-1).status,'hidden');
 const second=context(),r=createProfileDeckPreviewReader({...second.options,client:{feed:async()=>page(deck(10),deck(11),deck(12),deck(13))}});
 await r.refresh();assert.equal(r.canBrowse(),true);second.setCurrent(false);
 assert.equal(r.canBrowse(),false);assert.equal(second.states.at(-1).status,'hidden');
});
