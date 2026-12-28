import test from 'node:test';
import assert from 'node:assert/strict';
import {connectProfileCommunityFromSharedLifecycle,connectInstalledProfileCommunity,attachInstalledProfileDecks,bindInstalledProfileDecks,hasInstalledProfileCommunityDemand,observeInstalledProfileCommunityDemand} from '../installed-social/installed-ui/profile-community-host.mjs';
const id=n=>'41000000-0000-4000-8000-'+String(n).padStart(12,'0');
const peer=id(2),subject=id(1);
const person={id:peer,relationship:'friend',discoverable:true};
const card={printingId:id(8),oracleId:id(9),quantity:1,finish:'nonfoil'};
const deck=(n,creator=peer)=>({id:id(n),format:'commander',revision:1,title:'Published '+n,creator:{id:creator},commanders:[card]});
const page=(...items)=>({items,next:null});
const tick=()=>new Promise(r=>setImmediate(r));
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function fixture(){
  const doc=new EventTarget();doc.hidden=false;const win=new EventTarget();win.document=doc;
  class El {
    constructor(tag){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.parent=null;this.hidden=false;this.className='';this.textContent='';this.handlers={};this.classList={add:v=>this.className=v};}
    insertBefore(child,ref){assert(!child.parent);child.parent=this;const i=this.children.indexOf(ref);this.children.splice(i<0?this.children.length:i,0,child);}
    append(...items){for(const item of items)this.insertBefore(item,null);}
    replaceChildren(...items){for(const item of this.children)item.parent=null;this.children=[];this.append(...items);}
    remove(){if(this.parent){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;}}
    querySelector(){return null;}
    setAttribute(){}
    addEventListener(k,fn){this.handlers[k]=fn;}
    click(){this.handlers.click?.();}
    get isConnected(){return this===container||!!this.parent?.isConnected;}
  }
  doc.createElement=tag=>new El(tag);
  const container=new El('article');
  const find=(test,el=container)=>[...(test(el)?[el]:[]),...el.children.flatMap(c=>find(test,c))];
  const parent=new AbortController();let profile=person,current=true,generation=0,admitted=true,policyVersion='fixture',rows=page(deck(10),deck(11),deck(12),deck(13));
  let fetchDetail=async value=>deck(Number(value.slice(-12)));
  const calls=[],opens=[],scopes=[];
  const options={container,profile:person,window:win,signal:parent.signal,isCurrent:()=>current,
    async readProfile(id,{signal}){calls.push(['profile',id,signal]);return profile;}};
  const client={
    async admission({signal}){calls.push(['admission',signal]);return admitted?{status:'admitted',generation:id(99),policyVersion}:{status:'unavailable'};},
    async feed(filters,{signal}){calls.push(['feed',filters,signal]);return rows;},
    async detail(id,opts){calls.push(['detail',id,opts.signal]);return fetchDetail(id,opts);}
  };
  const ports={enabled:true,client,currentContext:()=>({state:'member',subject,generation}),openPublication:(id,scope)=>{scopes.push(scope);opens.push(['deck',id,scope.creatorId]);},openCreator:(id,scope)=>{scopes.push(scope);opens.push(['creator',id]);},cardName:()=> 'Fixture commander'};
  return {parent,win,doc,container,options,ports,calls,opens,scopes,buttons:()=>find(e=>e.tagName==='button'),text:()=>find(e=>e.textContent).map(e=>e.textContent).join(' '),
    private(){profile={...person,discoverable:false}},public(){profile=person},switchAccount(){generation++},revoke(){admitted=false},restore(){admitted=true},
    withdraw(){rows=page()},republish(){const updated={...deck(10),revision:2,title:'Updated publication'};rows=page(updated,deck(11),deck(12),deck(13));fetchDetail=async()=>updated;},changePolicy(){policyVersion='updated';},detail(fn){fetchDetail=fn},retire(){current=false}};
}
test('default-off and private profile do not mount, request admission, or touch any deck data',()=>{
 const f=fixture();
 assert.equal(attachInstalledProfileDecks(f.options),null);
 assert.equal(connectInstalledProfileCommunity({...f.ports,enabled:false}),null);
 const c=connectInstalledProfileCommunity(f.ports);
 try{assert.equal(attachInstalledProfileDecks({...f.options,profile:{...person,discoverable:false}}),null);
  assert.equal(f.container.children.length,0);assert.equal(f.calls.length,0);}
 finally{c.dispose();}
});
test('fresh authenticated profile and exact creator admission precede feed and detail/creator destinations',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();
  assert.deepEqual(f.calls.map(x=>x[0]),['profile','admission','feed']);
  assert.deepEqual(f.calls[2][1],{creatorId:peer,sort:'newest'});
  assert.match(f.text(),/Published 10/);assert.doesNotMatch(f.text(),/Published 13/);
  f.buttons()[1].click();await tick();
  assert.deepEqual(f.calls.slice(3).map(x=>x[0]),['profile','admission','detail']);
  assert.deepEqual(f.opens,[['deck',id(10),peer]]);
  f.buttons()[0].click();await tick();
  assert.deepEqual(f.opens,[['deck',id(10),peer],['creator',peer]]);
 }finally{c.dispose();}
});
test('revoked or private profile synchronously removes old preview and prevents stale navigation',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();const stale=f.buttons()[1];
  f.private();f.win.dispatchEvent(new Event('focus'));
  assert.doesNotMatch(f.text(),/Published 10/);stale.click();await tick();
  assert.equal(f.opens.length,0);assert.equal(f.calls.filter(c=>c[0]==='feed').length,1);
  f.public();c.invalidate();await tick();assert.match(f.text(),/Published 10/);
  f.revoke();c.invalidate();await tick();assert.doesNotMatch(f.text(),/Published 10/);
 }finally{c.dispose();}
});
test('withdrawn or mismatched detail never opens; refresh retires stale rows',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();
  f.withdraw();f.detail(async()=>{throw Error('not found')});
  f.buttons()[1].click();await tick();assert.match(f.text(),/No public decks yet/);
  assert.equal(f.opens.length,0);
 }finally{c.dispose();}
 const b=fixture(),d=connectInstalledProfileCommunity(b.ports);
 try{attachInstalledProfileDecks(b.options);await tick();b.detail(async()=>deck(10,id(3)));b.buttons()[1].click();await tick();assert.equal(b.opens.length,0);}
 finally{d.dispose();}
});
test('account generation change, aborted route and late detail cannot transfer content or navigate',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();
  const result=deferred();f.detail(()=>result.promise);
  f.buttons()[1].click();await tick();
  f.switchAccount();f.win.dispatchEvent(new Event('evercraft:account-changed'));
  assert.equal(f.container.children.length,0);result.resolve(deck(10));await tick();assert.equal(f.opens.length,0);
  const reads=f.calls.length;c.invalidate();assert.equal(f.calls.length,reads);
 }finally{c.dispose();}
 const b=fixture(),d=connectInstalledProfileCommunity(b.ports);
 try{attachInstalledProfileDecks(b.options);await tick();b.parent.abort();assert.equal(b.container.children.length,0);}
 finally{d.dispose();}
});
test('document hidden immediately retires rows; resumed route rechecks the exact profile',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{attachInstalledProfileDecks(f.options);await tick();assert.match(f.text(),/Published 10/);
  f.doc.hidden=true;f.doc.dispatchEvent(new Event('visibilitychange'));assert.doesNotMatch(f.text(),/Published 10/);
  f.private();f.doc.hidden=false;f.doc.dispatchEvent(new Event('visibilitychange'));await tick();
  assert.equal(f.calls.filter(c=>c[0]==='feed').length,1);assert.doesNotMatch(f.text(),/Published 10/);}
 finally{c.dispose();}
});

