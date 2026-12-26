// Unwired collection contract: repo.transaction verifies owner-scoped serializable state+receipt commit.
const fail=(code,detail)=>{throw Object.assign(new Error(code),{code,...detail})};
// Use the same bounds for snapshot admission and every row-creating write.
export const COLLECTION_LIMITS=Object.freeze({binders:1000,cardRows:10000});
const requireCapacity=(records,limit,code)=>{if(Object.keys(records).length>=limit)fail(code,{limit})};
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!Object.hasOwn(Object.prototype,v);
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:undefined;
// Reject schema-1 fields that a snapshot round trip cannot preserve.
const exactKeys=(value,keys)=>!!value&&typeof value==="object"&&!Array.isArray(value)&&
 Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
// Schema 1 has no private condition/note fields. Never accept an annotated
// write or emit an apparently complete backup that would discard those fields.
const rejectAnnotations=row=>{
 if(row&&["condition","note","notes"].some(field=>Object.hasOwn(row,field)))fail("unsupported-collection-annotations");
};
const conditions=new Set(["near-mint","lightly-played","moderately-played","heavily-played","damaged"]);
const readGroup=(group,condition,note,code="invalid-collection-group")=>{
 if(!uuid(group)||(condition!==null&&!conditions.has(condition))||
  (note!==null&&(typeof note!=="string"||[...note].length>500||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(note))))fail(code);
 return {group,condition,note};
};
const rowKey=(printing,finish,binder,group)=>[printing,finish,binder??"",...(group?[group]:[])].join(":");
const groupSignature=({printing,finish,condition,note})=>JSON.stringify([printing,finish,condition,note]);
const privateFingerprint=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
 new TextEncoder().encode(value))),byte=>byte.toString(16).padStart(2,"0")).join("");
