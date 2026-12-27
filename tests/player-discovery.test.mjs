import test from 'node:test';
import assert from 'node:assert/strict';
import {playerDiscoveryFilters,createPlayerDiscoveryReader,mountPlayerDiscovery} from '../installed-social/installed-ui/player-discovery.mjs';
const id=n=>'50000000-0000-4000-8000-'+String(n).padStart(12,'0');
const deck=(p,c,details={})=>({id:id(p),revision:1,format:'commander',title:'Deck '+p,creator:{id:id(c),name:'Player '+c,email:'private sentinel'},commanders:[{printingId:id(80),oracleId:id(81),quantity:1,finish:'nonfoil'}],colorIdentity:['W','U'],analysis:{bracket:3,strategyIds:['tokens']},cards:['private sentinel'],...details});
const page=(items,next=null)=>({items,next});
function fixture(){
 const parent=new AbortController(),views=[];let current=true;return {parent,views,revoke(){current=false;},options:{enabled:true,signal:parent.signal,isCurrent:()=>current,onState:v=>views.push(v)}};
}
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}
const tick=()=>new Promise(r=>setImmediate(r));
test('only admitted existing feed filters; colorless distinct from omitted; no caller identity injection',()=>{
 assert.deepEqual(playerDiscoveryFilters({colors:['U','W'],commanderId:id(81),strategy:'tokens',bracket:3}),{sort:'newest',colors:['W','U'],commanderId:id(81),strategy:'tokens',bracket:3});
 assert.deepEqual(playerDiscoveryFilters({colors:[]}),{sort:'newest',colors:[]});assert.deepEqual(playerDiscoveryFilters(),{sort:'newest'});
 for(const f of [{colors:['W','W']},{colors:['C']},{bracket:0},{strategy:'Tokens'},{commanderId:'handle'},{creatorId:id(1)},{sort:'top'},{query:'Name'}])assert.throws(()=>playerDiscoveryFilters(f));
});
test('default off, stale scope, and invalid filters make no feed call',async()=>{
 const f=fixture();let calls=0;const client={async feed(){calls++;return page([]);}};
 assert.equal(createPlayerDiscoveryReader({...f.options,client,enabled:false}),null);
 const r=createPlayerDiscoveryReader({...f.options,client});await r.update({creatorId:id(2)});assert.equal(f.views.at(-1).status,'unavailable');assert.equal(calls,0);
 f.revoke();await r.update();assert.equal(f.views.at(-1).status,'hidden');assert.equal(calls,0);
});
test('one exact matching public example per creator; verified self excluded; no private data or rank',async()=>{
 const f=fixture(),calls=[];const r=createPlayerDiscoveryReader({...f.options,ownCreatorId:id(1),client:{async feed(params){calls.push(params);return page([deck(10,2),deck(11,1),deck(12,2),deck(13,3)]);}}});
 await r.update({commanderId:id(81),colors:['W'],strategy:'tokens',bracket:3});
 const v=f.views.at(-1);assert.equal(v.status,'ready');assert.deepEqual(v.players.map(x=>[x.creatorId,x.deck.id]),[[id(2),id(10)],[id(3),id(13)]]);
 assert.deepEqual(calls,[{sort:'newest',commanderId:id(81),strategy:'tokens',bracket:3,colors:['W']}]);
 assert(!JSON.stringify(v).includes('private sentinel'));assert.deepEqual(Object.keys(v.players[0]).sort(),['creatorId','deck','name']);assert.equal(r.player(id(1)),null);
 assert(Object.isFrozen(v.players)&&Object.isFrozen(v.players[0]));f.parent.abort();assert.equal(r.player(id(2)),null);assert.equal(f.views.at(-1).status,'hidden');
});
test('reject complete page for nonmatching filter evidence, even after a valid record',async()=>{
 for(const [filter,bad] of [
  [{commanderId:id(81)},deck(11,3,{commanders:[{printingId:id(80),oracleId:id(82),quantity:1,finish:'nonfoil'}]})],
  [{strategy:'tokens'},deck(11,3,{analysis:null})],
  [{bracket:3},deck(11,3,{analysis:{bracket:4,strategyIds:['tokens']}})],
  [{colors:['W']},deck(11,3,{colorIdentity:['R']})],
  [{},deck(11,3,{creator:{id:'handle',name:'Unknown'}})]
 ]){
  const f=fixture(),r=createPlayerDiscoveryReader({...f.options,client:{feed:async()=>page([deck(10,2),bad])}});
  await r.update(filter);assert.equal(f.views.at(-1).status,'unavailable');assert.equal(r.player(id(2)),null);
 }
 const f=fixture(),r=createPlayerDiscoveryReader({...f.options,client:{feed:async()=>page([deck(10,2,{colorIdentity:[]})])}});
 await r.update({colors:[]});assert.equal(f.views.at(-1).status,'ready');
});
test('manual bounded pagination keeps first matching example and stable existing record, rejects cursor cycles and changed publication owner',async()=>{
 const f=fixture(),calls=[],pages=[page([deck(10,2)],id(90)),page([deck(10,2),deck(11,2),deck(12,3)],id(91)),page([deck(13,4)],id(92)),page([deck(14,5)],id(93))];
 const r=createPlayerDiscoveryReader({...f.options,client:{feed:async params=>{calls.push(params);return pages.shift();}}});
 await r.update();const original=f.views.at(-1).players[0];await r.more();assert.equal(f.views.at(-1).players[0],original);assert.equal(f.views.at(-1).players.length,2);
 await r.more();await r.more();assert.equal(f.views.at(-1).limited,true);assert.equal(f.views.at(-1).hasMore,false);await r.more();assert.equal(calls.length,4);
 assert.deepEqual(calls.map(x=>x.cursor),[undefined,id(90),id(91),id(92)]);
 for(const bad of [page([deck(12,3)],id(90)),page([deck(10,3)],null)]){
  const ctx=fixture(),responses=[page([deck(10,2)],id(90)),bad],reader=createPlayerDiscoveryReader({...ctx.options,client:{feed:async()=>responses.shift()}});
  await reader.update();await reader.more();assert.equal(ctx.views.at(-1).status,'unavailable');assert.equal(reader.player(id(2)),null);
 }
});
test('filter change, abort, permission failure and route revocation retire old results and pending requests',async()=>{
 const f=fixture(),a=deferred(),b=deferred(),calls=[],r=createPlayerDiscoveryReader({...f.options,client:{feed(params,{signal}){calls.push({params,signal});return calls.length===1?a.promise:b.promise;}}});
 const old=r.update({bracket:3}),fresh=r.update({colors:['W']});assert.equal(calls[0].signal.aborted,true);
 b.resolve(page([deck(12,3)]));await fresh;a.resolve(page([deck(10,2)]));await old;assert.equal(r.player(id(2)),null);assert.ok(r.player(id(3)));
 f.revoke();assert.equal(r.player(id(3)),null);assert.equal(f.views.at(-1).status,'hidden');
 const g=fixture();let count=0;const x=createPlayerDiscoveryReader({...g.options,client:{async feed(){if(count++===0)return page([deck(10,2)],id(90));throw Object.assign(Error('withdrawn'),{status:403});}}});
 await x.update();await x.more();assert.equal(g.views.at(-1).status,'unavailable');assert.equal(x.player(id(2)),null);
});
test('confirmed empty differs from unavailable and a page with only the verified self can load more',async()=>{
 const f=fixture(),pages=[page([deck(10,1)],id(90)),page([])],r=createPlayerDiscoveryReader({...f.options,ownCreatorId:id(1),client:{feed:async()=>pages.shift()}});
 await r.update();assert.equal(f.views.at(-1).status,'ready');assert.equal(f.views.at(-1).hasMore,true);assert.equal(f.views.at(-1).players.length,0);await r.more();assert.equal(f.views.at(-1).status,'empty');
});
function dom(){
 const doc={createElement:tag=>new Element(tag)};
 class Element{
  constructor(tag){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.parent=null;this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.textContent='';this.className='';}
  append(...items){for(const i of items){assert.equal(i.parent,null);i.parent=this;this.children.push(i);}}
  replaceChildren(...items){for(const i of this.children)i.parent=null;this.children=[];this.append(...items);}
  setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,fn){this.events[k]=fn;}
  click(){if(!this.disabled&&!this.hidden)this.events.click?.();}
  get isConnected(){return this===host||!!this.parent?.isConnected;}
 }
 const host=new Element('div'),find=(p,n=host)=>[...(p(n)?[n]:[]),...n.children.flatMap(c=>find(p,c))];
 return {host,find,button:text=>find(e=>e.tagName==='button'&&e.textContent===text)[0],names:()=>find(e=>e.className.includes('ec-player-discovery-name')).map(e=>e.textContent)};
}
test('mounted controls preserve rows and artwork while paging, open real IDs and clear on filter/revocation',async()=>{
 const ui=dom(),f=fixture(),pending=deferred(),calls=[],art=[],pages=[page([deck(10,2)],id(90)),pending.promise,page([deck(14,4)])];let apply;
 const view=mountPlayerDiscovery({...f.options,host:ui.host,client:{async feed(){return pages.shift();}},openFilters(_f,update){apply=update;},openCreator:value=>calls.push(['player',value]),openPublication:value=>calls.push(['deck',value]),renderArtwork(el,_cards,{signal}){assert(el.isConnected);art.push(signal);}});
 await tick();const original=ui.button('Player 2');original.click();ui.button('Deck 10').click();assert.deepEqual(calls,[['player',id(2)],['deck',id(10)]]);
 const more=ui.button('Load more');more.click();assert.equal(ui.button('Player 2'),original);assert.equal(original.disabled,true);assert.equal(art[0].aborted,false);pending.resolve(page([deck(11,2),deck(12,3)]));await tick();
 assert.equal(ui.button('Player 2'),original);assert.deepEqual(ui.names(),['Player 2','Player 3']);assert.equal(art.length,2);assert.equal(art[0].aborted,false);
 ui.button('Filters').click();assert.equal(typeof apply,'function');await apply({colors:['W']});assert.deepEqual(ui.names(),['Player 4']);assert(art[0].aborted&&art[1].aborted);original.click();assert.equal(calls.length,2);
 f.parent.abort();assert.equal(ui.host.hidden,true);assert.equal(ui.host.children.length,0);assert(art[2].aborted);view.dispose();
});
test('reused discovery host and detached actions do not cross filters or prior route lifetimes',async()=>{
 const ui=dom(),a=fixture(),b=fixture(),calls=[],stale=deferred();let requestSignal,n=0;
 const old=mountPlayerDiscovery({...a.options,host:ui.host,client:{feed(_p,{signal}){requestSignal=signal;return stale.promise;}},openFilters(){},openCreator:v=>calls.push(v),openPublication(){}});
 const fresh=mountPlayerDiscovery({...b.options,host:ui.host,client:{async feed(){return page([deck(10+n++,2)]);}},openFilters(){},openCreator:v=>calls.push(v),openPublication(){}});
 await tick();assert(requestSignal.aborted);const detached=ui.button('Player 2');await fresh.update({colors:['W']});detached.click();assert.deepEqual(calls,[]);
 stale.resolve(page([deck(15,3)]));a.parent.abort();await tick();assert.deepEqual(ui.names(),['Player 2']);ui.button('Player 2').click();assert.deepEqual(calls,[id(2)]);
 old.dispose();fresh.dispose();assert.equal(ui.host.hidden,true);
});