test('already open profile remains absent until shared service connects, then mounts without a second navigation',async()=>{
 const f=fixture();
 const route=bindInstalledProfileDecks(f.options);
 assert(route);assert.equal(f.container.children.length,0);assert.equal(f.calls.length,0);
 const c=connectInstalledProfileCommunity(f.ports);
 try{await tick();assert.match(f.text(),/Published 10/);
  assert.deepEqual(f.calls.map(x=>x[0]),['profile','admission','feed']);
  c.invalidate();await tick();assert.equal(f.container.children.length,1);
  assert.equal(f.calls.filter(x=>x[0]==='feed').length,2);
 }finally{route.dispose();c.dispose();}
});
test('unadmitted route intent never retains an aborted or private profile on later connection',async()=>{
 const f=fixture(),b=fixture(),privateRoute=fixture();
 assert.equal(bindInstalledProfileDecks({...privateRoute.options,profile:{...person,discoverable:false}}),null);
 const old=bindInstalledProfileDecks(f.options),current=bindInstalledProfileDecks(b.options);
 f.parent.abort();
 const c=connectInstalledProfileCommunity(b.ports);
 try{await tick();assert.equal(f.calls.length,0);assert.equal(f.container.children.length,0);
  assert.equal(privateRoute.calls.length,0);assert.match(b.text(),/Published 10/);
 }finally{old.dispose();current.dispose();c.dispose();}
});
test('disconnect immediately clears shelf, same-scope reconnect reauthorizes; new member generation cannot revive old route',async()=>{
 const f=fixture(),route=bindInstalledProfileDecks(f.options),c=connectInstalledProfileCommunity(f.ports);
 let next;
 try{await tick();assert.match(f.text(),/Published 10/);
  c.dispose();assert.equal(f.container.children.length,0);
  next=connectInstalledProfileCommunity(f.ports);await tick();assert.match(f.text(),/Published 10/);
  assert.equal(f.calls.filter(x=>x[0]==='feed').length,2);
  next.dispose();f.switchAccount();next=connectInstalledProfileCommunity(f.ports);await tick();
  assert.equal(f.container.children.length,0);assert.equal(f.calls.filter(x=>x[0]==='feed').length,2);
 }finally{route.dispose();next?.dispose();c.dispose();}
});
test('route repaint or expired current-profile fence retires the pending connection before service admission',async()=>{
 const f=fixture(),b=fixture(),old=bindInstalledProfileDecks(f.options),retired=bindInstalledProfileDecks(b.options);
 old.dispose();b.retire();
 const c=connectInstalledProfileCommunity(f.ports);
 try{await tick();assert.equal(f.calls.length,0);assert.equal(b.calls.length,0);
  assert.equal(f.container.children.length,0);assert.equal(b.container.children.length,0);
 }finally{retired.dispose();c.dispose();}
});