const empty=()=>({version:0,binders:{},cards:{},receipts:{}});
const snapshotFormat="evercraft-collection", validFinish=v=>["nonfoil","foil","etched"].includes(v);
const normalizeName=v=>typeof v==="string"?v.trim().normalize("NFC"):"";
const validName=v=>v&&v.length<=70&&!/[\u0000-\u001f]/.test(v);
// Single parser for local file review and the final authoritative restore.
// The server must independently validate, verify exact catalog identity and
// commit atomically to the empty target with the expected version.
function validateCollectionSnapshot(snapshot){
   if(!exactKeys(snapshot,["format","schema","binders","cards"])||snapshot.format!==snapshotFormat||
    ![1,2].includes(snapshot.schema)||!Array.isArray(snapshot.binders)||!Array.isArray(snapshot.cards)||
    snapshot.binders.length>COLLECTION_LIMITS.binders||snapshot.cards.length>COLLECTION_LIMITS.cardRows)fail("invalid-collection-snapshot");
   const binders={}, cards=new Map(), groups=new Map();
   for(const b of snapshot.binders){
    const name=normalizeName(b?.name);
    if(!exactKeys(b,["id","name"])||!key(b.id)||!validName(name)||own(binders,b.id))fail("invalid-collection-snapshot");
    binders[b.id]={id:b.id,name};
   }
   for(const c of snapshot.cards){
    if(!c)fail("invalid-collection-snapshot");
    const shape=["printing","finish","binder","quantity"];
    if(snapshot.schema===1)rejectAnnotations(c);
    else shape.push("group","condition","note");
    if(!exactKeys(c,shape))fail("invalid-collection-snapshot");
    const {printing,finish,binder,quantity}=c;
    let grouped={};
    if(snapshot.schema===2){
     if(c.group===null){
      if(c.condition!==null||c.note!==null)fail("invalid-collection-snapshot");
     }else{
      grouped=readGroup(c.group,c.condition,c.note,"invalid-collection-snapshot");
      const signature=groupSignature({printing,finish,...grouped});
      if(groups.has(c.group)&&groups.get(c.group)!==signature)fail("invalid-collection-snapshot");
      groups.set(c.group,signature);
     }
    }
    if(!uuid(printing)||!validFinish(finish)||(binder!==null&&(!key(binder)||!own(binders,binder)))||
     !Number.isSafeInteger(quantity)||quantity<1||quantity>9999)fail("invalid-collection-snapshot");
    const k=rowKey(printing,finish,binder,grouped.group);
    if(cards.has(k))fail("invalid-collection-snapshot");
    cards.set(k,{printing,finish,binder,quantity,...grouped});
   }
   if(snapshot.schema===2&&groups.size===0)fail("invalid-collection-snapshot");
 return {binders,cards};
}
// Expose a read-only, closed-format file review, not permission to restore.
// This copy has no owner, device, receipt or other account data.
export function collectionSnapshotReview(snapshot){
 const {binders,cards}=validateCollectionSnapshot(snapshot);
 const safeBinders=Object.freeze(Object.values(binders).map(b=>Object.freeze(b)));
 const safeCards=Object.freeze([...cards.values()].map(c=>Object.freeze(snapshot.schema===2&&!Object.hasOwn(c,"group")
  ?{...c,group:null,condition:null,note:null}:c)));
 const file=Object.freeze({format:snapshotFormat,schema:snapshot.schema,binders:safeBinders,cards:safeCards});
 return Object.freeze({snapshot:file,cardRows:safeCards.length,binderCount:safeBinders.length,
  totalCopies:safeCards.reduce((n,c)=>n+c.quantity,0),hasPrivateNotes:safeCards.some(c=>c.note!==null&&typeof c.note==="string")});
}
// Worst-case schema-2 10,000 rows × 500 four-byte Unicode code points +
// bounded identifiers/JSON overhead, plus binder names, fits this 32 MiB
// envelope. Refuse larger inputs before decoding; never truncate an export.
export const COLLECTION_FILE_MAX_BYTES=32*1024*1024;
export async function reviewCollectionFile(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>COLLECTION_FILE_MAX_BYTES||typeof file.arrayBuffer!=="function")fail("invalid-collection-file");
 let snapshot;
 try{
  const bytes=await file.arrayBuffer();
  if(bytes.byteLength!==file.size)fail("invalid-collection-file");
  snapshot=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }catch{fail("invalid-collection-file");}
 return collectionSnapshotReview(snapshot);
}
export function createCollectionService({verifySession,repo,catalog}){
 const owner=async auth=>{const s=(await verifySession(auth))?.subject;if(!uuid(s))fail("unauthorized");return s};
 // null is reserved for a definitive exact-ID miss. An exception is retryable;
 // malformed or mismatched metadata cannot authorize this printing/finish.
 const verifyExact=async(printing,finish,cache)=>{
  const detail={printing,finish};
  let row;
  if(cache?.has(printing))row=cache.get(printing);
  else{
   try{row=await catalog.byExactPrinting(printing)}catch{fail("catalog-unavailable",detail)}
   if(row===null)fail("unresolved-printing",detail);
  }
  if(row?.id!==printing||!Array.isArray(row.games)||!row.games.includes("paper")||
   !Array.isArray(row.finishes)||!row.finishes.includes(finish)||
   typeof row.set!=="string"||!row.set.trim()||
   typeof row.collector_number!=="string"||!row.collector_number.trim())fail("unverified-printing",detail);
  cache?.set(printing,row);
  return {oracle:row.oracle_id??null,set:row.set,collector:row.collector_number,language:row.lang??null};
 };

 return {
  // Collections-only snapshot: never includes an owner, credentials, receipts or deck data.
  // The caller must show review/confirmation; restore is deliberately empty-target only.
  async exportSnapshot(auth){
   const state=await repo.read(await owner(auth))??empty();
   const rows=Object.values(state.cards), schema=rows.some(row=>Object.hasOwn(row,"group"))?2:1;
   const groups=new Map();
   const cards=rows.map(row=>{
    const {printing,finish,binder,quantity}=row, plain={printing,finish,binder,quantity};
    if(!Object.hasOwn(row,"group")){
     rejectAnnotations(row);
     return schema===1?plain:{...plain,group:null,condition:null,note:null};
    }
    const grouped={...plain,...readGroup(row.group,row.condition,row.note)};
    const signature=groupSignature(grouped);
    if(groups.has(row.group)&&groups.get(row.group)!==signature)fail("collection-group-conflict");
    groups.set(row.group,signature);
    return grouped;
   });
   return {format:snapshotFormat,schema,binders:Object.values(state.binders).map(({id,name})=>({id,name})),cards};
  },
  async restoreSnapshot(auth,{snapshot,operation,version}={}){
   const subject=await owner(auth);
   if(!uuid(operation)||!Number.isSafeInteger(version)||version<0)fail("invalid-collection-snapshot");
   const {binders,cards}=validateCollectionSnapshot(snapshot);
   const rawFingerprint=JSON.stringify([version,"restore-collection",Object.entries(binders).sort(),[...cards].sort()]);
   const fingerprint=snapshot.schema===2?"restore-v2:"+await privateFingerprint(rawFingerprint):rawFingerprint;
   return repo.transaction(subject,async current=>{
    const s=structuredClone(current??empty()), prior=own(s.receipts,operation);
    if(prior){
     if(prior.fingerprint!==fingerprint)fail("operation-conflict");
     return {state:s,value:{version:prior.version,replayed:true}};
    }
    if(s.version!==version)fail("version-conflict");
    if(Object.keys(s.binders).length||Object.keys(s.cards).length)fail("collection-not-empty");
    if(Object.keys(s.receipts).length>=50000)fail("receipt-capacity");
    const catalogRows=new Map();
    for(const [k,card] of cards){
     s.cards[k]={...card,...await verifyExact(card.printing,card.finish,catalogRows)};
    }
    s.binders=binders;
    s.receipts[operation]={fingerprint,version:++s.version};
    return {state:s,value:{version:s.version,replayed:false}};
   });
  },
  async read(auth){const s=await repo.read(await owner(auth))??empty();return structuredClone({version:s.version,cards:Object.values(s.cards),binders:Object.values(s.binders)})},
  async apply(auth,p){
   const subject=await owner(auth);
   if(!p||Object.hasOwn(p,"owner")||!uuid(p.operation)||!Number.isSafeInteger(p.version)||p.version<0)fail("invalid-request");
   const {operation,version,type}=p,binder=p.binder??null;
   const hasGroup=Object.hasOwn(p,"group");
   if(type!=="annotate"&&(!hasGroup||type!=="put"))rejectAnnotations(p);
   if(hasGroup&&(!uuid(p.group)||!["put","transfer","annotate"].includes(type)))fail("invalid-collection-group");
   if(Object.hasOwn(p,"notes"))fail("unsupported-collection-annotations");
   let cmd;
   if(type==="put"){
    const {printing,quantity,finish}=p;
    if((binder!==null&&!key(binder))||!uuid(printing)||!["nonfoil","foil","etched"].includes(finish)||!Number.isInteger(quantity)||quantity<0||quantity>9999)fail("invalid-card");
    cmd={type,binder,printing,quantity,finish,...(hasGroup?readGroup(p.group,p.condition??null,p.note??null):{})};
   }else if(type==="transfer"){
    const {printing,quantity,finish}=p,from=p.from??null,to=p.to??null;
    if(from===to||(from!==null&&!key(from))||(to!==null&&!key(to))||!uuid(printing)||
      !["nonfoil","foil","etched"].includes(finish)||!Number.isInteger(quantity)||quantity<1||quantity>9999)fail("invalid-transfer");
    cmd={type,printing,finish,quantity,from,to,...(hasGroup?{group:p.group}:{})};
   }else if(type==="annotate"){
    const {printing,finish,quantity,targetGroup,condition,note}=p;
    const fields=["operation","version","type","binder","printing","finish","quantity","targetGroup","condition","note",...(hasGroup?["group"]:[])];
    if(!exactKeys(p,fields)||(p.binder!==null&&!key(p.binder))||!uuid(printing)||!validFinish(finish)||
       !Number.isSafeInteger(quantity)||quantity<1||quantity>9999||targetGroup===p.group)fail("invalid-annotation-edit");
    readGroup(targetGroup,condition,note,"invalid-annotation-edit");
    cmd={type,binder,printing,finish,quantity,targetGroup,condition,note,...(hasGroup?{group:p.group}:{})};
   }else{
    if(!key(binder)||!["create-binder","rename-binder","delete-binder"].includes(type))fail("invalid-binder");
    if(type==="create-binder"||type==="rename-binder"){
     const name=normalizeName(p.name);
     if(!validName(name))fail("invalid-name");
     cmd={type,binder,name};
    }else cmd={type,binder};
   }
   const rawFingerprint=JSON.stringify([version,cmd]);
   const fingerprint=hasGroup||type==="annotate"?"group-v2:"+await privateFingerprint(rawFingerprint):rawFingerprint;
   return repo.transaction(subject,async current=>{
    const s=structuredClone(current??empty()), prior=own(s.receipts,operation);
    if(prior){
     if(prior.fingerprint!==fingerprint)fail("operation-conflict");
     return {state:s,value:{version:prior.version,replayed:true}};
    }
    if(s.version!==version)fail("version-conflict");
    if(Object.keys(s.receipts).length>=50000)fail("receipt-capacity");
    if(type==="put"){
     if(binder!==null&&!own(s.binders,binder))fail("binder-not-found");
     const {printing,quantity,finish,group}=cmd, k=rowKey(printing,finish,binder,group);
     if(!group)rejectAnnotations(own(s.cards,k));
     if(quantity===0)delete s.cards[k];else{
      if(group&&Object.values(s.cards).some(row=>row.group===group&&groupSignature(row)!==groupSignature(cmd))){
       fail("collection-group-conflict");
      }
      if(!own(s.cards,k))requireCapacity(s.cards,COLLECTION_LIMITS.cardRows,"card-row-capacity");
      const annotations=group?{group,condition:cmd.condition,note:cmd.note}:{};
      s.cards[k]={printing,...await verifyExact(printing,finish),finish,binder,quantity,...annotations};
     }
    }else if(type==="transfer"){
     const {printing,finish,quantity,from,to,group}=cmd;
     if((from!==null&&!own(s.binders,from))||(to!==null&&!own(s.binders,to)))fail("binder-not-found");
     const source=rowKey(printing,finish,from,group),destination=rowKey(printing,finish,to,group);
     const card=own(s.cards,source), existing=own(s.cards,destination);
     if(!group){rejectAnnotations(card);rejectAnnotations(existing);}
     else if(card&&existing&&groupSignature(card)!==groupSignature(existing))fail("collection-group-conflict");
     const remainder=(card?.quantity??0)-quantity;
     if(remainder<0)fail("transfer-overdraw");
     const next=(own(s.cards,destination)?.quantity??0)+quantity;
     if(next>9999)fail("quantity-out-of-range");
     if(remainder>0&&!own(s.cards,destination))requireCapacity(s.cards,COLLECTION_LIMITS.cardRows,"card-row-capacity");
     s.cards[destination]={...card,binder:to,quantity:next};
     if(remainder>0)s.cards[source]={...card,quantity:remainder};else delete s.cards[source];
    }else if(type==="annotate"){
     const {printing,finish,quantity,group,targetGroup,condition,note}=cmd;
     if(binder!==null&&!own(s.binders,binder))fail("binder-not-found");
     const source=rowKey(printing,finish,binder,group),card=own(s.cards,source);
     if(!card||quantity>card.quantity)fail("annotation-overdraw");
     if(group){
      readGroup(card.group,card.condition,card.note);
      if(card.group!==group||Object.values(s.cards).some(row=>row.group===group&&groupSignature(row)!==groupSignature(card)))fail("collection-group-conflict");
     }else rejectAnnotations(card);
     if((card.condition??null)===condition&&(card.note??null)===note)fail("annotation-no-change");
     // An annotation edit moves existing physical copies, never re-adds them
     // or consults the catalog for a different printing. Keep the group ID
     // if the entire group is at this location. Split only when the selected
     // subset or other locations must retain their original annotations.
     const remainder=card.quantity-quantity;
     const shared=!!group&&Object.entries(s.cards).some(([k,row])=>k!==source&&row.group===group);
     const destinationGroup=group&&!shared&&remainder===0?group:targetGroup;
     if(destinationGroup!==group&&Object.values(s.cards).some(row=>row.group===destinationGroup))fail("collection-group-conflict");
     const destination=rowKey(printing,finish,binder,destinationGroup);
     if(remainder>0)requireCapacity(s.cards,COLLECTION_LIMITS.cardRows,"card-row-capacity");
     if(remainder>0)s.cards[source]={...card,quantity:remainder};else delete s.cards[source];
     s.cards[destination]={...card,group:destinationGroup,condition,note,quantity};
    }else if(type==="create-binder"){
     if(own(s.binders,binder))fail("binder-exists");
     requireCapacity(s.binders,COLLECTION_LIMITS.binders,"binder-capacity");
     s.binders[binder]={id:binder,name:cmd.name};
    }else if(type==="rename-binder"){
     if(!own(s.binders,binder))fail("binder-not-found");
     s.binders[binder]={...s.binders[binder],name:cmd.name};
    }else{
     if(!own(s.binders,binder))fail("binder-not-found");
     for(const [k,row] of Object.entries(s.cards)){
      if(row.binder!==binder)continue;
      const next=rowKey(row.printing,row.finish,null,row.group), existing=own(s.cards,next);
      if(!row.group){rejectAnnotations(row);rejectAnnotations(existing);}
      else{
       readGroup(row.group,row.condition,row.note);
       if(existing&&groupSignature(row)!==groupSignature(existing))fail("collection-group-conflict");
      }
      const quantity=(own(s.cards,next)?.quantity??0)+row.quantity;
      if(quantity>9999)fail("quantity-out-of-range");
      s.cards[next]={...row,binder:null,quantity};delete s.cards[k];
     }
     delete s.binders[binder];
    }
    s.receipts[operation]={fingerprint,version:++s.version};
    return {state:s,value:{version:s.version,replayed:false}};
   });
  }
 };
}

