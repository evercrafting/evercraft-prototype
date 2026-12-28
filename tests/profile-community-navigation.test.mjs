import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileCommunityNavigation} from '../installed-social/installed-ui/profile-community-navigation.mjs';

const id='41000000-0000-4000-8000-000000000010';
const tick=()=>new Promise(r=>setImmediate(r));
function fixture({direct=true,fail=false}={}){
  const win=new EventTarget(),doc={activeElement:null};
  win.document=doc;win.location={hash:'#/account-profile',href:'https://app.invalid/#/account-profile'};
  class Element{
    constructor(tag){this.tagName=tag;this.attributes=new Map();this.children=[];this.hidden=false;this.isConnected=false;this.textContent='';}
    append(node){node.parent=this;node.isConnected=this.isConnected;this.children.push(node);}
    after(node){const siblings=this.parent.children;node.parent=this.parent;node.isConnected=this.isConnected;siblings.splice(siblings.indexOf(this)+1,0,node);}
    remove(){this.isConnected=false;if(this.parent){const siblings=this.parent.children;siblings.splice(siblings.indexOf(this),1);this.parent=null;}}
    setAttribute(n,v){this.attributes.set(n,String(v));}
    getAttribute(n){return this.attributes.get(n)??null;}
    hasAttribute(n){return this.attributes.has(n);}
    removeAttribute(n){this.attributes.delete(n);}
    focus(){doc.activeElement=this;}
    querySelector(s){return this.targets?.[s]||null;}
  }
  doc.createElement=tag=>new Element(tag);
  const parent=new Element('div');parent.isConnected=true;
  const container=new Element('section');parent.append(container);
  const headerBack=new Element('button'),headerTitle=new Element('h2'),row=new Element('button'),all=new Element('button'),name=new Element('h3');
  headerBack.setAttribute('aria-label','Back to Friends');headerTitle.textContent='Profile';
  container.targets={['[data-ec-profile-publication="'+id+'"]']:row,'[data-ec-profile-view-all]':all,'#social-profile-name':name};
  const base={evercraftSocialEntry:{back:'#/home'},evercraftSocialProfilePanel:true};
  const entries=[{state:base,hash:'#/account-profile'}];let index=0,backs=0,replaceCount=0;
  win.history={get state(){return entries[index].state;},
    pushState(state,_title,hash){entries.splice(index+1);entries.push({state,hash});index++;win.location.hash=hash;},
    replaceState(state){entries[index].state=state;replaceCount++;},
    back(){backs++;if(index){index--;win.location.hash=entries[index].hash;queueMicrotask(()=>win.dispatchEvent(new Event('popstate')));}},
    forward(){if(index+1<entries.length){index++;win.location.hash=entries[index].hash;win.dispatchEvent(new Event('popstate'));}}};
  const profile=new AbortController(),dest=new AbortController(),scrollport={scrollTop:240};
  let profileCurrent=true,returned=0,disposed=0,opts,refresh;
  const client={feed(){},detail(){}};
  const scope={container,client,signal:dest.signal,isCurrent:()=>profileCurrent&&!dest.signal.aborted,
    ...(direct?{publicationId:id,revision:1}:{}),returnToProfile:()=>{returned++;dest.abort();return refresh;}};
  const nav=createProfileCommunityNavigation({window:win,scrollport,headerBack,headerTitle,signal:profile.signal,isProfileCurrent:()=>profileCurrent});
  const mountCommon=ports=>{opts=ports;if(fail)throw Error('Unavailable');return {dispose(){disposed++;}};};
  const presentation={mountCommon,currentContext:()=>({state:'member',subject:id,generation:1}),admission:()=>({status:'admitted',generation:id,policyVersion:'fixture'}),cardName:()=> 'Exact art'};
  return {win,doc,parent,container,headerBack,headerTitle,row,all,name,entries,scope,nav,scrollport,profile,dest,presentation,
    props:()=>opts,returned:()=>returned,disposed:()=>disposed,backs:()=>backs,replaced:()=>replaceCount,
    retire(){profileCurrent=false;profile.abort();},waitRefresh(p){refresh=p;}};
}
test('direct mounts only the existing common view with exact caller ports in one native scrollport',()=>{
  const f=fixture();
  assert.equal(f.nav.open(f.scope,f.presentation),true);
  assert.equal(f.parent.children.length,2);assert.equal(f.container.hidden,true);assert.equal(f.container.hasAttribute('inert'),true);
  assert.equal(f.headerBack.getAttribute('aria-label'),'Back to Profile');assert.equal(f.headerTitle.textContent,'Public deck');
  assert.equal(f.doc.activeElement,f.headerTitle);assert.equal(f.scrollport.scrollTop,0);
  const opts=f.props();assert.equal(opts.client,f.scope.client);assert.equal(opts.initialPublicationId,id);
  assert.equal(opts.scrollport,f.scrollport);assert.equal(opts.accountEvents,f.win);
  assert.equal(opts.admission().status,'admitted');assert.equal(opts.currentContext().state,'member');
  assert.equal(f.entries.length,2);assert(f.win.history.state.evercraftProfileDeckDestination);
  assert.equal(f.win.history.state.evercraftSocialProfilePanel,true);
  f.nav.dispose();
});
test('common Back reauthorizes then restores exact scroll and focus; one history layer only',async()=>{
  const f=fixture();let release;f.waitRefresh(new Promise(r=>release=r));
  assert(f.nav.open(f.scope,f.presentation));f.scrollport.scrollTop=975;
  f.props().returnToCaller({publicationId:id,reason:'back'});
  assert.equal(f.nav.isOpen(),false);assert.equal(f.parent.children.length,1);assert.equal(f.container.hidden,false);
  assert.equal(f.container.hasAttribute('inert'),false);assert.equal(f.props().signal.aborted,true);
  assert.equal(f.returned(),1);assert.equal(f.disposed(),1);assert.equal(f.backs(),1);
  assert.equal(f.headerBack.getAttribute('aria-label'),'Back to Friends');assert.equal(f.headerTitle.textContent,'Profile');
  assert.equal(f.scrollport.scrollTop,240);assert.notEqual(f.doc.activeElement,f.row);
  release();await tick();assert.equal(f.doc.activeElement,f.row);assert.equal(f.scrollport.scrollTop,240);
  f.nav.dispose();
});
test('creator view uses the same common feed, never starts direct detail, and native Back returns to View all',async()=>{
  const f=fixture({direct:false});assert(f.nav.open(f.scope,f.presentation));
  assert.equal(f.props().initialPublicationId,undefined);
  assert.equal(f.headerTitle.textContent,'Public decks');assert.equal(f.nav.back(),true);
  await tick();assert.equal(f.doc.activeElement,f.all);assert.equal(f.returned(),1);assert.equal(f.backs(),1);
  assert.equal(f.nav.back(),false);f.nav.dispose();
});
test('browser Back retires active destination without another history back; forward cannot reopen stale content',async()=>{
  const f=fixture();assert(f.nav.open(f.scope,f.presentation));f.win.history.back();await tick();
  assert.equal(f.nav.isOpen(),false);assert.equal(f.returned(),1);assert.equal(f.backs(),1);
  assert.equal(f.container.hidden,false);assert.equal(f.doc.activeElement,f.row);
  f.win.history.forward();assert.equal(f.win.history.state.evercraftProfileDeckDestination,undefined);
  assert.equal(f.nav.isOpen(),false);assert.equal(f.parent.children.length,1);assert.equal(f.returned(),1);
  f.nav.dispose();
});
test('revoked destination clears synchronously and never reuses old rows; route abort never pushes or pops another route',async()=>{
  const f=fixture();assert(f.nav.open(f.scope,f.presentation));f.dest.abort();
  assert.equal(f.parent.children.length,1);assert.equal(f.container.hidden,false);assert.equal(f.props().signal.aborted,true);
  assert.equal(f.returned(),0);assert.equal(f.backs(),1);await tick();f.nav.dispose();
  const g=fixture();assert(g.nav.open(g.scope,g.presentation));g.retire();
  assert.equal(g.parent.children.length,1);assert.equal(g.props().signal.aborted,true);assert.equal(g.backs(),0);
  assert.equal(g.win.history.state.evercraftProfileDeckDestination,undefined);assert.equal(g.returned(),0);
});
test('unavailable mount or stale scope leaves original profile, header, and history intact',async()=>{
  const f=fixture({fail:true});assert.equal(f.nav.open(f.scope,f.presentation),false);
  assert.equal(f.parent.children.length,1);assert.equal(f.container.hidden,false);assert.equal(f.entries.length,1);
  assert.equal(f.headerBack.getAttribute('aria-label'),'Back to Friends');assert.equal(f.returned(),1);
  await tick();f.nav.dispose();
  const g=fixture();g.dest.abort();assert.equal(g.nav.open(g.scope,g.presentation),false);
  assert.equal(g.entries.length,1);assert.equal(g.parent.children.length,1);assert.equal(g.props(),undefined);g.nav.dispose();
});
test('missing shared admission or invalid selected publication never mounts, changes history or hides profile',()=>{
 const f=fixture();assert.equal(f.nav.open(f.scope,{...f.presentation,admission:()=>null}),false);
 assert.equal(f.nav.open({...f.scope,publicationId:'unknown'},f.presentation),false);
 assert.equal(f.nav.open(f.scope,{...f.presentation,currentContext:()=>({state:'guest',subject:null,generation:1})}),false);
 assert.equal(f.entries.length,1);assert.equal(f.container.hidden,false);assert.equal(f.props(),undefined);f.nav.dispose();
});