test('republished revision refreshes the preview rather than opening a different list from a stale row',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();const old=f.buttons()[1];
  f.republish();old.click();await tick();
  assert.equal(f.opens.length,0);assert.match(f.text(),/Updated publication/);
  old.click();await tick();assert.equal(f.opens.length,0);
  f.buttons()[1].click();await tick();assert.deepEqual(f.opens,[['deck',id(10),peer]]);
 }finally{c.dispose();}
});
test('policy change without generation change requires a fresh admitted preview before opening',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();f.changePolicy();
  f.buttons()[1].click();await tick();
  assert.equal(f.opens.length,0);assert.equal(f.calls.filter(x=>x[0]==='detail').length,0);
  assert.equal(f.calls.filter(x=>x[0]==='feed').length,2);
  f.buttons()[1].click();await tick();assert.deepEqual(f.opens,[['deck',id(10),peer]]);
 }finally{c.dispose();}
});

test('boolean demand only covers current public profile routes; no secondary transport or private route read',async()=>{
 const a=fixture(),b=fixture(),privateRoute=fixture(),events=[];
 const unsubscribe=observeInstalledProfileCommunityDemand(value=>events.push(value));
 let first,second;
 try{
  assert.deepEqual(events,[false]);assert.equal(hasInstalledProfileCommunityDemand(),false);
  assert.equal(bindInstalledProfileDecks({...privateRoute.options,profile:{...person,discoverable:false}}),null);
  await tick();assert.deepEqual(events,[false]);
  first=bindInstalledProfileDecks(a.options);assert.equal(hasInstalledProfileCommunityDemand(),true);
  await tick();assert.deepEqual(events,[false,true]);
  second=bindInstalledProfileDecks(b.options);await tick();assert.deepEqual(events,[false,true]);
  a.parent.abort();await tick();assert.deepEqual(events,[false,true]);
  b.retire();assert.equal(hasInstalledProfileCommunityDemand(),false);
  second.dispose();await tick();assert.deepEqual(events,[false,true,false]);
  assert.equal(a.calls.length+b.calls.length+privateRoute.calls.length,0);
 }finally{first?.dispose();second?.dispose();unsubscribe();}
});
test('same-turn profile repaint coalesces demand while the old route is immediately retired',async()=>{
 const a=fixture(),b=fixture(),events=[],unsubscribe=observeInstalledProfileCommunityDemand(value=>events.push(value));
 let old,next;
 try{
  old=bindInstalledProfileDecks(a.options);await tick();
  assert.deepEqual(events,[false,true]);
  old.dispose();assert.equal(hasInstalledProfileCommunityDemand(),false);
  next=bindInstalledProfileDecks(b.options);assert.equal(hasInstalledProfileCommunityDemand(),true);
  await tick();assert.deepEqual(events,[false,true]);
  unsubscribe();next.dispose();await tick();assert.deepEqual(events,[false,true]);
 }finally{old?.dispose();next?.dispose();unsubscribe();}
});
test('the existing shared admission owner may respond to profile demand without opening Commander first',async()=>{
 const f=fixture(),events=[];let connection,route;
 const unsubscribe=observeInstalledProfileCommunityDemand(demand=>{
  events.push(demand);
  if(demand)connection=connectInstalledProfileCommunity(f.ports);
  else{connection?.dispose();connection=null;}
 });
 try{
  route=bindInstalledProfileDecks(f.options);
  assert.equal(f.calls.length,0);await tick();
  assert.match(f.text(),/Published 10/);
  assert.deepEqual(f.calls.map(x=>x[0]),['profile','admission','feed']);
  f.parent.abort();assert.equal(f.container.children.length,0);
  await tick();assert.deepEqual(events,[false,true,false]);assert.equal(connection,null);
 }finally{route?.dispose();connection?.dispose();unsubscribe();}
});

