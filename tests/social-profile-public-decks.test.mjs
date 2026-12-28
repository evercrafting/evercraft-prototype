import test from 'node:test';
import assert from 'node:assert/strict';
import {projectProfileDeckPreview,createProfileDeckPreviewReader,mountProfilePublicDecks} from '../installed-social/installed-ui/profile-public-decks.mjs';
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
 assert.deepEqual(Object.keys(v.items[0]).sort(),['commanders','id','revision','title']);
 assert.deepEqual(v.items[0].commanders,[{printingId:card.printingId,oracleId:card.oracleId,finish:'nonfoil'}]);
 assert(!JSON.stringify(v).includes('PRIVATE SENTINEL'));assert(!Object.hasOwn(v,'total'));
 assert(Object.isFrozen(v)&&Object.isFrozen(v.items)&&Object.isFrozen(v.items[0].commanders));
});
test('verified publication titles accept the existing transport whitespace contract, not control bytes',()=>{
 const title='Public deck\tline\nTwo';
 assert.equal(projectProfileDeckPreview(page({...deck(10),title}),creatorId).items[0].title,title);
 assert.throws(()=>projectProfileDeckPreview(page({...deck(10),title:'Public deck\u0000'}),creatorId));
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

// Minimal DOM contract fixture, consistent with the existing Social layout
// unit suite. This verifies the actual mount callbacks and lifecycle, not
// browser paint, geometry, native gestures, or publication authorization.
function hostFixture(){
  const doc={createElement:tag=>new Element(tag)};
  class Element{
    constructor(tag){
      this.tagName=tag;this.ownerDocument=doc;this.children=[];this.parent=null;
      this.attrs={};this.events={};this.hidden=false;this.textContent='';this.className='';
      this.classList={add:value=>{this.className=[this.className,value].filter(Boolean).join(' ');}};
    }
    append(...items){for(const item of items){assert.equal(item.parent,null);item.parent=this;this.children.push(item);}}
    replaceChildren(...items){for(const item of this.children)item.parent=null;this.children=[];this.append(...items);}
    setAttribute(k,v){this.attrs[k]=v;}
    removeAttribute(k){delete this.attrs[k];}
    remove(){if(this.parent){const children=this.parent.children;children.splice(children.indexOf(this),1);this.parent=null;}}
    querySelectorAll(tag){return this.children.flatMap(child=>[...(child.tagName===tag?[child]:[]),...child.querySelectorAll(tag)]);}
    addEventListener(k,fn){this.events[k]=fn;}
    click(){this.events.click?.();}
    get isConnected(){return this===host||!!this.parent?.isConnected;}
  }
  const host=new Element('div');
  const find=(match,node=host)=>[...(match(node)?[node]:[]),...node.children.flatMap(child=>find(match,child))];
  return {host,find,buttons:()=>find(e=>e.tagName==='button'),text:()=>find(e=>!!e.textContent).map(e=>e.textContent).join(' ')};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function mountOptions(fixture,ctx,client,overrides={}){
  return {...ctx.options,host:fixture.host,client,openPublication(){},openCreator(){},...overrides};
}
test('mounted preview only exposes current publication IDs and exact creator action; artwork receives an attached slot',async()=>{
  const ui=hostFixture(),ctx=context(),opens=[],art=[];
  const mounted=mountProfilePublicDecks(mountOptions(ui,ctx,{feed:async()=>page(deck(10),deck(11),deck(12),deck(13))},{
    openPublication:value=>opens.push(['deck',value]),openCreator:value=>opens.push(['creator',value]),
    renderArtwork(el,cards,{signal}){assert.equal(el.isConnected,true);art.push({el,cards,signal});
      for(const ref of cards){const img=el.ownerDocument.createElement('img');img.decode=async()=>{};el.append(img);}
    },
    resolveCard:async(printingId,oracleId)=>printingId===card.printingId&&oracleId===card.oracleId?{name:'Exact commander'}:null,
    cardName:(printingId,oracleId)=>printingId===card.printingId&&oracleId===card.oracleId?'Exact commander':null
  }));
  assert.match(ui.text(),/Checking public decks/);await tick();
  assert.equal(ui.host.hidden,false);assert.equal(ui.buttons().length,4);assert.equal(art.length,3);
  assert.match(ui.text(),/Exact commander/);assert.doesNotMatch(ui.text(),/Public deck 13|PRIVATE SENTINEL/);
  const row=ui.buttons()[1];row.click();ui.buttons()[0].click();
  assert.deepEqual(opens,[['deck',id(10)],['creator',creatorId]]);
  mounted.dispose();assert.equal(ui.host.hidden,true);assert.equal(ui.host.children.length,0);
  assert(art.every(a=>a.signal.aborted));row.click();assert.equal(opens.length,2);
});
test('remounting a reused host cancels old reads, artwork and navigation without old abort clearing new content',async()=>{
  const ui=hostFixture(),old=context(),next=context(),pending=deferred(),calls=[];
  let oldRequest;
  let oldArt;
  const first=mountProfilePublicDecks(mountOptions(ui,old,{feed:async()=>page(deck(10))},{
    openPublication:value=>calls.push(value),resolveCard:async()=>({name:'Exact commander'}),renderArtwork(_el,_cards,{signal}){oldArt=signal;}
  }));
  await tick();const oldButton=ui.buttons()[0];assert.match(ui.text(),/Public deck 10/);
  const oldRefresh=first.refresh();await oldRefresh;
  // A pending read on the same host is superseded, even if the old route
  // has not yet emitted its lifecycle abort.
  mountProfilePublicDecks(mountOptions(ui,old,{feed:(_filters,{signal})=>{oldRequest=signal;return pending.promise;}}));
  const second=mountProfilePublicDecks(mountOptions(ui,next,{feed:async()=>page(deck(11,id(2)))},{
    creatorId:id(2),openPublication:value=>calls.push(value)
  }));
  await tick();assert.equal(oldRequest.aborted,true);assert.equal(oldArt.aborted,true);
  assert.match(ui.text(),/Public deck 11/);
  pending.resolve(page(deck(12)));old.parent.abort();await tick();
  assert.match(ui.text(),/Public deck 11/);assert.doesNotMatch(ui.text(),/Public deck 10|Public deck 12/);
  oldButton.click();ui.buttons()[0].click();assert.deepEqual(calls,[id(11)]);
  second.dispose();assert.equal(ui.host.hidden,true);
});
test('mounted unavailable/Retry, confirmed empty and disabled state do not retain stale content',async()=>{
  const ui=hostFixture(),ctx=context();let n=0;
  const client={async feed(){if(n++===0)throw Error('offline');return page();}};
  mountProfilePublicDecks(mountOptions(ui,ctx,client));await tick();
  assert.match(ui.text(),/Public decks are unavailable/);assert.equal(ui.buttons()[0].textContent,'Retry');
  ui.buttons()[0].click();await tick();assert.match(ui.text(),/No public decks yet/);
  assert.equal(ui.buttons().length,0);
  assert.equal(mountProfilePublicDecks(mountOptions(ui,ctx,client,{enabled:false})),null);
  assert.equal(ui.host.hidden,true);assert.equal(ui.host.children.length,0);assert.equal(n,2);
});
test('same-mount refresh retires detached rows and creator actions even when IDs are unchanged',async()=>{
 const ui=hostFixture(),ctx=context(),opens=[];
 const mounted=mountProfilePublicDecks(mountOptions(ui,ctx,{feed:async()=>page(deck(10),deck(11),deck(12),deck(13))},{
  openPublication:(value,revision)=>opens.push(['deck',value,revision]),openCreator:value=>opens.push(['creator',value])
 }));
 await tick();const [staleAll,staleRow]=ui.buttons();
 await mounted.refresh();staleAll.click();staleRow.click();assert.deepEqual(opens,[]);
 ui.buttons()[1].click();ui.buttons()[0].click();
 assert.deepEqual(opens,[['deck',id(10),1],['creator',creatorId]]);
 mounted.dispose();
});
