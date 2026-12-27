// Held Social discovery surface. Reuses the admitted Community Decks client,
// public creator identity and existing host filter/detail/profile ports.
// Publication alone is not discoverability permission: the service owner
// must admit creator discovery and enforce visibility, blocks and withdrawal.
// No private lists, friend-graph enumeration, new transport or synthetic rank.
import {projectProfileDeckPreview} from './profile-public-decks.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const id=x=>typeof x==='string'&&UUID.test(x);
const key=x=>x.toLowerCase();
const name=x=>typeof x==='string'&&x.length<=80&&x.trim()&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(x);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const colors='WUBRG';
const maxPages=4;
const mounts=new WeakMap();
const state=(status,players=[],hasMore=false,limited=false)=>Object.freeze({status,players:Object.freeze(players),hasMore,limited});

export function playerDiscoveryFilters(input={}){
  if(!record(input)||Object.keys(input).some(k=>!['commanderId','strategy','bracket','colors'].includes(k)))throw TypeError('Unsupported discovery filter');
  const out={sort:'newest'};
  if(Object.hasOwn(input,'commanderId')){if(!id(input.commanderId))throw TypeError('Invalid commander');out.commanderId=input.commanderId;}
  if(Object.hasOwn(input,'strategy')){if(typeof input.strategy!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(input.strategy))throw TypeError('Invalid strategy');out.strategy=input.strategy;}
  if(Object.hasOwn(input,'bracket')){if(!Number.isInteger(input.bracket)||input.bracket<1||input.bracket>5)throw TypeError('Invalid bracket');out.bracket=input.bracket;}
  if(Object.hasOwn(input,'colors')){
    const chosen=input.colors;
    if(!Array.isArray(chosen)||new Set(chosen).size!==chosen.length||chosen.some(c=>typeof c!=='string'||c.length!==1||!colors.includes(c)))throw TypeError('Invalid color identity');
    out.colors=Object.freeze([...colors].filter(c=>chosen.includes(c)));
  }
  return Object.freeze(out);
}

function acceptPage(page,filters,ownCreatorId,seen,creators){
  if(!record(page)||!Array.isArray(page.items)||page.items.length>50||
    !(page.next===null||id(page.next))||(!page.items.length&&page.next!==null))throw Error('Unverified discovery page');
  // Validate all records before exposing anything. Use the same projection as
  // public profiles, never scan descriptions, cards, private metadata or counts.
  const publications=new Map(seen),players=new Map(creators);
  for(const deck of page.items){
    if(!record(deck)||!record(deck.creator)||!id(deck.creator.id)||!name(deck.creator.name))throw Error('Unverified creator');
    const [preview]=projectProfileDeckPreview({items:[deck],next:null},deck.creator.id).items;
    if(!Array.isArray(deck.colorIdentity)||deck.colorIdentity.length>5||new Set(deck.colorIdentity).size!==deck.colorIdentity.length||
      deck.colorIdentity.some(c=>typeof c!=='string'||c.length!==1||!colors.includes(c)))throw Error('Unverified identity');
    if(filters.commanderId&&!preview.commanders.some(c=>key(c.oracleId)===key(filters.commanderId))||
      filters.strategy&&(!Array.isArray(deck.analysis?.strategyIds)||!deck.analysis.strategyIds.includes(filters.strategy))||
      filters.bracket&&deck.analysis?.bracket!==filters.bracket||
      filters.colors&&(filters.colors.length===0?deck.colorIdentity.length!==0:!filters.colors.every(c=>deck.colorIdentity.includes(c))))throw Error('Unverified filter result');
    const creatorKey=key(deck.creator.id),pubKey=key(preview.id);
    if(publications.has(pubKey)&&publications.get(pubKey)!==creatorKey)throw Error('Publication owner changed');
    publications.set(pubKey,creatorKey);
    if(ownCreatorId&&creatorKey===key(ownCreatorId))continue;
    // One real matching public deck per creator, in feed order. Repeated
    // publications/creators do not boost rank or imply popularity.
    if(!players.has(creatorKey))players.set(creatorKey,Object.freeze({
      creatorId:deck.creator.id,name:deck.creator.name,deck:preview
    }));
  }
  return {publications,players,next:page.next};
}