test('profile hands the common destination a current exact-publication client and a fresh authorization fence',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();f.buttons()[1].click();await tick();
  const scope=f.scopes[0];assert(scope);assert.equal(scope.creatorId,peer);
  assert.equal(scope.publicationId,id(10));assert.equal(scope.revision,1);assert.equal(scope.isCurrent(),true);
  assert.equal(scope.container,f.container);assert.equal(scope.signal.aborted,false);
  const before=f.calls.length;
  assert.equal((await scope.client.detail(id(10))).id,id(10));
  assert.deepEqual(f.calls.slice(before).map(x=>x[0]),['profile','admission','detail']);
  f.changePolicy();await assert.rejects(scope.client.detail(id(10)),{status:404});await tick();
  assert.equal(scope.signal.aborted,true);assert.equal(scope.isCurrent(),false);
  assert.match(f.text(),/Published 10/);
 }finally{c.dispose();}
});
test('creator destination carries the profile filter through new common feed searches and aborts on route return',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();f.buttons()[0].click();await tick();
  const scope=f.scopes[0];assert(scope);assert.equal(scope.publicationId,undefined);
  const row=await scope.client.feed({query:'zombies',sort:'top'});
  assert.equal(row.items[0].creator.id,peer);
  assert.deepEqual(f.calls.at(-1)[1],{query:'zombies',sort:'top',creatorId:peer});
  scope.returnToProfile();assert.equal(scope.signal.aborted,true);await tick();
  await assert.rejects(scope.client.feed(),{name:'AbortError'});
 }finally{c.dispose();}
});
test('superseded destination cannot read or return over the newer profile destination',async()=>{
 const f=fixture(),c=connectInstalledProfileCommunity(f.ports);
 try{
  attachInstalledProfileDecks(f.options);await tick();
  f.buttons()[1].click();await tick();const first=f.scopes[0];
  f.buttons()[0].click();await tick();const second=f.scopes[1];
  assert.equal(first.isCurrent(),false);assert.equal(first.signal.aborted,true);assert.equal(second.isCurrent(),true);
  const before=f.calls.length;
  await assert.rejects(first.client.detail(id(10)),{name:'AbortError'});
  first.returnToProfile();assert.equal(f.calls.length,before);
  await second.client.feed();assert.equal(second.isCurrent(),true);
 }finally{c.dispose();}
});

