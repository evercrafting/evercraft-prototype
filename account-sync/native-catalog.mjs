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
export function createNativeCatalog({readCard,findCard,lookupExact}){
  async function exact({name,printing_id,set_code,collector_number,finish},base){
    let card=base,id;
    const wanted={name,printing_id,set_code,collector_number,finish};
    try{id=identity(card);}catch{}
    if(!id||!match(wanted,id)){
      // A partial selected print without a UUID or full set/collector pair
      // cannot prove the exact printing; do not turn it into a named search.
      if(!uuid(printing_id)&&!(nonempty(set_code)&&nonempty(collector_number)))throw unavailable();
      card=await lookupExact({printingId:printing_id??null,setCode:set_code??null,collectorNumber:collector_number??null});
      id=identity(card);if(!match(wanted,id))throw unavailable();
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
  async function prepareDeck(deck){
    const resolved=new Map();
    for(const [key,qty] of Object.entries(deck.cards??{})){
      if(qty===0)continue;
      if(!slug(key)||!Number.isSafeInteger(qty)||qty<0)throw unavailable();
      const base=readCard(key);
      if(!base||base.s!==key||!nonempty(base.n))throw unavailable();
      const selected=deck.pr?.[key]??null;
      if(selected!==null){
        const wanted={name:base.n,printing_id:selected.id||null,set_code:selected.set??null,
          collector_number:selected.cn==null?null:String(selected.cn),finish:selected.finish};
        if(!(uuid(wanted.printing_id)||nonempty(wanted.set_code)&&nonempty(wanted.collector_number))||
          !(wanted.finish===null||validFinish(wanted.finish)))throw unavailable();
        const {id}=await exact(wanted,base);
        if(id.slug!==key)throw unavailable();
        resolved.set(key,{selection:clone(selected),result:verified(id,{
          printingId:wanted.printing_id??id.printingId,setCode:wanted.set_code??id.setCode,
          collectorNumber:wanted.collector_number??id.collectorNumber,finish:wanted.finish})});
      }else{
        // The actual bundled data includes legacy set/collector/finish
        // records without a Scryfall UUID. Resolve that EXACT printing via
        // its existing coordinates, never a current named-card default.
        const finish=base.fin?.[0];
        if(!validFinish(finish))throw unavailable();
        const {id}=await exact({name:base.n,printing_id:base.sid??null,set_code:base.set??null,
          collector_number:base.cn==null?null:String(base.cn),finish},base);
        if(id.slug!==key)throw unavailable();
        resolved.set(key,{selection:null,result:verified(id,{finish})});
      }
    }
    return (key,selected)=>{
      const entry=resolved.get(key);
      // The closure checks that the same printing selection was supplied to
      // the codec; a caller cannot reuse a resolver for a modified draft.
      if(!entry||JSON.stringify(entry.selection)!==JSON.stringify(selected??null))throw unavailable();
      return clone(entry.result);
    };
  }
  return {resolveRow,prepareDeck};
}
