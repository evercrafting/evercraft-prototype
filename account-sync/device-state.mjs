// Small, device-only UI preferences and release/inbox history. Kept separate
// from canonical account recommendations, decks, profiles and guest storage.
// Synchronous explicit commits preserve the old settings UI's success/error
// contract; an account change or another tab's modification fails closed.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const valid=s=>!!s&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s.subject)&&Number.isSafeInteger(s.generation);
const prefsKeys=['cxCurrency','cxFilters','cxFitExcluded','cxFits','cxLayout','cxGridColumns','cxView','commanderBrowseFilters','commanderBrowseLayout','commanderGridColumns','commanderDismissals','magicPreviewLayout','magicPreviewGridColumns','magicPrintingGridColumns','printingsFits','decklistGroup','decklistLayout','decklistSort'];
const feedKeys=['alerts','inboxRead','inboxReleases','inboxCommanderPolicy','releaseRemindersPaused','commanderPolicyNoticesEnabled'];
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function clean(v,depth=0){
  if(depth>8)throw Error('Device settings are too complex');
  if(v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return v;
  if(typeof v==='string'&&v.length<=2000)return v;
  if(Array.isArray(v)&&v.length<=1500)return v.map(x=>clean(x,depth+1));
  if(object(v)&&Object.keys(v).length<=1500){
    const rows=Object.entries(v).filter(([k])=>k.length<=512&&!['__proto__','constructor','prototype'].includes(k));
    return Object.fromEntries(rows.map(([k,x])=>[k,clean(x,depth+1)]));
  }
  throw Error('Invalid device settings');
}
function selected(v,keys){
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(v??{},k)&&v[k]!==undefined).map(k=>[k,clean(v[k])]));
}
// Display-only, bounded receipts. The account scope and CAS of this
// existing device store fence reads/writes; never use these for policy authority.
function bracketReceipts(rows){
  if(!Array.isArray(rows))return [];
  return rows.slice(0,40).filter(v=>object(v)&&typeof v.deckId==="string"&&v.deckId.length>0&&v.deckId.length<=128&&
    typeof v.at==="number"&&Number.isFinite(v.at)&&typeof v.key==="string"&&v.key.length<=256&&
    Number.isFinite(v.score)&&v.score>=0&&v.score<=100&&Number.isInteger(v.ordinal)&&v.ordinal>=1&&v.ordinal<=5&&
    /^[a-f0-9]{64}$/.test(v.artifactSha256??"")&&typeof v.lastVerifiedAt==="string"&&Number.isFinite(Date.parse(v.lastVerifiedAt))&&
    (v.playProfileKey===null||typeof v.playProfileKey==="string"&&v.playProfileKey.length<=16000))
    .map(({deckId,at,key,score,ordinal,artifactSha256,lastVerifiedAt,playProfileKey,gameChangerCount,gameChangerIds})=>{
      const membership=Number.isInteger(gameChangerCount)&&gameChangerCount>=0&&gameChangerCount<=100?
        {gameChangerCount,...(Array.isArray(gameChangerIds)&&gameChangerIds.length===gameChangerCount&&new Set(gameChangerIds).size===gameChangerCount&&
          gameChangerIds.every(id=>typeof id==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))?{gameChangerIds:[...gameChangerIds]}:{})}:{};
      return {deckId,at,key,score,ordinal,artifactSha256,lastVerifiedAt,playProfileKey,...membership};
    });
}
function commanderShortlist(rows){
  const unique=new Map();
  if(!Array.isArray(rows))return [];
  for(const row of rows){
    if(!row||typeof row.sid!=="string"||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(row.sid))||typeof row.name!=="string"||!row.name.trim()||row.name.length>200)continue;
    const sid=row.sid.toLowerCase();
    if(!unique.has(sid))unique.set(sid,{sid,name:row.name});
    if(unique.size===2)break;
  }
  return [...unique.values()];
}
export function deviceState({prefs={},feed={},priceChecks=[],bracketReceipts:receipts}={}){
  const prices=Array.isArray(priceChecks)?priceChecks.slice(0,12).filter(v=>typeof v?.slug==='string'&&typeof v.name==='string'&&typeof v.set==='string'&&v.cn!=null&&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v.id)&&['nonfoil','foil','etched'].includes(v.finish)).map(v=>selected(v,['slug','name','id','set','cn','finish'])):[];
  const brackets=bracketReceipts(receipts);
  const preferences=selected(prefs,prefsKeys);
  if(Object.hasOwn(prefs??{},"commanderDiscoveryShortlist"))preferences.commanderDiscoveryShortlist=commanderShortlist(prefs.commanderDiscoveryShortlist);
  return {prefs:preferences,feed:{alerts:{},...selected(feed,feedKeys)},priceChecks:prices,...(brackets.length?{bracketReceipts:brackets}:{})};
}
export function createDeviceStateStore({storage,currentScope}){
  let scope,raw;
  const key=s=>'evercraft.account.device-ui.v1.'+s.subject;
  function current(){const s=currentScope();if(!valid(s))throw Error('Verified device settings unavailable');return s;}
  return {
    read(){
      const s=current();scope={...s};raw=storage.getItem(key(s));
      if(!same(s,currentScope()))throw Error('Account changed');
      return raw===null?deviceState():deviceState(JSON.parse(raw));
    },
    save(value){
      const s=current();
      if(!same(scope,s)||storage.getItem(key(s))!==raw)throw Error('Device settings changed; reopen EverCraft');
      const state=deviceState(value),next=JSON.stringify(state);
      if(next.length>300000||!same(s,currentScope()))throw Error('Device settings could not be saved');
      storage.setItem(key(s),next);
      if(!same(s,currentScope()))throw Error('Account changed');
      raw=next;return state;
    }
  };
}

// Display-only visits for the current account on this device.
export function createAccountDeckOpens({storage,currentScope}){
 const key='evercraft.account.deck-opens.v1';
 let owner=null,retired=false;
 function current(){
  const s=currentScope();
  if(retired||!valid(s))return null;
  owner??={subject:s.subject,generation:s.generation};
  return same(owner,s)?s:null;
 }
 function saved(){
  try{return JSON.parse(storage.getItem(key));}catch{return null;}
 }
 function read(){
  const times=new Map();
  try{
   const s=current();if(!s)return times;
   const value=saved();
   if(value?.subject!==s.subject){
    if(storage.getItem(key)!==null)storage.removeItem(key);
    return times;
   }
   if(object(value.decks))for(const [id,at] of Object.entries(value.decks))
    if(typeof at==='number'&&Number.isFinite(at)&&at>0&&at<=8640000000000000)times.set(id,at);
  }catch{}
  return times;
 }
 return {
  read,
  write(id,at){
   try{
    const s=current();if(!s)return;
    const times=read();
    times.set(id,at);
    storage.setItem(key,JSON.stringify({subject:s.subject,decks:Object.fromEntries(times)}));
   }catch{} // Recent visits are optional; opening the deck must still work.
  },
  retire(){
   if(retired)return;
   retired=true;
   try{if(owner&&saved()?.subject===owner.subject)storage.removeItem(key);}catch{}
  }
 };
}
