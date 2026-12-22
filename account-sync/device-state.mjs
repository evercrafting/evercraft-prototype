// Small, device-only UI preferences and release/inbox history. Kept separate
// from canonical account recommendations, decks, profiles and guest storage.
// Synchronous explicit commits preserve the old settings UI's success/error
// contract; an account change or another tab's modification fails closed.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const valid=s=>!!s&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s.subject)&&Number.isSafeInteger(s.generation);
const prefsKeys=['cxCurrency','cxFilters','cxFitExcluded','cxFits','cxLayout','cxView','commanderBrowseFilters','commanderBrowseLayout','commanderDismissals','magicPreviewLayout','printingsFits','decklistGroup','decklistLayout','decklistSort'];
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
export function deviceState({prefs={},feed={},priceChecks=[]}={}){
  const prices=Array.isArray(priceChecks)?priceChecks.slice(0,12).filter(v=>typeof v?.slug==='string'&&typeof v.name==='string'&&typeof v.set==='string'&&v.cn!=null&&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v.id)&&['nonfoil','foil','etched'].includes(v.finish)).map(v=>selected(v,['slug','name','id','set','cn','finish'])):[];
  return {prefs:selected(prefs,prefsKeys),feed:{alerts:{},...selected(feed,feedKeys)},priceChecks:prices};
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