function sharedLifecycleFixture(f){
 let receipt={status:'admitted',generation:id(99),policyVersion:'fixture'},mounts=[];
 const mountCommon=()=>{throw Error('The admitted navigation owns the common mount');};
 const cardName=()=> 'Exact fixture commander',resolveCard=async()=>({name:'Exact fixture commander'}),renderArtwork=()=>{};
 const ports={enabled:true,client:f.ports.client,currentContext:f.ports.currentContext,admission:()=>receipt,
   mountCommon,cardName,resolveCard,renderArtwork};
 const navigation={open(scope,presentation){mounts.push({scope,presentation});return true;}};
 return {ports,navigation,mounts,changeReceipt(value){receipt=value;}};
}
test('shared lifecycle registration requires the existing admitted member, client and complete presentation; no independent demand or probe',async()=>{
 const f=fixture(),shared=sharedLifecycleFixture(f);
 assert.equal(connectProfileCommunityFromSharedLifecycle({...shared.ports,enabled:false}),null);
 assert.equal(connectProfileCommunityFromSharedLifecycle({...shared.ports,admission:()=>null}),null);
 assert.equal(connectProfileCommunityFromSharedLifecycle({...shared.ports,currentContext:()=>({state:'guest',subject:null,generation:0})}),null);
 assert.equal(connectProfileCommunityFromSharedLifecycle({...shared.ports,resolveCard:undefined}),null);
 const connection=connectProfileCommunityFromSharedLifecycle(shared.ports);assert(connection);
 try{await tick();assert.equal(f.calls.length,0);assert.equal(f.container.children.length,0);}
 finally{connection.dispose();}
});
test('one shared lifecycle registration supplies actual profile navigation with common UI and exact existing presentation',async()=>{
 const f=fixture(),shared=sharedLifecycleFixture(f);
 const route=bindInstalledProfileDecks({...f.options,navigation:shared.navigation});
 assert.equal(f.calls.length,0);
 const connection=connectProfileCommunityFromSharedLifecycle(shared.ports);
 try{
  await tick();assert.match(f.text(),/Published 10/);
  f.buttons()[1].click();await tick();
  const direct=shared.mounts[0];assert(direct);assert.equal(direct.scope.publicationId,id(10));
  assert.equal(direct.scope.revision,1);assert.equal(direct.scope.creatorId,peer);
  assert.notEqual(direct.scope.client,f.ports.client);
  assert.equal(direct.presentation.mountCommon,shared.ports.mountCommon);
  assert.equal(direct.presentation.cardName,shared.ports.cardName);
  assert.equal(direct.presentation.resolveCard,shared.ports.resolveCard);
  assert.equal(direct.presentation.renderArtwork,shared.ports.renderArtwork);
  assert.deepEqual(direct.presentation.admission(),shared.ports.admission());
  assert.equal((await direct.scope.client.detail(id(10))).id,id(10));
  f.buttons()[0].click();await tick();const browse=shared.mounts[1];assert(browse);
  assert.equal(direct.scope.signal.aborted,true);assert.equal(browse.scope.publicationId,undefined);
  await browse.scope.client.feed({query:'tokens',sort:'newest'});
  assert.deepEqual(f.calls.at(-1)[1],{query:'tokens',sort:'newest',creatorId:peer});
 }finally{route.dispose();connection.dispose();}
});
test('fresh profile admission must agree with the exact receipt admitted by the shared lifecycle',async()=>{
 const f=fixture(),shared=sharedLifecycleFixture(f);f.changePolicy();
 const route=bindInstalledProfileDecks({...f.options,navigation:shared.navigation});
 const connection=connectProfileCommunityFromSharedLifecycle(shared.ports);
 try{await tick();assert.deepEqual(f.calls.map(c=>c[0]),['profile','admission']);
  assert.doesNotMatch(f.text(),/Published 10/);assert.equal(shared.mounts.length,0);
  shared.changeReceipt({status:'admitted',generation:id(99),policyVersion:'updated'});
  assert.equal(connection.invalidate(),false);assert.equal(f.container.children.length,0);
  const next=connectProfileCommunityFromSharedLifecycle(shared.ports);
  try{await tick();assert.match(f.text(),/Published 10/);}
  finally{next.dispose();}
 }finally{route.dispose();connection.dispose();}
});
test('changed shared authority retires the profile and active scoped destination synchronously without opening a competing client',async()=>{
 const f=fixture(),shared=sharedLifecycleFixture(f),route=bindInstalledProfileDecks({...f.options,navigation:shared.navigation});
 const connection=connectProfileCommunityFromSharedLifecycle(shared.ports);
 try{await tick();f.buttons()[1].click();await tick();const scope=shared.mounts[0].scope;
  shared.changeReceipt({status:'unavailable'});
  assert.equal(connection.invalidate(),false);assert.equal(scope.signal.aborted,true);
  assert.equal(f.container.children.length,0);
  const calls=f.calls.length;await assert.rejects(scope.client.detail(id(10)),{name:'AbortError'});
  assert.equal(f.calls.length,calls);assert.equal(shared.mounts.length,1);
 }finally{route.dispose();connection.dispose();}
});