export function createPlayerDiscoveryReader({enabled=false,client,signal,isCurrent,onState,ownCreatorId=null}={}){
  // isCurrent is the admitted creator-discovery receipt + account/route guard,
  // not user input or a flag that can substitute for server permission.
  if(enabled!==true||!client||typeof client.feed!=='function'||!signal||signal.aborted||
    typeof signal.addEventListener!=='function'||typeof isCurrent!=='function'||typeof onState!=='function'||
    ownCreatorId!==null&&!id(ownCreatorId))return null;
  let disposed=false,epoch=0,request=null,view=state('hidden'),filters=null,seen=new Map(),creators=new Map(),used=new Set(),next=null,pages=0;
  const current=()=>{try{return !disposed&&!signal.aborted&&isCurrent()===true;}catch{return false;}};
  if(!current())return null;
  const publish=value=>{view=value;onState(value);};
  function clear(){seen=new Map();creators=new Map();used=new Set();next=null;pages=0;}
  function dispose(){
    if(disposed)return;
    disposed=true;epoch++;request?.abort();request=null;clear();signal.removeEventListener('abort',dispose);publish(state('hidden'));
  }
  signal.addEventListener('abort',dispose,{once:true});
  async function read(cursor){
    if(!current()){dispose();return;}
    if(request||!filters||pages>=maxPages)return;
    const controller=new AbortController(),run=++epoch;
    request=controller;
    publish(state('loading',Array.from(creators.values())));
    const active=()=>current()&&epoch===run&&!controller.signal.aborted;
    try{
      const page=await client.feed({...filters,...cursor?{cursor}:{}},{signal:controller.signal});
      if(!active()){if(!current())dispose();return;}
      const updated=acceptPage(page,filters,ownCreatorId,seen,creators);
      const cursorKey=cursor?key(cursor):null,nextKey=updated.next?key(updated.next):null;
      if(used.has(cursorKey)||nextKey!==null&&(nextKey===cursorKey||used.has(nextKey)))throw Error('Invalid cursor progression');
      seen=updated.publications;creators=updated.players;used.add(cursorKey);next=updated.next;pages++;
      const players=Array.from(creators.values());
      publish(state(players.length?'ready':next!==null?'ready':'empty',players,next!==null&&pages<maxPages,next!==null&&pages>=maxPages));
    }catch{
      // No stale visible content or usable creator actions after a failed
      // permission, malformed page, or unconfirmed service response.
      if(active()){clear();publish(state('unavailable'));}
      else if(!current())dispose();
    }finally{if(request===controller)request=null;}
  }
  function update(input={}){
    if(!current()){dispose();return Promise.resolve();}
    request?.abort();request=null;epoch++;clear();
    try{filters=playerDiscoveryFilters(input);}catch{filters=null;publish(state('unavailable'));return Promise.resolve();}
    return read(null);
  }
  function more(){return view.status==='ready'&&view.hasMore?read(next):Promise.resolve();}
  function player(creatorId){
    if(!current()){dispose();return null;}
    return view.status==='ready'&&id(creatorId)?creators.get(key(creatorId))??null:null;
  }
  return Object.freeze({update,more,player,dispose});
}

