// Dark #185 owner-inventory read port. Uses existing renewable action client
// and verified account.syncScope; no tokens, guest reads, storage, or UI.
// Do not mount Collections until the real command/recovery port exists.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const version=x=>Number.isSafeInteger(x)&&x>=0;
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x);
const text=(x,max)=>typeof x==='string'&&[...x].length<=max&&!/[\u0000\uD800-\uDFFF]/u.test(x);
const nonblank=(x,max)=>text(x,max)&&!!x.trim();
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const validScope=s=>uuid(s?.subject)&&Number.isSafeInteger(s.generation)&&s.generation>=0;
const unavailable=()=>Object.assign(Error('Verified inventory unavailable'),{code:'collection-unavailable'});
const stale=()=>Object.assign(Error('Inventory changed during read'),{code:'version-conflict'});
const changed=()=>Object.assign(Error('Collection account changed'),{code:'collection-account-changed'});
const base=['rowId','printing','finish','binder','quantity','oracle','set','collector','language'];
const group=['group','condition','note'];
const conditions=['near-mint','lightly-played','moderately-played','heavily-played','damaged'];
const validBinder=b=>exact(b,['id','name'])&&key(b.id)&&nonblank(b.name,70)&&b.name.length<=70&&
  b.name===b.name.trim().normalize('NFC')&&!/[\u0000-\u001f]/u.test(b.name);
const validCard=c=>{
  const grouped=Object.hasOwn(c??{},'group');
  return exact(c,grouped?[...base,...group]:base)&&uuid(c.rowId)&&uuid(c.printing)&&
    ['nonfoil','foil','etched'].includes(c.finish)&&(c.binder===null||key(c.binder))&&
    Number.isSafeInteger(c.quantity)&&c.quantity>=1&&c.quantity<=9999&&(c.oracle===null||uuid(c.oracle))&&
    nonblank(c.set,128)&&nonblank(c.collector,128)&&(c.language===null||nonblank(c.language,32))&&
    (!grouped||uuid(c.group)&&(c.condition===null||conditions.includes(c.condition))&&
      (c.note===null||text(c.note,500)&&!/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(c.note)));
};
const maxPages=100,maxRows=10000,maxBytes=32*1024*1024;
export function createVerifiedInventoryReader({enabled=false,client,currentScope}){
  return async function readInventory({signal,expectedScope}={}){
    const initial=currentScope?.();
    if(enabled!==true||typeof client?.action!=='function'||!validScope(initial))throw unavailable();
    const scope={subject:initial.subject,generation:initial.generation};
    if(expectedScope&&!same(expectedScope,scope))throw changed();
    const fence=()=>{if(signal?.aborted||!same(scope,currentScope()))throw changed();};
    let revision=null,cursor=null,bytes=0;
    const binders=[],cards=[],locations=new Set(),groups=new Map(),binderIds=new Set();
    for(let i=0;i<maxPages;i++){
      fence();
      const result=await client.action('accountDecks.inventoryPage',cursor===null?{}:{version:revision,after:cursor});
      fence();
      if(!exact(result,['subject','data'])||result.subject!==scope.subject)throw unavailable();
      const p=result.data;
      if(!exact(p,['status','version','binders','cards','next'])||!version(p.version)||
        !Array.isArray(p.binders)||p.binders.length>1000||!Array.isArray(p.cards)||p.cards.length>100||
        !(p.next===null||uuid(p.next)))throw unavailable();
      if(p.status==='conflict'){
        if(cursor!==null&&p.version!==revision&&p.binders.length===0&&p.cards.length===0&&p.next===null)throw stale();
        throw unavailable();
      }
      if(p.status!=='ok'||cursor!==null&&(p.version!==revision||p.binders.length!==0)||
        p.version===0&&(p.binders.length||p.cards.length||p.next!==null))throw unavailable();
      revision=p.version;
      bytes+=new TextEncoder().encode(JSON.stringify(p)).length;
      if(bytes>maxBytes)throw unavailable();
      for(const b of p.binders){
        if(!validBinder(b)||binderIds.has(b.id))throw unavailable();
        binderIds.add(b.id);binders.push({...b});
      }
      let last=cursor;
      for(const c of p.cards){
        if(!validCard(c)||last!==null&&c.rowId<=last||c.binder!==null&&!binderIds.has(c.binder))throw unavailable();
        last=c.rowId;
        const location=JSON.stringify([c.printing,c.finish,c.binder,c.group??null]);
        if(locations.has(location))throw unavailable();
        locations.add(location);
        if(c.group){
          const signature=JSON.stringify([c.printing,c.finish,c.condition,c.note]);
          if(groups.has(c.group)&&groups.get(c.group)!==signature)throw unavailable();
          groups.set(c.group,signature);
        }
        const {rowId,...card}=c;
        cards.push(structuredClone(card));
      }
      if(cards.length>maxRows)throw unavailable();
      if(p.next===null){fence();return {...scope,version:revision,binders,cards};}
      if(p.cards.length!==100||p.next!==last||p.next===cursor||revision===0)throw unavailable();
      cursor=p.next;
    }
    // Never return a partial collection or say zero owned on paging failure.
    throw unavailable();
  };
}