// Read-only projection of ONE verified owner's current snapshot. Caller must
// discard this on scope change; it is not an account lookup or durable cache.
// Count actual copies across locations/groups, never deck membership. Missing
// or conflicting oracle metadata must not produce false unique/owned claims.
export function collectionOwnership(cards){
 const printings=new Map(),oracles=new Map();
 let totalCopies=0,unresolvedPrintings=0;
 for(const row of cards){
  if(!uuid(row?.printing)||!["nonfoil","foil","etched"].includes(row.finish)||
     !Number.isSafeInteger(row.quantity)||row.quantity<1||row.quantity>9999)fail("invalid-collection-row");
  let entry=printings.get(row.printing);
  if(!entry){entry={quantity:0,finishes:new Map(),ids:new Set(),unresolved:false};printings.set(row.printing,entry);}
  entry.quantity+=row.quantity;
  entry.finishes.set(row.finish,(entry.finishes.get(row.finish)??0)+row.quantity);
  if(uuid(row.oracle))entry.ids.add(row.oracle);else entry.unresolved=true;
  totalCopies+=row.quantity;
 }
 for(const entry of printings.values()){
  if(entry.unresolved||entry.ids.size!==1){unresolvedPrintings++;continue;}
  const oracle=entry.ids.values().next().value;
  oracles.set(oracle,(oracles.get(oracle)??0)+entry.quantity);
 }
 const complete=unresolvedPrintings===0;
 return Object.freeze({
  totalCopies,distinctPrintings:printings.size,knownUniqueCards:oracles.size,unresolvedPrintings,
  exactOwned(printing,finish){
   if(!uuid(printing)||(finish!==undefined&&!["nonfoil","foil","etched"].includes(finish)))fail("invalid-card");
   const entry=printings.get(printing);
   return (finish===undefined?entry?.quantity:entry?.finishes.get(finish))??0;
  },
  // When incomplete, quantity is a verified lower bound only. Do not display
  // a "missing copies" conclusion from it or substitute a different printing.
  canonicalOwned(oracle){
   if(!uuid(oracle))fail("invalid-card");
   return Object.freeze({quantity:oracles.get(oracle)??0,complete});
  }
 });
}

