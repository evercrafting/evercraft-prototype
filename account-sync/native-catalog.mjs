// Bridge the actual installed card record (s/n/sid/set/cn/fin) and printing
// selection (id/set/cn/finish) to the canonical account codec. Never resolve
// a different printing by card name after an exact printing was requested.
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,159}$/.test(x)&&!Object.hasOwn(Object.prototype,x);
const nonempty=x=>typeof x==='string'&&x.length>0;
const sameSet=(a,b)=>nonempty(a)&&nonempty(b)&&a.toLowerCase()===b.toLowerCase();
const validFinish=x=>['nonfoil','foil','etched'].includes(x);
const unavailable=()=>Error('Exact card identity or printing unavailable');
const clone=structuredClone;
function identity(card){
  if(!card||!slug(card.s)||!nonempty(card.n)||!uuid(card.sid)||!nonempty(card.set)||
    !nonempty(String(card.cn??''))||!Array.isArray(card.fin)||!card.fin.every(validFinish)||!card.fin.length)throw unavailable();
  return {slug:card.s,name:card.n,printingId:card.sid.toLowerCase(),setCode:card.set.toLowerCase(),
    collectorNumber:String(card.cn),finishes:[...card.fin]};
}
function match(row,id){
  return row.name===id.name&&(!row.printing_id||uuid(row.printing_id)&&row.printing_id.toLowerCase()===id.printingId)&&
    (!row.set_code||sameSet(row.set_code,id.setCode))&&
    (row.collector_number==null||row.collector_number===id.collectorNumber)&&
    (row.finish==null||id.finishes.includes(row.finish));
}
function verified(id,{finish,setCode=id.setCode,printingId=id.printingId,collectorNumber=id.collectorNumber}){
  return {slug:id.slug,name:id.name,printingId,setCode,collectorNumber,finish};
}
// The shell injects its existing public card lookup and exact-print request
// functions. No private library or account data is sent to the catalog.
// Each prepared resolver is bound to the particular immutable deck draft;
// never store one global "selected printing" that two editors can race on.
export function createNativeCatalog({readCard,findCard,lookupExact,lookupExactBatch}){
  const exactCache=new Map();
  const cacheKey=q=>JSON.stringify([typeof q.printingId==="string"?q.printingId.toLowerCase():null,typeof q.setCode==="string"?q.setCode.toLowerCase():null,q.collectorNumber==null?null:String(q.collectorNumber)]);
  async function exact({name,printing_id,set_code,collector_number,finish},base,readExact=lookupExact){
    let card=base,id;
    const wanted={name,printing_id,set_code,collector_number,finish};
    try{id=identity(card);}catch{}
    if(!id||!match(wanted,id)){
      // A partial selected print without a UUID or full set/collector pair
      // cannot prove the exact printing; do not turn it into a named search.
      if(!uuid(printing_id)&&!(nonempty(set_code)&&nonempty(collector_number)))throw unavailable();
      const q={printingId:printing_id??null,setCode:set_code??null,collectorNumber:collector_number??null};
      const k=cacheKey(q);
      const cached=readExact===lookupExact?exactCache.get(k):null;
      if(cached){
        try{const cid=identity(cached);if(match(wanted,cid))return {card:clone(cached),id:cid};}catch{}
      }
      card=await readExact(q);
      id=identity(card);if(!match(wanted,id))throw unavailable();
      if(readExact===lookupExact)exactCache.set(k,clone(card));
    }
    return {card,id};
  }
  async function resolveRow(row){
    // Native canonical slug must correspond to the whole card name, not a
    // fuzzy first-face match. Remote exact printing may supply the slug.
    const base=findCard(row.name);
    const request=!row.printing_id&&!row.set_code&&row.collector_number==null&&base?.n===row.name?
      {...row,printing_id:base.sid??null,set_code:base.set??null,collector_number:base.cn==null?null:String(base.cn)}:row;
    const {card,id}=await exact(request,base);
    if(base&&base.n===row.name&&slug(base.s)&&base.s!==id.slug)throw unavailable();
    const collision=readCard(id.slug);
    if(collision&&collision.n!==id.name)throw unavailable();
    // Preserve null/legacy casing in the canonical selection; verification
    // used the actual exact printing, not changed metadata from the lookup.
    return {...verified(id,{printingId:row.printing_id??id.printingId,setCode:row.set_code??id.setCode,
      collectorNumber:row.collector_number??id.collectorNumber,finish:row.finish}),card:clone(card)};
  }
  async function prepareDeck(deck,{batchLookup,signal}={}){
    const resolved=new Map(),entries=[];
    const check=()=>{if(signal?.aborted)throw signal.reason??Error('Exact card review cancelled');};
    const query=w=>({printingId:w.printing_id??null,setCode:w.set_code??null,collectorNumber:w.collector_number??null});
    const queryKey=q=>JSON.stringify([q.printingId,q.setCode,q.collectorNumber]);
    // First pass uses only the immutable deck and its exact local catalogue.
    // Deduplicate remote requests by identity, not by card name or slug.
    const pending=new Map(),remote=new Map();
    for(const [key,qty] of Object.entries(deck.cards??{})){
      check();
      if(qty===0)continue;
      if(!slug(key)||!Number.isSafeInteger(qty)||qty<0)throw unavailable();
      const base=readCard(key);
      if(!base||base.s!==key||!nonempty(base.n))throw unavailable();
      const selected=deck.pr?.[key]??null;
      let wanted;
      if(selected!==null){
        wanted={name:base.n,printing_id:selected.id||null,set_code:selected.set??null,
          collector_number:selected.cn==null?null:String(selected.cn),finish:selected.finish};
        if(!(uuid(wanted.printing_id)||nonempty(wanted.set_code)&&nonempty(wanted.collector_number))||
          !(wanted.finish===null||validFinish(wanted.finish)))throw unavailable();
      }else{
        // Legacy bundled rows may have coordinates but no Scryfall UUID.
        // Verify those exact coordinates, never the current named default.
        const finish=base.fin?.[0];
        if(!validFinish(finish))throw unavailable();
        wanted={name:base.n,printing_id:base.sid??null,set_code:base.set??null,
          collector_number:base.cn==null?null:String(base.cn),finish};
      }
      entries.push({key,base,selected,wanted});
      if(typeof batchLookup==='function'){
        let local=false;
        try{local=match(wanted,identity(base));}catch{}
        if(!local){
          if(!uuid(wanted.printing_id)&&!(nonempty(wanted.set_code)&&nonempty(wanted.collector_number)))throw unavailable();
          const q=query(wanted);pending.set(queryKey(q),q);
        }
      }
    }
    if(typeof batchLookup==='function'){
      const requests=[...pending.values()];
      for(let offset=0;offset<requests.length;offset+=75){
        check();
        const chunk=requests.slice(offset,offset+75);
        const rows=await batchLookup(chunk,{signal});check();
        if(!Array.isArray(rows)||rows.length!==chunk.length)throw unavailable();
        for(let i=0;i<chunk.length;i++)remote.set(queryKey(chunk[i]),rows[i]);
      }
    }
    const readExact=typeof batchLookup==='function'?async q=>remote.get(queryKey(q)):lookupExact;
    for(const {key,base,selected,wanted} of entries){
      check();
      const {id}=await exact(wanted,base,readExact);check();
      if(id.slug!==key)throw unavailable();
      const result=selected===null?verified(id,{finish:wanted.finish}):verified(id,{
        printingId:wanted.printing_id??id.printingId,setCode:wanted.set_code??id.setCode,
        collectorNumber:wanted.collector_number??id.collectorNumber,finish:wanted.finish});
      resolved.set(key,{selection:clone(selected),result});
    }
    return (key,selected)=>{
      const entry=resolved.get(key);
      // The closure checks that the same printing selection was supplied to
      // the codec; a caller cannot reuse a resolver for a modified draft.
      if(!entry||JSON.stringify(entry.selection)!==JSON.stringify(selected??null))throw unavailable();
      return clone(entry.result);
    };
  }
  async function prefetchRows(rows,{signal}={}){
    if(typeof lookupExactBatch!=="function"||!Array.isArray(rows)||!rows.length)return;
    const pending=new Map();
    for(const row of rows){
      if(signal?.aborted)return;
      if(!row||typeof row.name!=="string")continue;
      const base=findCard(row.name);
      const request=!row.printing_id&&!row.set_code&&row.collector_number==null&&base?.n===row.name?
        {...row,printing_id:base.sid??null,set_code:base.set??null,collector_number:base.cn==null?null:String(base.cn)}:row;
      let local=false;
      try{local=match(request,identity(base));}catch{}
      if(local)continue;
      const q={printingId:request.printing_id??null,setCode:request.set_code??null,collectorNumber:request.collector_number==null?null:String(request.collector_number)};
      if(!uuid(q.printingId)&&!(nonempty(q.setCode)&&nonempty(q.collectorNumber)))continue;
      const k=cacheKey(q);
      if(!exactCache.has(k)&&!pending.has(k))pending.set(k,q);
    }
    const requests=[...pending.values()];
    for(let offset=0;offset<requests.length;offset+=75){
      if(signal?.aborted)return;
      const chunk=requests.slice(offset,offset+75);
      try{
        const cards=await lookupExactBatch(chunk,{signal});
        if(Array.isArray(cards)&&cards.length===chunk.length){
          for(let i=0;i<chunk.length;i++){
            if(cards[i])exactCache.set(cacheKey(chunk[i]),clone(cards[i]));
          }
        }
      }catch{}
    }
  }
  return {resolveRow,prefetchRows,prepareDeck};
}