// Host chooses filters from the existing catalog/filter sheet. It must
// reauthorize public profile/deck destinations, and abort on revocation.
// No direct Add Friend call from a public creator ID.
export function mountPlayerDiscovery({host,enabled=false,client,signal,isCurrent,ownCreatorId=null,openFilters,openCreator,openPublication,renderArtwork,cardName,initialFilters={}}={}){
  if(!host?.ownerDocument)return null;
  mounts.get(host)?.dispose();
  host.replaceChildren();host.hidden=true;
  if(typeof openFilters!=='function'||typeof openCreator!=='function'||typeof openPublication!=='function')return null;
  const doc=host.ownerDocument,el=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const button=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
  let reader,artwork,frame=null,list=null,status=null,moreButton=null,retryButton=null;
  const rows=new Map(),slot={dispose:()=>reader?.dispose()};mounts.set(host,slot);
  let currentFilters=initialFilters;
  function clearRows(){artwork?.abort();artwork=null;rows.clear();list?.replaceChildren();}
  function render(view){
    if(mounts.get(host)!==slot)return;
    host.hidden=view.status==='hidden';
    if(host.hidden){clearRows();host.replaceChildren();mounts.delete(host);return;}
    if(!frame){
      frame=el('section','ec-player-discovery');frame.setAttribute('aria-label','Discover players');host.append(frame);
      const head=el('header','ec-player-discovery-head');
      head.append(el('h3',null,'Discover players'),button('btn ec-player-discovery-filter','Filters',()=>{
        let current=false;try{current=isCurrent()===true;}catch{}
        if(mounts.get(host)===slot&&current)openFilters(currentFilters,update);
      }));
      list=el('ul','ec-player-discovery-list');status=el('p','ec-player-discovery-status');status.setAttribute('role','status');
      moreButton=button('btn ec-player-discovery-action','Load more',()=>void reader.more());
      retryButton=button('btn ec-player-discovery-action','Retry',()=>void update(currentFilters));
      frame.append(head,list,status,moreButton,retryButton);
    }
    // Keep existing row nodes and decoded art during pagination. A changed
    // filter/failed scope clears immediately; only new rows are appended.
    const existing=Array.from(rows.values());
    if(existing.length>view.players.length||existing.some((r,i)=>r.item!==view.players[i]))clearRows();
    if(view.players.length&&!artwork)artwork=new AbortController();
    for(const item of view.players){
      if(mounts.get(host)!==slot||!artwork||artwork.signal.aborted)break;
      const creatorKey=key(item.creatorId);
      if(rows.has(creatorKey))continue;
      const row=el('li','ec-player-discovery-row'),copy=el('div','ec-player-discovery-copy');
      const creator=button('btn ec-player-discovery-name',item.name,()=>{const p=reader.player(item.creatorId);if(p===item)openCreator(p.creatorId);});
      const deck=button('btn ec-player-discovery-deck',item.deck.title,()=>{const p=reader.player(item.creatorId);if(p===item)openPublication(p.deck.id);});
      deck.setAttribute('aria-label','View public deck '+item.deck.title);
      row.append(copy);copy.append(creator,deck);list.append(row);
      rows.set(creatorKey,{item,creator,deck});
      if(typeof cardName==='function'){
        let names=[];try{names=item.deck.commanders.map(c=>cardName(c.printingId)).filter(n=>typeof n==='string'&&n.trim());}catch{}
        if(names.length===item.deck.commanders.length)copy.append(el('small',null,names.join(' · ')));
      }
      if(typeof renderArtwork==='function'){
        const art=el('span','ec-player-discovery-art');art.setAttribute('aria-hidden','true');row.append(art);
        if(artwork&&!artwork.signal.aborted)try{Promise.resolve(renderArtwork(art,item.deck.commanders,{signal:artwork.signal})).catch(()=>{});}catch{}
      }
    }
    if(mounts.get(host)!==slot)return;
    for(const r of rows.values())r.creator.disabled=r.deck.disabled=view.status!=='ready';
    list.hidden=!view.players.length;
    let message='';
    if(view.status==='loading')message='Finding players…';
    else if(view.status==='unavailable')message='Player discovery is unavailable.';
    else if(view.status==='empty')message='No matching public players.';
    else if(view.limited)message='Refine filters to discover more players.';
    else if(!view.players.length)message='No matching players in this page.';
    status.textContent=message;status.hidden=!message;
    moreButton.hidden=!view.hasMore&&!(view.status==='loading'&&!moreButton.hidden&&view.players.length);
    moreButton.disabled=view.status==='loading';
    retryButton.hidden=view.status!=='unavailable';
  }
  function update(input){
    if(mounts.get(host)!==slot)return Promise.resolve();
    try{const params=playerDiscoveryFilters(input);const {sort,...selection}=params;currentFilters=Object.freeze(selection);}
    catch{currentFilters=input;}
    return reader.update(currentFilters);
  }
  reader=createPlayerDiscoveryReader({enabled,client,signal,isCurrent,onState:render,ownCreatorId});
  if(!reader){if(mounts.get(host)===slot)mounts.delete(host);return null;}
  void update(initialFilters);
  return Object.freeze({update,dispose:reader.dispose});
}