// Read-only aggregation over exact printing + finish quantities. The quote
// adapter must use EverCraft's existing resolvePrice with refresh:false;
// the inventory service never fetches prices or stores quotes/notes together.
// USD current, last-known and estimate are intentionally separate; EUR only
// remains an alternative, not a guessed currency conversion.
export function collectionValueSummary(cards,quoteExact){
 const entries=new Map();
 let owned=0;
 for(const row of cards){
  if(!uuid(row?.printing)||!validFinish(row.finish)||!Number.isSafeInteger(row.quantity)||row.quantity<1||row.quantity>9999)fail("invalid-collection-row");
  const key=row.printing+":"+row.finish,entry=entries.get(key)??{printing:row.printing,finish:row.finish,quantity:0};
  entry.quantity+=row.quantity;owned+=row.quantity;entries.set(key,entry);
 }
 // BigInt protects exact integer cents even for many high-priced copies.
 const buckets={market:{copies:0,cents:0n},last:{copies:0,cents:0n,earliest:null,latest:null},estimate:{copies:0,cents:0n},eur:{copies:0,cents:0n,lastCopies:0}};
 let missing=0;
 for(const {printing,finish,quantity} of entries.values()){
  const envelope=quoteExact(printing,finish),quote=envelope?.quote;
  let bucket,lastDay;
  if(envelope?.printing===printing&&envelope.finish===finish&&quote&&typeof quote.amount==="number"&&quote.amount>0){
   if(quote.currency==="USD"){
    if(quote.kind==="market"&&quote.label==="Scryfall")bucket=buckets.market;
    else if(quote.kind==="last"&&/^Last verified · \d{4}-\d{2}-\d{2}$/.test(quote.label??"")){
     const day=quote.label.slice(-10),date=new Date(day+"T00:00:00Z");
     if(Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===day){bucket=buckets.last;lastDay=day;}
    }else if((quote.kind==="estimate"&&["Estimate · other printing, same finish","Estimate · paper printing, same finish"].includes(quote.label))||
      (quote.kind==="saved"&&quote.label==="Saved estimate"))bucket=buckets.estimate;
   }else if(quote.currency==="EUR"&&quote.kind==="alternative"&&["Cardmarket","Last verified · Cardmarket"].includes(quote.label))bucket=buckets.eur;
  }
  const cents=Math.round(quote?.amount*100);
  // Refuse implausible/invalid precision rather than claim a numeric total.
  if(!bucket||!Number.isSafeInteger(cents)||cents<1){missing+=quantity;continue;}
  bucket.copies+=quantity;bucket.cents+=BigInt(cents)*BigInt(quantity);
  if(lastDay){
   bucket.earliest=bucket.earliest===null||lastDay<bucket.earliest?lastDay:bucket.earliest;
   bucket.latest=bucket.latest===null||lastDay>bucket.latest?lastDay:bucket.latest;
  }
  if(bucket===buckets.eur&&quote.label==="Last verified · Cardmarket")bucket.lastCopies+=quantity;
 }
 const usdCopies=buckets.market.copies+buckets.last.copies+buckets.estimate.copies;
 return Object.freeze({owned,usdCopies,missing,
  usdCents:buckets.market.cents+buckets.last.cents+buckets.estimate.cents,
  ...Object.fromEntries(Object.entries(buckets).map(([key,bucket])=>[key,Object.freeze(bucket)]))});
}
