import {mountGrimoireWishlist} from "./grimoire-wishlist.mjs";
// Opt-in synthetic workspace only. Application routes must not import this until #119 acceptance.
import {COLLECTION_LIMITS,collectionOwnership,collectionSnapshotReview,reviewCollectionFile,collectionValueSummary} from "./collection-store.mjs";

// A Collections workspace creates its own native controls via DOM methods.
// The independent sealed account capture guard may admit those exact elements,
// not everything inside an arbitrary root and not any legacy data-a action.
const controls=new Set(["BUTTON","INPUT","SELECT","TEXTAREA","SUMMARY","LABEL","FORM"]);
const normalEvents=new Set(["click","input","change","keydown"]);
const selector="button,input,select,textarea,summary,label,form";
export function createCollectionNativeControls(host){
 const elements=new WeakSet();
 let closed=false;
 const isNative=node=>!!node&&node.ownerDocument===host.ownerDocument&&controls.has(node.tagName);
 const safe=node=>isNative(node)&&elements.has(node)&&host.isConnected&&host.contains(node)&&
   !node.disabled&&!node.hasAttribute("data-a")&&!node.hasAttribute("onclick")&&!node.hasAttribute("action")&&
   !node.hasAttribute("formaction")&&!node.closest("[data-a],a,[contenteditable],[role=button]");
 return Object.freeze({
  register(node){
   // Registration occurs when the trusted workspace creates a control, before
   // insertion; detached or replaced nodes are never admitted by allows.
   if(!closed&&isNative(node))elements.add(node);
   return node;
  },
  allows(event){
   if(closed||!event||!host.isConnected)return false;
   const target=event.target;
   if(!target||target.ownerDocument!==host.ownerDocument||!host.contains(target))return false;
   if(target.closest?.("[data-a],a,[contenteditable],[role=button]"))return false;
   if(event.type==="submit")return target.tagName==="FORM"&&safe(target);
   if(!normalEvents.has(event.type))return false;
   // A child icon/text inside a native tracked control is a legitimate
   // interaction. Do not promote arbitrary descendants to a form click.
   const nearest=target.closest?.(selector);
   return nearest?.tagName!=="FORM"&&safe(nearest);
  },
  close(){closed=true;}
 });
}

const countText=n=>n.toLocaleString("en-US");
const binderLimitCopy="This preview supports up to "+countText(COLLECTION_LIMITS.binders)+" binders.";
const rowLimitCopy="This preview supports up to "+countText(COLLECTION_LIMITS.cardRows)+" printing, finish, and location entries. You can still update existing entries.";

// A plain add belongs only to the unannotated row. Grouped copies remain
// separate even when the printing, finish and binder are identical.
export function unannotatedAddRequest(cards,binder,printing,finish,amount){
  const old=cards.find(c=>c.binder===binder&&c.printing===printing&&c.finish===finish&&!Object.hasOwn(c,"group"));
  if(!old&&cards.length>=COLLECTION_LIMITS.cardRows)return {error:"card-row-capacity"};
  const quantity=(old?.quantity??0)+amount;
  if(quantity>9999)return {error:"quantity-out-of-range"};
  return {request:{type:"put",binder,printing,finish,quantity}};
}
export function moveCopiesRequest(card,to,quantity){
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>card.quantity||to===card.binder)return null;
  return {type:"transfer",from:card.binder,to,printing:card.printing,finish:card.finish,quantity,
    ...(Object.hasOwn(card,"group")?{group:card.group}:{})};
}
export function moveOneRequest(card,to){return moveCopiesRequest(card,to,1);}
export function copyGroupQuantityRequest(card,quantity){
  if(!Number.isSafeInteger(quantity)||quantity<0||quantity>9999||quantity===card.quantity)return null;
  return {type:"put",binder:card.binder,printing:card.printing,finish:card.finish,quantity,
    ...(Object.hasOwn(card,"group")?{group:card.group,condition:card.condition,note:card.note}:{})};
}
const conditionNames={"near-mint":"Near mint","lightly-played":"Lightly played","moderately-played":"Moderately played","heavily-played":"Heavily played","damaged":"Damaged"};
function normalizedAnnotations(condition,note){
  if(condition==="")condition=null;
  if(condition!==null&&(typeof condition!=="string"||!Object.hasOwn(conditionNames,condition)))return null;
  if(note!==null&&(typeof note!=="string"||[...note].length>500||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(note)))return null;
  if(note!==null&&!note.trim())note=null;
  return {condition,note};
}
export function copyGroupAnnotationRequest(card,quantity,condition,note,newGroup=()=>crypto.randomUUID()){
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>card.quantity)return {error:"invalid-annotation-edit"};
  const annotations=normalizedAnnotations(condition,note);
  if(!annotations)return {error:"invalid-annotation-edit"};
  if(annotations.condition===(card.condition??null)&&annotations.note===(card.note??null))return {error:"annotation-no-change"};
  return {request:{type:"annotate",binder:card.binder,printing:card.printing,finish:card.finish,quantity,
    ...(Object.hasOwn(card,"group")?{group:card.group}:{}),...annotations,targetGroup:newGroup()}};
}

// The exact printing/finish plus the explicitly selected condition and note
// identify an annotation group. Reuse a matching group in the destination
// first, then another binder's identical group; never merge distinct groups
// or silently assign an existing annotation to a plain copy.
export function copyGroupAddRequest(cards,binder,printing,finish,amount,{condition=null,note=null}={},newGroup=()=>crypto.randomUUID()){
  if(!Number.isSafeInteger(amount)||amount<1||amount>9999)return {error:"quantity-out-of-range"};
  const annotations=normalizedAnnotations(condition,note);
  if(!annotations)return {error:"invalid-collection-group"};
  ({condition,note}=annotations);
  if(condition===null&&note===null)return unannotatedAddRequest(cards,binder,printing,finish,amount);
  const matching=cards.filter(c=>Object.hasOwn(c,"group")&&c.printing===printing&&c.finish===finish&&
    c.condition===condition&&c.note===note);
  const old=matching.find(c=>c.binder===binder);
  if(!old&&cards.length>=COLLECTION_LIMITS.cardRows)return {error:"card-row-capacity"};
  const quantity=(old?.quantity??0)+amount;
  if(quantity>9999)return {error:"quantity-out-of-range"};
  const group=old?.group??matching[0]?.group??newGroup();
  return {request:{type:"put",binder,printing,finish,quantity,group,condition,note}};
}
// A new reviewed row must establish exact-print evidence through the
// existing shared account preparation port. A quantity-only change to an
// already owned exact row uses its server-verified coordinates instead.
// Never prepare during search, scan, inspection, transfer, annotation,
// ordinary quantity management or bulk file review.
export function requiresSelectedPrintingPreparation(cards,request){
  return request?.type==="put"&&request.quantity>0&&!cards.some(row=>
    row.printing===request.printing&&row.finish===request.finish&&row.binder===request.binder&&
    (row.group??null)===(request.group??null));
}

// Public presentation metadata is not inventory authority. A cached name or
// picture for the same Oracle card (or edition alias) is not enough: bind it
// to the exact stored paper printing, finish and every known coordinate.
export function collectionOwnedPrintingMetadata(card,meta){
  if(!card||!meta||meta.id!==card.printing||typeof meta.name!=="string"||!meta.name.trim()||
     meta.set!==card.set||meta.collector_number!==card.collector||
     !Array.isArray(meta.games)||!meta.games.includes("paper")||
     !Array.isArray(meta.finishes)||!meta.finishes.includes(card.finish)||
     card.language!=null&&meta.lang!==card.language||card.oracle!=null&&meta.oracle_id!==card.oracle)return null;
  // The shared resolver normalizes its exact printing's full-card normal
  // image. If raw image coordinates are provided, never pick an unrelated
  // convenience image instead. Admit only a web or root-relative asset.
  const image=typeof meta.image==="string"&&(/^(?:https:\/\/|\/(?![\/\\]))/.test(meta.image))&&!/[\s\\]/.test(meta.image)&&
    (!meta.image_uris&&!meta.card_faces||meta.image===(meta.image_uris||meta.card_faces?.[0]?.image_uris)?.normal)
    ?meta.image:null;
  return Object.freeze({id:meta.id,name:meta.name,set:meta.set,collector_number:meta.collector_number,
    lang:meta.lang??null,oracle_id:meta.oracle_id??null,games:Object.freeze(["paper"]),
    finishes:Object.freeze(meta.finishes.filter(f=>["nonfoil","foil","etched"].includes(f))),image});
}

// Public oracle names are a separate search index projection, not the name
// or image of a particular physical printing. Admit only requested, known
// owned Oracle IDs and drop conflicting results rather than guessing.
export function collectionKnownOracleNames(oracleIds,records){
  const wanted=new Set((Array.isArray(oracleIds)?oracleIds:[]).filter(id=>typeof id==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))),names=new Map(),conflicts=new Set();
  for(const row of Array.isArray(records)?records:[]){
    if(!wanted.has(row?.oracle)||typeof row.name!=="string"||!row.name.trim()||conflicts.has(row.oracle))continue;
    if(names.has(row.oracle)&&names.get(row.oracle)!==row.name){names.delete(row.oracle);conflicts.add(row.oracle);continue;}
    names.set(row.oracle,row.name);
  }
  return names;
}

// One row per actual inventory location/copy group. The all-cards projection
// never creates an aggregate that could later be mistaken for a movable copy.
export function collectionBrowseRows(cards,describe,{all=false,binder=null,query="",finish="",condition="",order="name",oracleNames=new Map(),onUnresolved=()=>{}}={}){
  const normalized=query.trim().toLowerCase(),metaByPrinting=new Map(),rows=[];
  const text=value=>typeof value==="string"?value.toLowerCase():"";
  for(const card of cards){
    if(!all&&card.binder!==binder)continue;
    if(finish&&card.finish!==finish)continue;
    if(condition&&(condition==="unspecified"?card.condition!=null:card.condition!==condition))continue;
    if(!metaByPrinting.has(card.printing))metaByPrinting.set(card.printing,describe(card.printing,{oracle:card.oracle??null}));
    const meta=collectionOwnedPrintingMetadata(card,metaByPrinting.get(card.printing));
    if(!meta)onUnresolved(card);
    if(normalized&&![meta?.name,oracleNames.get(card.oracle),card.set,card.collector,card.language,card.finish,card.printing,
      text(card.set)+" #"+text(card.collector)].some(value=>text(value).includes(normalized)))continue;
    rows.push([card,meta]);
  }
  const identity=card=>JSON.stringify([card.printing,card.finish,card.binder,card.group??null]);
  const name=(card,meta)=>typeof meta?.name==="string"&&meta.name?meta.name:card.printing;
  // Keep the inexpensive small-result comparator unchanged.
  if(rows.length<512)return rows.sort(([a,m],[b,n])=>(order==="quantity"?b.quantity-a.quantity:0)||
    name(a,m).localeCompare(name(b,n))||identity(a).localeCompare(identity(b)));
  // Most quantity comparisons need no secondary key. Cache the exact
  // identity only when quantities AND names tie, avoiding repeated work
  // on common one-copy inventories without decorating untied quantities.
  if(order==="quantity"){
    const ties=new WeakMap();
    const tieKey=card=>{
      let key=ties.get(card);
      if(key===undefined){key=identity(card);ties.set(card,key);}
      return key;
    };
    return rows.sort(([a,m],[b,n])=>b.quantity-a.quantity||
      name(a,m).localeCompare(name(b,n))||tieKey(a).localeCompare(tieKey(b)));
  }
  const keyed=rows.map(row=>({row,name:name(...row),identity:identity(row[0])}));
  keyed.sort((a,b)=>a.name.localeCompare(b.name)||a.identity.localeCompare(b.identity));
  return keyed.map(({row})=>row);
}

// Keep every verified paper choice returned by the shared resolver. Collapse
// byte-compatible duplicate IDs, but fail closed on conflicting identity for
// the same printing instead of letting order pick a different physical card.
export function collectionPrintingChoices(rows){
  const found=new Map(),conflicted=new Set();
  for(const row of Array.isArray(rows)?rows:[]){
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row?.id??"")||
       typeof row.name!=="string"||!row.name.trim()||typeof row.set!=="string"||!row.set||
       typeof row.collector_number!=="string"||!row.collector_number||!Array.isArray(row.games)||!row.games.includes("paper")||
       !Array.isArray(row.finishes)||!row.finishes.some(f=>["nonfoil","foil","etched"].includes(f)))continue;
    if(conflicted.has(row.id))continue;
    const signature=JSON.stringify([row.name,row.set,row.collector_number,row.lang??null,row.oracle_id??null,
      [...new Set(row.finishes.filter(f=>["nonfoil","foil","etched"].includes(f)))].sort()]);
    const prior=found.get(row.id);
    if(prior&&prior.signature!==signature){found.delete(row.id);conflicted.add(row.id);continue;}
    if(!prior)found.set(row.id,{row,signature});
  }
  return [...found.values()].map(entry=>entry.row);
}

export function filterCollectionPrintings(rows,query){
  const normalize=value=>String(value??"").normalize("NFKC").toLocaleLowerCase("en-US").replace(/#/g," ");
  const terms=normalize(query).trim().split(/\s+/).filter(Boolean);
  if(!terms.length)return rows;
  return rows.filter(row=>{
    const text=[row.name,row.set,row.set_name,row.collector_number,row.lang].map(normalize).join(" ");
    return terms.every(term=>text.includes(term));
  });
}

// Only public exact catalog identity crosses the shared card-viewer seam.
// Physical quantity, condition, private notes, location and group never do.
export function collectionCardInspectionRequest(card){
  const uuid=value=>typeof value==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
  if(!uuid(card?.printing)||!["nonfoil","foil","etched"].includes(card.finish)||
     typeof card.set!=="string"||!card.set||typeof card.collector!=="string"||!card.collector)return null;
  if(card.oracle!=null&&!uuid(card.oracle))return null;
  if(card.language!=null&&(typeof card.language!=="string"||!card.language))return null;
  return Object.freeze({printing:card.printing,oracle:card.oracle??null,set:card.set,collector:card.collector,
    language:card.language??null,finish:card.finish});
}

// Direct manipulation of page content only. No swipe from controls or screen
// edges, no horizontal capture until intent is clear, no write on page turns.
export function binderSwipeIntent(dx,dy,width,{canPrevious,canNext,locked=false}){
  const x=Math.abs(dx),y=Math.abs(dy);
  if(!locked&&Math.max(x,y)<12)return {kind:"waiting",offset:0,turn:0};
  if((!locked&&y>=x/1.35)||(locked&&y>Math.max(24,x*1.5)))return {kind:"vertical",offset:0,turn:0};
  const direction=dx<0?1:dx>0?-1:0;
  const allowed=direction===1?canNext:direction===-1?canPrevious:false;
  const limit=Math.min(90,width*.28),threshold=Math.max(44,Math.min(100,width*.22));
  return {kind:"horizontal",offset:allowed?Math.sign(dx)*Math.min(x,limit):Math.sign(dx)*Math.min(x*.18,14),
    turn:allowed&&x>=threshold?direction:0};
}
function attachBinderPageSwipe(gallery,{canPrevious,canNext,allow,onTurn}){
  let active=null,suppressCardClick=false;
  const wrap=gallery.parentElement;
  const finish=()=>{
    const old=active;active=null;
    gallery.removeAttribute("data-page-dragging");gallery.style.removeProperty("--binder-swipe-offset");
    wrap.classList.remove("is-page-dragging");
    if(old&&gallery.hasPointerCapture?.(old.id))try{gallery.releasePointerCapture(old.id)}catch{}
  };
  gallery.addEventListener("pointerdown",event=>{
    if(active){suppressCardClick=true;finish();return;} // a second pointer may be a pinch, not a page turn
    suppressCardClick=false;
    const interactive=event.target.closest("button,a,input,select,textarea,summary,[role=button],[contenteditable]");
    const cardOpen=interactive?.matches("button[data-binder-card-open]");
    if(!event.isPrimary||!["touch","pen"].includes(event.pointerType)||event.button!==0||
       !allow()||event.clientX<18||event.clientX>gallery.ownerDocument.defaultView.innerWidth-18||
       (interactive&&!cardOpen))return;
    active={id:event.pointerId,x:event.clientX,y:event.clientY,width:gallery.getBoundingClientRect().width,locked:false};
  });
  function read(event){
    if(!active||event.pointerId!==active.id)return null;
    if(!allow()){finish();return null;}
    return binderSwipeIntent(event.clientX-active.x,event.clientY-active.y,active.width,{canPrevious,canNext,locked:active.locked});
  }
  gallery.addEventListener("pointermove",event=>{
    const motion=read(event);if(!motion)return;
    if(motion.kind==="vertical"){suppressCardClick=true;finish();return;}
    if(motion.kind!=="horizontal")return;
    suppressCardClick=true;
    if(!active.locked){
      active.locked=true;
      try{gallery.setPointerCapture(event.pointerId)}catch{}
    }
    wrap.classList.add("is-page-dragging");gallery.setAttribute("data-page-dragging","");
    gallery.style.setProperty("--binder-swipe-offset",motion.offset+"px");
    if(event.cancelable)event.preventDefault();
  });
  gallery.addEventListener("pointerup",event=>{
    const motion=read(event);if(!motion)return;
    // The gesture must have locked horizontally; a lone down/up is a tap.
    const turn=active.locked&&motion.kind==="horizontal"?motion.turn:0;
    if(motion.kind!=="waiting")suppressCardClick=true;
    finish();if(turn)onTurn(turn);
  });
  for(const type of ["pointercancel","lostpointercapture"])gallery.addEventListener(type,event=>{
    if(active?.id===event.pointerId){suppressCardClick=true;finish();}
  });
  gallery.addEventListener("click",event=>{
    // A touch drag starting on a card image must not open that card on release.
    // A new pointer contact resets the fence; keyboard activation (detail 0)
    // remains independent of the previous touch gesture.
    if(suppressCardClick&&event.detail!==0&&event.target.closest("[data-binder-card-open]")){
      event.preventDefault();event.stopImmediatePropagation();suppressCardClick=false;
    }
  },true);
}
// Review the current owner snapshot without mutating it. The service still
// performs the final atomic, versioned move-to-Unfiled and deletion.
export function binderDeletionReview(state,binder){
  if(binder===null)return null;
  const selected=state.binders.find(b=>b.id===binder);if(!selected)return null;
  const identity=card=>JSON.stringify([card.printing,card.finish,card.group??null]);
  const unfiled=new Map(state.cards.filter(c=>c.binder===null).map(c=>[identity(c),c.quantity]));
  const copies=state.cards.filter(c=>c.binder===binder);
  const blocked=copies.some(c=>(unfiled.get(identity(c))??0)+c.quantity>9999);
  return {request:{type:"delete-binder",binder},name:selected.name,quantity:copies.reduce((n,c)=>n+c.quantity,0),rows:copies.length,blocked};
}

// Only authoritative transaction rejections may clear the attempted envelope.
// Unknown transport failures (or a missing post-write read) retain the exact
// operation UUID, version and body for an explicit receipt retry. This is a
// single in-memory UI attempt, not #185's durable outbox or storage transport.
const transactionRejections=new Set(["binder-capacity","card-row-capacity","binder-exists","binder-not-found",
  "catalog-unavailable","unresolved-printing","unverified-printing","collection-group-conflict",
  "invalid-annotation-edit","annotation-no-change","annotation-overdraw",
  "invalid-binder","invalid-card","invalid-collection-group","invalid-name","invalid-request",
  "invalid-transfer","operation-conflict","quantity-out-of-range","receipt-capacity","transfer-overdraw","inventory-capacity",
  "unauthorized","unsupported-collection-annotations","version-conflict","collection-not-empty","invalid-collection-snapshot"]);
// The existing collection-store commit/replay receipt is closed and carries
// both the exact committed version and explicit replay boolean. A version
// alone (or an unrelated/overbroad response) cannot acknowledge an operation.
// Transport authentication and immutable operation binding remain the
// responsibility of the verified #185 command port.
export function isCollectionCommitReceipt(request,receipt){
  return Number.isSafeInteger(request?.version)&&request.version>=0&&
    typeof receipt==="object"&&receipt!==null&&!Array.isArray(receipt)&&
    Object.keys(receipt).length===2&&Object.hasOwn(receipt,"version")&&Object.hasOwn(receipt,"replayed")&&
    Number.isSafeInteger(receipt.version)&&receipt.version===request.version+1&&typeof receipt.replayed==="boolean";
}
export function createPreviewMutationAttempt({send,reload,prepare,newOperation=()=>crypto.randomUUID()}){
  let envelope=null,busy=false,closed=false,acknowledgedVersion=null,needsPreparation=false;
  const acknowledged=()=>acknowledgedVersion!==null;
  const clear=()=>{envelope=null;acknowledgedVersion=null;needsPreparation=false;};
  async function transmit(){
    if(closed)return {status:"closed"};
    if(busy)return {status:"busy"};
    if(!envelope)return {status:"idle"};
    const request=envelope;busy=true;
    try{
      if(needsPreparation){
        // Only an explicit reviewed acquisition opts into this stage. It
        // sends public coordinates, never quantity/binder/private notes.
        // Readiness is not a receipt and cannot advance the version floor.
        try{
          if(typeof prepare!=="function"||await prepare({printing:request.printing,finish:request.finish})!==true)
            throw Error("Printing verification unavailable");
        }catch(error){
          if(closed)return {status:"closed"};
          if(["unverified-printing","unresolved-printing","invalid-request"].includes(error?.code)){
            clear();return {status:"rejected",error,request};
          }
          // No mutation was dispatched. Retry keeps the immutable reviewed
          // request, or cancellation safely returns to selection.
          return {status:"preparation-unavailable"};
        }
        if(closed)return {status:"closed"};
        needsPreparation=false;
      }
      if(!acknowledged()){
        const receipt=await send(request);
        if(closed)return {status:"closed"};
        // The existing transaction contract commits exactly one revision and
        // replays that same receipt. An absent/invalid receipt is not proof
        // that the operation either committed or failed; keep its exact UUID.
        if(!isCollectionCommitReceipt(request,receipt))throw Error("Unverified collection receipt");
        acknowledgedVersion=receipt.version;
      }
      if(closed)return {status:"closed"};
      const snapshot=await reload(acknowledgedVersion);
      if(closed)return {status:"closed"};
      // A stale read (even if successful at the transport layer) cannot
      // confirm a just-committed mutation. A later retry only reads again.
      if(!Number.isSafeInteger(snapshot?.version)||snapshot.version<acknowledgedVersion)throw Error("Collection refresh predates receipt");
      clear();return {status:"committed"};
    }catch(error){
      if(closed)return {status:"closed"};
      if(!acknowledged()&&transactionRejections.has(error?.code)){
        clear();return {status:"rejected",error,request};
      }
      return {status:"uncertain",acknowledged:acknowledged()};
    }finally{busy=false;}
  }
  return Object.freeze({
    submit(request,version,{prepareExact=false}={}){
      if(closed)return Promise.resolve({status:"closed"});
      if(busy)return Promise.resolve({status:"busy"});
      if(envelope)return Promise.resolve(needsPreparation?{status:"preparation-unavailable"}:{status:"uncertain",acknowledged:acknowledged()});
      envelope=Object.freeze({...request,operation:newOperation(),version});
      needsPreparation=prepareExact===true&&request?.type==="put"&&request.quantity>0;
      return transmit();
    },
    retry:transmit,
    cancelPreparation(){
      if(closed||busy||!envelope||!needsPreparation)return false;
      clear();return true;
    },
    close(){closed=true;clear();}
  });
}

// A registered native button invokes the existing input handler exactly once.
// Keep pointer focus in the search field and never reopen an inactive keyboard.
export function bindCollectionSearchClear(input,button,current=()=>true){
  const sync=()=>{button.hidden=!input.value||input.disabled||input.readOnly;};
  const preserveFocus=event=>{if(event.button===0)event.preventDefault();};
  button.addEventListener("pointerdown",preserveFocus);
  button.addEventListener("mousedown",preserveFocus);
  button.addEventListener("click",event=>{
    if(!current()||!input.isConnected||!button.isConnected||input.disabled||input.readOnly||button.disabled||!input.value)return;
    event.preventDefault();
    if(event.detail===0&&input.ownerDocument.activeElement===button)input.focus({preventScroll:true});
    input.value="";
    sync();
    input.dispatchEvent(new input.ownerDocument.defaultView.Event("input",{bubbles:true}));
  });
  input.addEventListener("input",sync);
  input.addEventListener("compositionend",sync);
  sync();
}
export function mountBinderPreview(host,api,{signal,registerRefresh,registerControl,wishlist}={}){
  if(signal?.aborted)return Promise.resolve();
  const current=()=>!signal?.aborted;
  const doc=host.ownerDocument;
  let scanAbort,lookupAbort,lookupTimer,inspectionAbort,pendingAcquisitionReview,detailAbort,detailTimer;
  // Only the currently displayed page's admitted public presentation
  // projection. Not a catalog/cache, no persistence or other-owner reuse.
  let pageDetails=new Map();
  function stopPageDetails(clear=false){
    clearTimeout(detailTimer);detailTimer=null;detailAbort?.abort();detailAbort=null;
    if(clear)pageDetails.clear();
  }
  const sharedSearch=typeof api.suggestCards==="function"&&typeof api.printingsForCard==="function";
  const canAdd=sharedSearch||typeof api.search==="function";
  let state, binder=null, page=0, view="grid", q="", order="name", finishFilter="",conditionFilter="",allCards=false,pending=false,generation=0;
  const allScope=Symbol("all-cards"),browseMemory=new Map(),warmed=new Map();
  // Only a caller from the existing account lifecycle requests this read.
  // A deferred Boolean, not a second inventory snapshot or periodic watcher.
  let initializing=true,revalidationRequested=false,revalidationRead=null,revalidationScheduled=false,reviewClear=()=>true;
  const revalidationEvents=["click","input","change","focusout","toggle"];
  function releaseWarmImages(){
    for(const image of warmed.values())image.removeAttribute("src");
    warmed.clear();
  }
  // Reserve only the immediately neighboring page image URLs. No full-binder
  // image prefetch, no durable cache and no separate network provider.
  function warmAdjacentImages(rows){
    const urls=part=>new Set(part.map(([,meta])=>meta?.image).filter(url=>typeof url==="string"&&url));
    const visible=urls(rows.slice(page*9,page*9+9));
    const desired=urls([...rows.slice(Math.max(0,(page-1)*9),page*9),...rows.slice((page+1)*9,(page+2)*9)]);
    for(const url of visible)desired.delete(url);
    for(const [url,image] of warmed)if(!desired.has(url)){image.removeAttribute("src");warmed.delete(url);}
    for(const url of desired)if(!warmed.has(url)){
      const image=doc.createElement("img");image.decoding="async";image.fetchPriority="low";image.src=url;
      warmed.set(url,image);
    }
  }
  const scopeKey=()=>allCards?allScope:binder;
  function recallBrowse(){
    const saved=browseMemory.get(scopeKey());
    ({page,view,q,order,finishFilter,conditionFilter}=saved??{page:0,view:"grid",q:"",order:"name",finishFilter:"",conditionFilter:""});
  }
  function switchScope(nextBinder,all=false){
    if(allCards===all&&(all||binder===nextBinder))return;
    browseMemory.set(scopeKey(),{page,view,q,order,finishFilter,conditionFilter});
    allCards=all;binder=nextBinder;recallBrowse();render();
  }
  const make=(tag,text)=>{const node=Object.assign(doc.createElement(tag),text===undefined?{}:{textContent:text});registerControl?.(node);return node;};
  const announce=make("p"), retryButton=make("button","Retry this change safely"), cancelPreparation=make("button","Cancel pending add"), body=make("div");
  retryButton.type="button";retryButton.hidden=true;
  cancelPreparation.type="button";cancelPreparation.hidden=true;
  announce.setAttribute("role","status"); host.replaceChildren(announce,retryButton,cancelPreparation,body);
  signal?.addEventListener("abort",()=>{
    generation++;scanAbort?.abort();scanAbort=null;clearTimeout(lookupTimer);lookupTimer=null;lookupAbort?.abort();lookupAbort=null;inspectionAbort?.abort();inspectionAbort=null;state=null;pendingAcquisitionReview=null;browseMemory.clear();stopPageDetails(true);releaseWarmImages();attempt.close();
    revalidationRequested=false;
    for(const event of revalidationEvents)host.removeEventListener(event,scheduleRevalidation,event==="toggle");
    host.replaceChildren();
  },{once:true});
  const add=(p,tag,text)=>p.appendChild(make(tag,text));
  const button=(p,text,action,off=false)=>{const b=add(p,"button",text);b.type="button";b.disabled=off;b.addEventListener("click",action);return b};
  // A native label with a separate control keeps the accessible name stable:
  // nesting option text in a label made exact label lookup ambiguous.
  function entryField(parent,label,tag){
    const field=add(parent,"div");field.className="collection-entry-field";
    const title=add(field,"label",label);
    const control=add(field,tag);
    control.id="collections-entry-"+crypto.randomUUID();title.htmlFor=control.id;
    return control;
  }
  function searchClear(input,field){
    field.classList.add("collection-search-clear-host");
    const clear=add(field,"button");clear.type="button";clear.className="collection-search-clear";
    clear.setAttribute("aria-label","Clear search");
    const icon=doc.createElementNS("http://www.w3.org/2000/svg","svg");
    icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");
    icon.setAttribute("fill","none");icon.setAttribute("stroke","currentColor");
    icon.setAttribute("stroke-width","2");icon.setAttribute("stroke-linecap","round");
    const lines=doc.createElementNS(icon.namespaceURI,"path");lines.setAttribute("d","m6 6 12 12M18 6 6 18");
    icon.append(lines);clear.append(icon);
    bindCollectionSearchClear(input,clear,current);
  }
  function wrapEntrySearch(input){
    const field=input.parentElement;
    const row=add(field,"div");row.className="collection-entry-search";
    row.appendChild(input);searchClear(input,row);
  }
  function searchField(parent,label,value,change){
    const field=add(parent,"div");field.className="collection-browse-search search";
    const title=add(field,"label",label);title.className="collection-visually-hidden";
    const icon=doc.createElementNS("http://www.w3.org/2000/svg","svg");
    icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");
    icon.setAttribute("fill","none");icon.setAttribute("stroke","currentColor");
    icon.setAttribute("stroke-width","2");icon.setAttribute("stroke-linecap","round");
    icon.setAttribute("stroke-linejoin","round");
    const circle=doc.createElementNS(icon.namespaceURI,"circle");circle.setAttribute("cx","11");circle.setAttribute("cy","11");circle.setAttribute("r","7");
    const handle=doc.createElementNS(icon.namespaceURI,"path");handle.setAttribute("d","m20 20-3.5-3.5");
    icon.append(circle,handle);field.appendChild(icon);
    const input=add(field,"input");input.type="search";input.value=value;input.autocomplete="off";
    input.id="collection-browse-"+crypto.randomUUID();title.htmlFor=input.id;input.placeholder=label;
    input.addEventListener("input",()=>change(input.value));searchClear(input,field);return input;
  }
  async function refresh(minimumVersion=0){
    if(!current())return;
    const rev=++generation,next=await api.read({signal});
    if(!current()||rev!==generation)return;
    // Never replace the displayed owner snapshot with an older revision,
    // including a stale cache/replica read after an acknowledged operation.
    if(!Number.isSafeInteger(next?.version)||next.version<Math.max(minimumVersion,state?.version??0))throw Error("Collection refresh is stale or invalid");
    publishSnapshot(next);return next;
  }
  function publishSnapshot(next){
    state=next;
    if(binder!==null&&!state.binders.some(b=>b.id===binder)){browseMemory.delete(binder);binder=null;recallBrowse();}
    render();
  }
  function revalidationSafe(){
    const focus=doc.activeElement;
    return current()&&!initializing&&!pending&&retryButton.hidden&&!scanAbort&&!lookupAbort&&!lookupTimer&&!inspectionAbort&&
      !(focus&&body.contains(focus)&&focus.matches("input,select,textarea"))&&reviewClear();
  }
  function scheduleRevalidation(){
    if(!revalidationRequested||revalidationScheduled||!current())return;
    revalidationScheduled=true;
    queueMicrotask(()=>{revalidationScheduled=false;if(revalidationRequested&&revalidationSafe())void drainRevalidation();});
  }
  function requestRevalidation(){
    if(!current())return Promise.resolve(false);
    revalidationRequested=true;return drainRevalidation();
  }
  function drainRevalidation(){
    if(revalidationRead)return revalidationRead;
    if(!revalidationRequested||!revalidationSafe())return Promise.resolve(false);
    revalidationRequested=false;
    const ticket=++generation;
    const task=(async()=>{
      try{
        const next=await api.read({signal});
        if(!current()||ticket!==generation)return false;
        if(!Number.isSafeInteger(next?.version)||next.version<(state?.version??0))throw Error("Collection refresh is stale or invalid");
        // A same-version read never remounts the page or resets a draft.
        if(state&&next.version===state.version)return true;
        // A review may have started while the read was in flight. Never
        // rebase its confirmation onto a newer version or destroy its draft.
        if(!revalidationSafe()){revalidationRequested=true;return false;}
        const viewport=host.closest("main.screen")??host,top=viewport.scrollTop;
        const focus=doc.activeElement;
        const control=focus&&body.contains(focus)&&focus.matches("button,summary")?
          {tag:focus.tagName,label:focus.getAttribute("aria-label")??focus.textContent}:null;
        publishSnapshot(next);
        viewport.scrollTop=top;
        if(control){
          const matches=[...body.querySelectorAll(control.tag)].filter(el=>(el.getAttribute("aria-label")??el.textContent)===control.label);
          if(matches.length===1)matches[0].focus({preventScroll:true});
        }
        announce.textContent="Collection updated from your account.";
        return true;
      }catch{
        if(current()&&ticket===generation&&revalidationSafe())
          announce.textContent="Collection couldn’t refresh. The displayed collection may be out of date.";
        return false;
      }
    })();
    revalidationRead=task;
    void task.finally(()=>{if(revalidationRead===task){revalidationRead=null;scheduleRevalidation();}});
    return task;
  }
  const attempt=createPreviewMutationAttempt({prepare:typeof api.prepare==="function"?request=>api.prepare(request,{signal}):undefined,send:request=>{
    if(request.type!=="restore-snapshot")return api.apply(request,{signal});
    const {snapshot,operation,version}=request;
    return api.restoreSnapshot({snapshot,operation,version},{signal});
  },reload:refresh});
  retryButton.addEventListener("click",()=>void mutate(null,true));
  cancelPreparation.addEventListener("click",()=>{
    if(!current()||!attempt.cancelPreparation())return;
    const control=pendingAcquisitionReview?.control;pendingAcquisitionReview=null;
    retryButton.hidden=true;cancelPreparation.hidden=true;announce.textContent="Add canceled. No cards were added.";
    if(control?.isConnected)control.focus();
  });
  async function mutate(request,retry=false,prepareExact=false,reviewedSelection=null){
    if(!current()||!state||pending)return;
    if(prepareExact&&retryButton.hidden)pendingAcquisitionReview=reviewedSelection;
    pending=true;retryButton.disabled=true;cancelPreparation.disabled=true;
    announce.textContent=prepareExact||retry&&!cancelPreparation.hidden?"Verifying exact printing…":"";
    try{
      const result=await (retry?attempt.retry():attempt.submit(request,state.version,{prepareExact}));
      if(!current())return;
      retryButton.hidden=!["uncertain","preparation-unavailable"].includes(result.status);
      cancelPreparation.hidden=result.status!=="preparation-unavailable";
      retryButton.textContent=result.status==="preparation-unavailable"?"Retry exact verification":"Retry this change safely";
      if(result.status==="preparation-unavailable"){
        const label=pendingAcquisitionReview?.label;
        announce.textContent=(label?"Couldn’t verify "+label+" yet.":"Printing verification is temporarily unavailable.")+" No cards were added. Retry verification or cancel.";
        retryButton.disabled=false;retryButton.focus();return;
      }
      pendingAcquisitionReview=null;
      if(result.status==="uncertain"){
        announce.textContent=result.acknowledged?"Change saved, but collection could not refresh. Retry safely before making another change.":"Could not confirm this change. Retry it safely before making another change.";
        retryButton.disabled=false;retryButton.focus();return;
      }
      if(result.status==="committed"){announce.textContent="Collection updated.";return;}
      if(result.status!=="rejected")return;
      const {error,request:rejected}=result;
      if(error.code==="binder-capacity"||error.code==="card-row-capacity"){
        announce.textContent=error.code==="binder-capacity"?binderLimitCopy:rowLimitCopy;
        return; // Preserve selection and draft on a confirmed capacity refusal.
      }
      if(error.code==="inventory-capacity"){
        announce.textContent="Collection capacity was reached. No copies were changed.";return;
      }
      if(rejected.type==="delete-binder"&&error.code==="quantity-out-of-range"){
        announce.textContent="Binder was not deleted. Unfiled would exceed the quantity limit for a copy group.";
        try{await refresh()}catch{}return;
      }
      if(rejected.type==="transfer"&&error.code==="quantity-out-of-range"){
        announce.textContent="The destination copy group would exceed its quantity limit. Choose fewer copies or another binder.";return;
      }
      if(rejected.type==="rename-binder"&&error.code==="invalid-name"){
        announce.textContent="Enter a valid binder name.";return;
      }
      if(rejected.type==="annotate"&&error.code==="invalid-annotation-edit"){
        announce.textContent="Check the quantity, condition and private note. No copies were changed.";return;
      }
      if(rejected.type==="restore-snapshot"){
        const message=({
          "catalog-unavailable":"Printing verification is temporarily unavailable. Your file is still reviewed; try again.",
          "unresolved-printing":"An exact printing in this file could not be found. Nothing was restored. Check the original file.",
          "unverified-printing":"An exact printing or finish could not be verified. Nothing was restored.",
          "invalid-collection-snapshot":"This file is not a supported collection snapshot. Nothing was restored.",
          "unsupported-collection-annotations":"This file contains unsupported annotations. Nothing was restored.",
          "collection-not-empty":"Your collection is no longer empty. Nothing was overwritten."
        })[error.code];
        if(message){announce.textContent=message;
          if(error.code==="collection-not-empty")try{await refresh()}catch{}
          return;
        }
      }
      if(rejected.type==="put"){
        const message=({
          "catalog-unavailable":"Printing verification is temporarily unavailable. Your selection is saved here; try again.",
          "unresolved-printing":"This exact printing could not be found. Check the printing before trying again.",
          "unverified-printing":"Couldn’t verify this exact printing and finish. No card was added.",
          "invalid-collection-group":"Check the condition and private note. No card was added."
        })[error.code];
        if(typeof message==="string"){announce.textContent=message;return;}
      }
      announce.textContent=error.code==="version-conflict"?"Your collection changed. Review the latest version before retrying.":"Collection wasn’t changed.";
      try{await refresh()}catch{}
    }finally{pending=false;retryButton.disabled=false;cancelPreparation.disabled=false;scheduleRevalidation();}
  }
  const wishes=wishlist?mountGrimoireWishlist({...wishlist,signal,add,button}):null;
  function render(){
    if(!current())return;
    scanAbort?.abort();scanAbort=null;clearTimeout(lookupTimer);lookupTimer=null;lookupAbort?.abort();lookupAbort=null;inspectionAbort?.abort();inspectionAbort=null;stopPageDetails(true);releaseWarmImages();
    reviewClear=()=>false;
    body.replaceChildren();
    const draftChecks=[];let displayedCopyReview=null;
    const intro=add(body,"header");add(intro,"h1","Grimoire");
    const inventoryHeading=add(intro,"h2","Collections");inventoryHeading.className="collection-inventory-heading";
    wishes?.section(intro);
    const ownership=collectionOwnership(state.cards);
    const stats=add(intro,"dl");stats.className="collection-stats";stats.setAttribute("aria-label","Collection totals");
    for(const [label,value] of [["Owned copies",countText(ownership.totalCopies)],
      ["Unique cards",ownership.unresolvedPrintings?"At least "+countText(ownership.knownUniqueCards):countText(ownership.knownUniqueCards)],
      ["Exact printings",countText(ownership.distinctPrintings)]]){
      const stat=add(stats,"div");add(stat,"dt",label);add(stat,"dd",value);
    }
    if(ownership.unresolvedPrintings)add(intro,"p",countText(ownership.unresolvedPrintings)+" printing"+(ownership.unresolvedPrintings===1?" has":"s have")+" unverified card identity.");
    if(typeof api.quoteExact==="function"){
      const value=add(intro,"details");value.className="collection-value";
      draftChecks.push(()=>value.open);
      add(value,"summary","Collection value");
      const result=add(value,"section");result.setAttribute("aria-label","Collection value breakdown");
      // On demand, only the existing public quote cache, no provider refresh
      // over the whole private inventory. All review stays in this scope.
      value.addEventListener("toggle",()=>{
        result.replaceChildren();if(!value.open||!current()||!value.isConnected)return;
        try{
          const summary=collectionValueSummary(state.cards,(printing,finish)=>api.quoteExact(printing,finish));
          if(!current()||!value.isConnected)return;
          // BigInt formatting avoids floating total or cross-currency conversion.
          const money=(cents,currency)=>(currency==="EUR"?"€":"$")+(cents/100n).toLocaleString("en-US")+"."+String(cents%100n).padStart(2,"0");
          if(!summary.owned){add(result,"p","No owned cards to value.");return;}
          const partial=summary.usdCopies<summary.owned;
          const approximate=summary.last.copies+summary.estimate.copies>0;
          add(result,"strong",summary.usdCopies?(approximate?(partial?"Estimated partial ":"Estimated "):partial?"Partial ":"")+"USD subtotal: "+money(summary.usdCents,"USD"):"USD value unavailable");
          add(result,"p",countText(summary.usdCopies)+" of "+countText(summary.owned)+" owned copies have USD prices or estimates.");
          const list=add(result,"dl");list.className="collection-value-breakdown";
          const lastDates=summary.last.earliest===summary.last.latest?summary.last.earliest:summary.last.earliest+"–"+summary.last.latest;
          for(const [label,bucket,currency] of [["Current · Scryfall",summary.market,"USD"],
            ["Last verified · Scryfall"+(lastDates?" · "+lastDates:""),summary.last,"USD"],["Comparable or saved estimates",summary.estimate,"USD"],
            ["Cardmarket (EUR only, excluded from USD)"+(summary.eur.lastCopies?" · "+countText(summary.eur.lastCopies)+" last verified":""),summary.eur,"EUR"]]){
            if(!bucket.copies)continue;
            const item=add(list,"div");add(item,"dt",label+" · "+countText(bucket.copies)+(bucket.copies===1?" copy":" copies"));add(item,"dd",money(bucket.cents,currency));
          }
          if(summary.missing)add(result,"p",countText(summary.missing)+" copies have no usable price.");
        }catch{if(current()&&value.isConnected)add(result,"p","Collection value unavailable.");}
      });
    }
    const binderHeading=add(body,"h2","Digital Binders");binderHeading.className="collection-binder-heading";
    const nav=add(body,"nav");nav.className="collection-binder-nav";nav.setAttribute("aria-label","Your binders");
    const selectBrowse=(id,all=false)=>{
      switchScope(id,all);
      body.querySelector('.collection-binder-nav [aria-pressed="true"]')?.focus({preventScroll:true});
    };
    const all=button(nav,"All Cards",()=>selectBrowse(null,true));
    all.setAttribute("aria-pressed",String(allCards));
    for(const b of [{id:null,name:"Unfiled"},...state.binders]){
      const item=button(nav,b.name,()=>selectBrowse(b.id));
      item.setAttribute("aria-pressed",String(!allCards&&binder===b.id));
    }
    // Do not reset a long binder strip to its first item when rendering a
    // selected binder. Move only this strip, not the surrounding screen.
    const selectedBrowse=nav.querySelector('[aria-pressed="true"]');
    if(selectedBrowse){
      const strip=nav.getBoundingClientRect(),item=selectedBrowse.getBoundingClientRect();
      if(item.right>strip.right-3)nav.scrollLeft+=item.right-strip.right+3;
      if(item.left<strip.left+3)nav.scrollLeft+=item.left-strip.left-3;
    }
    const binderFull=state.binders.length>=COLLECTION_LIMITS.binders;
    const rowsFull=state.cards.length>=COLLECTION_LIMITS.cardRows;
    if(binderFull)add(body,"p",binderLimitCopy);
    if(rowsFull)add(body,"p",rowLimitCopy);
    const quick=add(body,"div");quick.className="collection-binder-actions";
    const workspaceActions=make("div");workspaceActions.className="collection-workspace-actions";
    // Browse the physical page first; management and acquisition remain one
    // deliberate jump away, with no scope change or unsaved input clearing.
    const goTo=(selector)=>{const target=workspaceActions.querySelector(selector);if(!target)return;target.scrollIntoView({block:"start"});target.focus({preventScroll:true});};
    if(!allCards){
      if(canAdd)button(quick,"Add or scan",()=>goTo('section[aria-label="Add cards"] h2'));
      button(quick,"New binder",()=>goTo('form[aria-label="Create a binder"] input'),binderFull);
      if(binder!==null){
        const settings=button(quick,"Settings",()=>goTo('form[aria-label="Rename this binder"] input'));
        settings.setAttribute("aria-label","Binder settings");
      }
      const form=add(workspaceActions,"form"),nameLabel=add(form,"label","Binder name ");
      form.setAttribute("aria-label","Create a binder");
      const name=add(nameLabel,"input");name.maxLength=70;name.required=true;name.disabled=binderFull;
      draftChecks.push(()=>name.value!=="");
      const submit=add(form,"button","Create binder");submit.type="submit";submit.disabled=binderFull;
      form.addEventListener("submit",e=>{e.preventDefault();if(binderFull)return;void mutate({type:"create-binder",name:name.value,binder:crypto.randomUUID()});});
    }else if(canAdd){
      button(quick,"Add or scan to Unfiled",()=>{
        switchScope(null);body.querySelector('section[aria-label="Add cards"] input[type="search"]')?.focus();
      });
    }
    if(!allCards&&binder!==null){
      const selected=state.binders.find(b=>b.id===binder);
      const rename=add(workspaceActions,"form");rename.setAttribute("aria-label","Rename this binder");
      const renameLabel=add(rename,"label","New binder name ");
      const renameName=add(renameLabel,"input");renameName.maxLength=70;renameName.required=true;renameName.value=selected.name;
      draftChecks.push(()=>renameName.value!==selected.name);
      const renameButton=add(rename,"button","Rename binder");renameButton.type="submit";
      rename.addEventListener("submit",e=>{
        e.preventDefault();const next=renameName.value.trim().normalize("NFC");
        if(!next||next===selected.name||pending)return;
        void mutate({type:"rename-binder",binder:selected.id,name:next});
      });
      const manage=add(workspaceActions,"section");manage.setAttribute("aria-label","Binder management");
      const review=add(manage,"section");review.setAttribute("aria-label","Delete binder review");review.hidden=true;
      draftChecks.push(()=>!review.hidden);
      const open=button(manage,"Delete binder…",()=>{
        const plan=binderDeletionReview(state,selected.id);if(!plan||pending)return;
        const version=state.version;
        review.replaceChildren();review.hidden=false;open.hidden=true;
        add(review,"h3","Delete "+plan.name+"?");
        add(review,"p",plan.quantity?countText(plan.quantity)+(plan.quantity===1?" card will":" cards will")+" move to Unfiled. No cards will be removed from your collection.":"This binder is empty. No cards will be removed from your collection.");
        if(plan.blocked)add(review,"p","Unfiled would exceed the quantity limit for a copy group. Move some cards to another binder before deleting this one.");
        const cancel=button(review,"Cancel",()=>{review.hidden=true;open.hidden=false;open.focus();});
        button(review,"Delete binder, keep cards",()=>{
          if(pending||state.version!==version||binder!==selected.id)return;
          void mutate(plan.request);
        },plan.blocked);
        cancel.focus();
      });
    }
    if(!allCards&&canAdd){
      const entry=add(workspaceActions,"section");entry.setAttribute("aria-label","Add cards");
      add(entry,"h2","Add cards").tabIndex=-1;
      let selection=null,epoch=0;
      const search=add(entry,"form");
      const term=entryField(search,"Find exact printing","input");term.type="search";term.required=true;term.maxLength=100;term.autocomplete="off";term.spellcheck=false;term.enterKeyHint="search";
      wrapEntrySearch(term);
      const go=add(search,"button","Find printings");go.type="submit";
      const results=add(entry,"div"), entryStatus=add(entry,"p");
      draftChecks.push(()=>term.value!==""||results.childElementCount>0);
      entryStatus.setAttribute("role","status");
      const exactRows=collectionPrintingChoices;
      function invalidateEntry(){
        epoch++;scanAbort?.abort();scanAbort=null;clearTimeout(lookupTimer);lookupTimer=null;
        lookupAbort?.abort();lookupAbort=null;selection=null;results.replaceChildren();entryStatus.textContent="";
        return epoch;
      }
      // Use the shared instant paper directory with a single debounced
      // request, rather than moving or remounting the input as names arrive.
      term.addEventListener("input",()=>{
        const token=invalidateEntry(),query=term.value.trim();
        if(sharedSearch&&query.length>=2)lookupTimer=setTimeout(()=>{
          lookupTimer=null;if(token===epoch&&entry.isConnected&&current())void find(query,token);
        },240);
      });
      search.addEventListener("submit",event=>{
        event.preventDefault();const query=term.value.trim();if(!query||!current())return;
        void find(query,invalidateEntry());
      });
      async function find(query,token){
        if(sharedSearch){
          await runLookup(token,"Finding cards…",async options=>{
            const rows=await api.suggestCards(query,options);
            const seen=new Set();
            return (Array.isArray(rows)?rows:[]).filter(row=>{
              if(typeof row?.name!=="string"||!row.name||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/).test(row.oracle)||seen.has(row.oracle))return false;
              seen.add(row.oracle);return true;
            });
          },showCards);
        }else await runLookup(token,"Finding printings…",async options=>exactRows(await api.search(query,options)),showPrintings);
      }
      async function runLookup(token,message,load,display){
        lookupAbort?.abort();const controller=lookupAbort=new AbortController();
        entryStatus.textContent=message;
        const valid=()=>token===epoch&&entry.isConnected&&!controller.signal.aborted&&current();
        try{const result=await load({signal:controller.signal});if(valid())display(result);}
        catch{if(valid())entryStatus.textContent="Search unavailable. Try again.";}
        finally{if(lookupAbort===controller)lookupAbort=null;scheduleRevalidation();}
      }
      function showCards(cards){
        if(!cards.length){entryStatus.textContent="No matching paper cards.";return;}
        entryStatus.textContent="Choose the card, then its exact printing.";
        const candidates=add(results,"ul");candidates.className="collection-catalog-results";
        for(const card of cards){
          const item=add(candidates,"li");
          const pick=button(item,card.name,()=>{
            const token=invalidateEntry();
            void runLookup(token,"Finding printings…",async options=>exactRows(await api.printingsForCard(card.oracle,options)).filter(row=>row.oracle_id===card.oracle),showPrintings);
          });
          if(card.image){const photo=make("img");photo.src=card.image;photo.alt="";photo.width=44;photo.height=62;photo.loading="lazy";pick.prepend(photo);}
          if(card.manaCost)add(pick,"span"," "+card.manaCost);
        }
      }
      if(typeof api.scanExactPrinting==="function"&&typeof api.resolveExactPrinting==="function"){
        const scan=button(entry,"Scan a card",async()=>{
          if(signal?.aborted)return;
          const token=invalidateEntry();
          const controller=new AbortController();scanAbort=controller;
          entryStatus.textContent="Waiting for a scan…";
          const cancel=button(results,"Cancel scan",()=>{invalidateEntry();scan.focus();});
          const current=()=>token===epoch&&entry.isConnected&&!controller.signal.aborted;
          try{
            // The existing scanner/picker supplies a deliberate identification step.
            // This consumes only that handoff, never the camera, photos or OCR text.
            const outcome=await api.scanExactPrinting({signal:controller.signal});
            if(!current())return;
            if(outcome?.status!=="confirmed-printing"){
              if(outcome?.status==="needs-selection"){
                term.focus();entryStatus.textContent="Couldn’t confirm the printing. Find the exact printing manually.";
              }else entryStatus.textContent="No card added.";
              return;
            }
            const id=outcome.printingId;
            if(typeof id!=="string"||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)){
              entryStatus.textContent="Couldn’t confirm the printing. Find the exact printing manually.";return;
            }
            const resolved=await api.resolveExactPrinting(id,{signal:controller.signal});
            if(!current())return;
            const rows=exactRows([resolved]).filter(row=>row.id===id);
            if(!rows.length){entryStatus.textContent="This scan couldn’t be matched to a verified paper printing.";return;}
            results.replaceChildren();
            showPrintings(rows,true);
          }catch{
            if(current())entryStatus.textContent="Scanner unavailable. You can still search for the exact printing.";
          }finally{
            cancel.remove();if(scanAbort===controller)scanAbort=null;scheduleRevalidation();
          }
        });
      }
      function showPrintings(matches,fromScan=false){
        entryStatus.textContent=matches.length?"Select a printing and finish.":"No matching paper printings.";
        if(!matches.length)return;
        let filter,matchStatus;
        if(matches.length>12){
          filter=entryField(results,"Filter printings by set, number or language","input");
          filter.type="search";filter.autocomplete="off";filter.maxLength=100;wrapEntrySearch(filter);
          matchStatus=add(results,"p");matchStatus.setAttribute("role","status");
        }
        const printing=entryField(results,"Exact printing","select");
        const config=add(results,"form");
        const indices=new Map(matches.map((row,i)=>[row.id,i]));
        function showOptions(){
          const visible=filterCollectionPrintings(matches,filter?.value??"");
          printing.replaceChildren();printing.disabled=!visible.length;
          if(matches.length>1){
            const placeholder=add(printing,"option",visible.length?"Choose exact printing":"No matching printings");placeholder.value="";
          }
          for(const row of visible){
            const option=add(printing,"option",row.name+" · "+row.set.toUpperCase()+" #"+row.collector_number+(row.lang?" · "+row.lang:""));
            option.value=String(indices.get(row.id));
          }
          if(matchStatus)matchStatus.textContent=countText(visible.length)+" of "+countText(matches.length)+" printings";
          configure();
        }
        function configure(){
          config.replaceChildren();selection=printing.value===""?null:matches[Number(printing.value)];
          if(!selection)return;
          if(selection.image){const photo=add(config,"img");photo.src=selection.image;photo.alt=selection.name;photo.width=112;photo.height=156;photo.decoding="async";photo.className="collection-printing-review-image";}
          const choice=entryField(config,"Finish","select");
          const finishes=selection.finishes.filter(f=>["nonfoil","foil","etched"].includes(f));
          if(fromScan||finishes.length>1){const opt=add(choice,"option","Choose finish");opt.value="";}
          for(const finish of finishes){
            const opt=add(choice,"option",finish);opt.value=finish;
          }
          choice.required=true;
          wishes?.card(config,selection,()=>choice.value);
          const count=entryField(config,"Quantity","input");
          count.type="number";count.min="1";count.max="9999";count.step="1";count.value="1";count.required=true;
          const annotations=add(config,"details");annotations.className="binder-copy-annotations";
          add(annotations,"summary","Condition and private note");
          const condition=entryField(annotations,"Condition","select");
          const unspecified=add(condition,"option","Not specified");unspecified.value="";
          for(const [value,label] of Object.entries(conditionNames)){const opt=add(condition,"option",label);opt.value=value;}
          const note=entryField(annotations,"Private note","textarea");note.maxLength=1000;note.rows=2; // 500 Unicode code points may occupy 1000 UTF-16 units.
          const save=add(config,"button","Add to this binder");save.type="submit";
          config.onsubmit=event=>{
            event.preventDefault();if(pending||!selection||!config.isConnected)return;
            const amount=Number(count.value), finish=choice.value;
            if(!Number.isInteger(amount)||amount<1||!["nonfoil","foil","etched"].includes(finish)||!selection.finishes.includes(finish))return;
            const next=copyGroupAddRequest(state.cards,binder,selection.id,finish,amount,{condition:condition.value,note:note.value});
            if(next.error==="invalid-collection-group"){annotations.open=true;entryStatus.textContent="Check the condition and private note (up to 500 characters).";return;}
            if(next.error==="card-row-capacity"){entryStatus.textContent=rowLimitCopy;return;}
            if(next.error==="quantity-out-of-range"){entryStatus.textContent=condition.value||note.value.trim()?"This copy group would exceed the binder quantity limit.":"This printing and finish already reach the binder quantity limit.";return;}
            void mutate(next.request,false,typeof api.prepare==="function"&&requiresSelectedPrintingPreparation(state.cards,next.request),{
              control:save,label:selection.name+" · "+selection.set.toUpperCase()+" #"+selection.collector_number+" · "+finish
            });
          };
        }
        printing.addEventListener("change",configure);filter?.addEventListener("input",showOptions);showOptions();
      }
    }
    // Optional manual portability is not the automatic #185 recovery path.
    // The existing scoped service owns export and atomic empty-target restore;
    // browser file review never writes storage or authorizes an account.
    if((typeof api.exportSnapshot==="function"&&typeof api.assertCurrent==="function")||
       typeof api.restoreSnapshot==="function")mountPortability();
    function mountPortability(){
      const tools=add(workspaceActions,"details");tools.className="collection-portability";
      draftChecks.push(()=>tools.open);
      add(tools,"summary","Import or export");
      const content=add(tools,"section");content.setAttribute("aria-label","Collection portability");
      const status=add(content,"p");status.setAttribute("role","status");
      const actions=add(content,"div");actions.className="binder-move-actions";
      const review=add(content,"section");review.hidden=true;review.setAttribute("aria-label","Collection file review");
      let epoch=0,fileInput=null,backTo=null;
      const valid=token=>current()&&tools.isConnected&&tools.open&&token===epoch;
      function clear(keepFile=false){
        epoch++;review.hidden=true;review.replaceChildren();status.textContent="";
        if(fileInput&&!keepFile)fileInput.value="";
      }
      tools.addEventListener("toggle",()=>{if(!tools.open)clear();});
      function show(plan,mode,token,version){
        if(!valid(token))return;
        review.hidden=false;review.replaceChildren();
        const importing=mode==="import";
        add(review,"h3",importing?"Review collection import":"Review private export");
        const totals=add(review,"dl");totals.className="collection-stats";
        for(const [label,value] of [["Copies",plan.totalCopies],["Entries",plan.cardRows],["Binders",plan.binderCount]]){
          const stat=add(totals,"div");add(stat,"dt",label);add(stat,"dd",countText(value));
        }
        if(importing){
          add(review,"p","Restore into this empty collection only. Every exact printing and finish must pass verification. Nothing is added until you confirm.");
          const rows=add(review,"ul"),names=new Map(plan.snapshot.binders.map(b=>[b.id,b.name]));
          // Show a bounded sample of the exact input, not inferred catalog matches.
          for(const row of plan.snapshot.cards.slice(0,9)){
            const item=add(rows,"li");
            const meta=api.describe(row.printing);
            // A known local title is useful, but never guess from a card name,
            // alternate print or unsupported finish. The service still verifies
            // the entire restore independently.
            const known=meta?.id===row.printing&&typeof meta.name==="string"&&meta.name&&
              typeof meta.set==="string"&&meta.set&&typeof meta.collector_number==="string"&&meta.collector_number&&
              Array.isArray(meta.games)&&meta.games.includes("paper")&&Array.isArray(meta.finishes)&&meta.finishes.includes(row.finish);
            add(item,"strong",known?meta.name:"Printing not in local catalog");
            add(item,"p","×"+row.quantity+" · "+row.finish+(known?" · "+meta.set.toUpperCase()+" #"+meta.collector_number+(meta.lang?" · "+meta.lang:""):""));
            if(!known)add(item,"p","Printing ID: "+row.printing);
            add(item,"p",row.binder===null?"Unfiled":names.get(row.binder));
            if(row.condition)add(item,"p",conditionNames[row.condition]);
            if(row.note)add(item,"p",row.note);
          }
          if(plan.cardRows>9)add(review,"p","Showing 9 of "+countText(plan.cardRows)+" file entries; the full file will be verified before restore.");
        }else{
          add(review,"p","This downloads a private Collections JSON file, not a deck export or automatic account backup. Store it securely.");
        }
        if(plan.hasPrivateNotes)add(review,"p","This file includes private notes.");
        const buttons=add(review,"div");buttons.className="binder-move-actions";
        button(buttons,"Cancel",()=>{clear();backTo?.focus();});
        const confirm=button(buttons,importing?"Restore collection":"Download JSON",()=>{
          if(!valid(token)||pending||!retryButton.hidden||state.version!==version)return;
          if(importing){
            if(state.cards.length||state.binders.length)return;
            void mutate({type:"restore-snapshot",snapshot:plan.snapshot});return;
          }
          // Download a reviewed immutable snapshot, only with a still-current
          // grant at the precise local side effect, preserving user activation.
          try{
            api.assertCurrent();
            if(!valid(token))return;
            const blob=new Blob([JSON.stringify(plan.snapshot)],{type:"application/json"});
            const url=URL.createObjectURL(blob),link=make("a");
            try{
              link.href=url;link.download="evercraft-collection.json";link.hidden=true;
              host.appendChild(link);link.click();
            }finally{
              link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
            }
            // The platform owns final save/open outcome; avoid claiming saved.
            clear();status.textContent="Export requested. Keep the file private.";backTo?.focus();
          }catch{if(valid(token))status.textContent="Export unavailable. Try again.";}
        });
        confirm.focus();
      }
      if(typeof api.exportSnapshot==="function"&&typeof api.assertCurrent==="function"){
        const openExport=button(actions,"Review export",async()=>{
          if(pending||!retryButton.hidden)return;clear();backTo=openExport;const token=epoch,version=state.version;
          status.textContent="Preparing private export…";
          try{
            const plan=collectionSnapshotReview(await api.exportSnapshot({signal,expectedVersion:version}));
            if(!valid(token))return;
            status.textContent="";show(plan,"export",token,version);
          }catch{if(valid(token))status.textContent="Export unavailable. Nothing was downloaded.";}
        });
      }
      if(typeof api.restoreSnapshot==="function"){
        if(state.cards.length||state.binders.length){
          add(content,"p","Import is available only into an empty collection. Existing cards and binders are never overwritten.");
        }else{
          fileInput=entryField(content,"Choose collection JSON file","input");fileInput.type="file";fileInput.accept=".json,application/json";
          fileInput.addEventListener("change",async()=>{
            // Retain the selected filename while its review is visible. It is
            // cleared on cancel, replacement export, scope change or collapse.
            const file=fileInput.files?.[0];clear(true);backTo=fileInput;
            if(!file)return;
            if(pending||!retryButton.hidden){fileInput.value="";status.textContent="Finish the current change before reviewing a file.";return;}
            const token=epoch,version=state.version;status.textContent="Checking collection file…";
            try{
              const plan=await reviewCollectionFile(file);
              if(!valid(token))return;
              api.assertCurrent?.();
              if(!valid(token))return;
              status.textContent="";show(plan,"import",token,version);
            }catch{if(valid(token)){fileInput.value="";status.textContent="Invalid or unsupported collection JSON file. Nothing was restored.";}}
          });
        }
      }
      content.appendChild(review); // selection precedes its review, including on narrow screens
    }
    const toolbar=add(body,"section");toolbar.setAttribute("aria-label","Browse collection");
    const list=add(body,"section");list.setAttribute("aria-label",allCards?"All owned cards":"Cards in this binder");
    searchField(toolbar,"Search cards",q,value=>{q=value;page=0;draw()});
    const sort=entryField(toolbar,"Sort","select"),sortField=sort.closest(".collection-entry-field");
    sortField.classList.add("collection-sort-field");sortField.querySelector("label").classList.add("collection-visually-hidden");
    for(const [value,label] of [["name","Sort: name"],["quantity","Sort: quantity"]]){const opt=add(sort,"option",label);opt.value=value;}
    sort.value=order;sort.addEventListener("change",()=>{order=sort.value;page=0;draw()});
    const filters=add(toolbar,"details");filters.className="collection-filters";
    const filterSummary=add(filters,"summary");
    const filterFields=add(filters,"div");filterFields.className="collection-filter-fields";
    function updateFilterSummary(){
      const active=Number(!!finishFilter)+Number(!!conditionFilter);
      filterSummary.textContent=active?"Filters ("+active+")":"Filters";
    }
    filters.open=!!(finishFilter||conditionFilter);updateFilterSummary();
    const finish=entryField(filterFields,"Filter by finish","select");
    for(const [value,label] of [["","All finishes"],["nonfoil","Nonfoil"],["foil","Foil"],["etched","Etched"]]){const opt=add(finish,"option",label);opt.value=value;}
    finish.value=finishFilter;finish.addEventListener("change",()=>{finishFilter=finish.value;page=0;updateFilterSummary();draw()});
    const condition=entryField(filterFields,"Filter by condition","select");
    for(const [value,label] of [["","All conditions"],["unspecified","Not specified"],...Object.entries(conditionNames)]){const opt=add(condition,"option",label);opt.value=value;}
    condition.value=conditionFilter;condition.addEventListener("change",()=>{conditionFilter=condition.value;page=0;updateFilterSummary();draw()});
    button(filterFields,"Clear filters",()=>{finishFilter=conditionFilter="";finish.value=condition.value="";page=0;updateFilterSummary();draw();});
    const viewModes=add(toolbar,"div");viewModes.className="ec-segmented-control collection-view-modes";
    viewModes.setAttribute("role","group");viewModes.setAttribute("aria-label","Collection view");
    for(const mode of ["grid","list"]){const b=button(viewModes,mode==="grid"?"Grid":"List",()=>{view=mode;for(const t of toolbar.querySelectorAll("[data-view]"))t.setAttribute("aria-pressed",String(t.dataset.view===view));draw()});b.dataset.view=mode;b.setAttribute("aria-pressed",String(mode===view));}
    // The active browse projection fixes the slot order until the user
    // changes search/filter/sort (or the verified inventory is replaced).
    // A late cold name must not reorder an existing page or cause a card to
    // appear on two pages. This is transient view state, not catalog storage.
    let browseProjection=null;
    // Lazy, per verified render: only known public Oracle IDs are projected
    // from the existing bundled catalog, never private notes or quantities.
    let knownNames=null;
    function oracleSearchNames(){
      if(!q.trim()||typeof api.knownOracleNames!=="function")return new Map();
      if(knownNames)return knownNames;
      const ids=[...new Set(state.cards.map(card=>card.oracle).filter(id=>id!=null))];
      try{knownNames=collectionKnownOracleNames(ids,api.knownOracleNames(ids));}
      catch{knownNames=new Map();}
      return knownNames;
    }
    function draw(){
      inspectionAbort?.abort();inspectionAbort=null;stopPageDetails();
      list.replaceChildren();
      const projectionKey=JSON.stringify([q,finishFilter,conditionFilter,order]),oracleNames=oracleSearchNames();
      if(browseProjection?.key!==projectionKey){
        let count=0;
        const rows=collectionBrowseRows(state.cards,(id,options)=>pageDetails.get(id)??api.describe(id,options),
          {all:allCards,binder,query:q,finish:finishFilter,condition:conditionFilter,order,oracleNames,onUnresolved:()=>count++});
        browseProjection={key:projectionKey,rows,unresolved:count};
      }
      if(!current())return;
      const {rows}=browseProjection;let unresolved=browseProjection.unresolved;
      const last=Math.max(0,Math.ceil(rows.length/9)-1);page=Math.min(page,last);
      if(!rows.length)add(list,"p",q.trim()&&unresolved?"No verified name or coordinate matches.":
        allCards?"No matching owned cards.":"No matching cards in this binder.");
      const detailNotice=add(list,"p");detailNotice.hidden=true;detailNotice.setAttribute("role","status");
      const retryDetails=button(list,"Retry card details",()=>{draw();toolbar.querySelector('input[type="search"]')?.focus({preventScroll:true});});retryDetails.hidden=true;
      let detailPending=0,detailFailed=0;
      function describeStatus(){
        detailNotice.textContent=detailPending?"Checking exact card details on this page…":detailFailed?"Some exact card details are unavailable. No alternate artwork is shown.":
          unresolved?q.trim()?"Some exact names are unavailable. Search also checks known Oracle names, set, collector number and printing ID.":"Names not yet verified use printing IDs for sorting.":"";
        detailNotice.hidden=!detailNotice.textContent;
        retryDetails.hidden=detailPending>0||detailFailed===0;
      }
      const moveReview=displayedCopyReview=add(list,"section");moveReview.setAttribute("aria-label","Copy group review");moveReview.hidden=true;
      const locations=[{id:null,name:"Unfiled"},...state.binders];
      const locationName=id=>locations.find(b=>b.id===id)?.name??"Unavailable binder";
      const pagination=add(list,"nav");pagination.setAttribute("aria-label","Binder pages");
      button(pagination,"Previous page",()=>{page--;draw();paginationFocus("Previous page")},page===0);
      const pageLabel=add(pagination,"span","Page "+(page+1)+" of "+(last+1));pageLabel.setAttribute("aria-live","polite");
      button(pagination,"Next page",()=>{page++;draw();paginationFocus("Next page")},page>=last);
      function paginationFocus(title){const buttons=[...list.querySelectorAll("nav button")];(buttons.find(b=>b.textContent===title&&!b.disabled)||buttons.find(b=>!b.disabled))?.focus();}
      const binderPage=!allCards&&view==="grid",swiping=binderPage&&last>0;
      const surface=binderPage?add(list,"div"):list;
      if(binderPage)surface.className="binder-page-window";
      const gallery=add(surface,"ul");gallery.className="binder-preview-"+view+(view==="grid"?" ec-card-grid":"");
      if(binderPage)gallery.classList.add("digital-binder-page");
      if(swiping){
        gallery.classList.add("binder-page-swipe");
        attachBinderPageSwipe(gallery,{canPrevious:page>0,canNext:page<last,
          allow:()=>current()&&gallery.isConnected&&!pending&&!inspectionAbort&&retryButton.hidden&&moveReview.hidden,
          onTurn:turn=>{page+=turn;draw();}});
      }
      const visibleRows=rows.slice(page*9,page*9+9).map(([card,base])=>{
        const retained=collectionOwnedPrintingMetadata(card,pageDetails.get(card.printing));
        if(!base&&retained)unresolved--;
        return [card,retained??base];
      });
      // Keep only currently visible admitted descriptions, including on a
      // view/search change. Unknown results are never retained across draws.
      pageDetails=new Map(visibleRows.filter(([,meta])=>meta).map(([card,meta])=>[card.printing,meta]));
      const unresolvedRows=new Map();
      for(const [card,meta] of visibleRows){
        let displayMeta=meta;
        const item=add(gallery,"li");
        const identity=typeof api.openExactCard==="function"?collectionCardInspectionRequest(card):null;
        const frame=identity?add(item,"button"):view==="grid"?add(item,"div"):item;
        if(view==="grid")frame.className="ec-card-grid-frame";
        if(identity){
          frame.type="button";frame.dataset.binderCardOpen="";
          if(view==="list")frame.className="binder-list-card-open";
          frame.setAttribute("aria-label","View "+(meta?.name??"card")+" · "+card.set.toUpperCase()+" #"+card.collector+(card.language?" · "+card.language:"")+" · "+card.finish);
          frame.addEventListener("click",async()=>{
            if(!current()||!frame.isConnected||inspectionAbort||pending||!retryButton.hidden)return;
            const controller=inspectionAbort=new AbortController();
            frame.setAttribute("aria-busy","true");announce.textContent="";
            try{
              const outcome=await api.openExactCard(identity,{signal:controller.signal});
              if(current()&&!controller.signal.aborted&&frame.isConnected&&outcome?.status==="unavailable")
                announce.textContent="Couldn’t verify this exact printing and finish. Try again.";
            }catch{
              if(current()&&!controller.signal.aborted&&frame.isConnected)
                announce.textContent="Card details couldn’t load. Try again.";
            }finally{
              if(inspectionAbort===controller)inspectionAbort=null;
              if(frame.isConnected)frame.removeAttribute("aria-busy");
              scheduleRevalidation();
            }
          });
        }
        // Keep quantity and finish metadata below the unoccluded full card.
        // Update existing nodes in place when the exact visible details arrive:
        // no reorder, scroll jump, controls replacement or substitute artwork.
        const oracleLabel=oracleNames.get(card.oracle),unavailableName=oracleLabel?"Oracle name: "+oracleLabel:"Card name unavailable";
        const name=make("strong",displayMeta?.name??unavailableName);
        let artwork=null;
        function paintDetails(next){
          displayMeta=next;
          name.textContent=next?.name??unavailableName;
          if(identity)frame.setAttribute("aria-label","View "+(next?.name??"card")+" · "+card.set.toUpperCase()+" #"+card.collector+(card.language?" · "+card.language:"")+" · "+card.finish);
          artwork?.remove();artwork=null;
          if(next?.image){
            artwork=make("img");artwork.src=next.image;artwork.alt="";artwork.width=146;artwork.height=204;
            artwork.decoding="async";artwork.loading="lazy";artwork.draggable=false;
          }else if(view==="grid"||identity){
            artwork=make("span","Art unavailable");artwork.setAttribute("aria-hidden","true");
          }
          if(artwork){if(frame===item&&name.parentNode===item)item.insertBefore(artwork,name);else frame.appendChild(artwork);}
        }
        paintDetails(displayMeta);item.appendChild(name);
        if(typeof api.resolveExactPrinting==="function"&&(!displayMeta||!displayMeta.image&&typeof api.openExactCard==="function")){
          const bindings=unresolvedRows.get(card.printing)??[];
          bindings.push({card,item,paintDetails,wasMissing:!displayMeta});unresolvedRows.set(card.printing,bindings);
        }
        add(item,"p",card.set.toUpperCase()+" "+card.collector+(card.language?" · "+card.language:"")+" · "+card.finish+" · ×"+card.quantity);
        if(allCards)add(item,"p",locationName(card.binder));
        if(Object.hasOwn(card,"group")){
          if(card.condition)add(item,"p",conditionNames[card.condition]??"Condition unavailable");
          if(card.note)add(item,"p",card.note).className="binder-private-note";
        }
        const targets=locations.filter(b=>b.id!==card.binder);
        const manage=button(item,binderPage?"Manage":"Manage copies",()=>{
          if(pending||!retryButton.hidden)return;
          const version=state.version;
          const available=()=>current()&&!pending&&retryButton.hidden&&moveReview.isConnected&&!moveReview.hidden&&state.version===version;
          moveReview.replaceChildren();moveReview.hidden=false;
          add(moveReview,"h3","Manage copies");
          add(moveReview,"p",(displayMeta?.name??"Card name unavailable")+" · "+card.set.toUpperCase()+" #"+card.collector+(card.language?" · "+card.language:"")+" · "+card.finish);
          if(card.condition)add(moveReview,"p",conditionNames[card.condition]??"Condition unavailable");
          if(card.note)add(moveReview,"p",card.note);
          add(moveReview,"p","From: "+locationName(card.binder));
          add(moveReview,"p","Current quantity: "+countText(card.quantity));

          // Reviewed absolute quantity affects only this exact row. Never
          // infer ownership from another location or a deck, and never edit
          // condition/note by silently merging differently annotated groups.
          const edit=add(moveReview,"section");edit.setAttribute("aria-label","Edit group quantity");
          const quantity=entryField(edit,"New quantity","input");
          quantity.type="number";quantity.min="0";quantity.max="9999";quantity.step="1";quantity.value=String(card.quantity);quantity.required=true;
          const warning=add(edit,"p");warning.hidden=true;
          const save=button(edit,"Save quantity",()=>{
            if(!available()||!quantity.validity.valid||quantity.value==="")return;
            const request=copyGroupQuantityRequest(card,Number(quantity.value));if(request)void mutate(request);
          },true);
          quantity.addEventListener("input",()=>{
            const value=Number(quantity.value),valid=quantity.value!==""&&quantity.validity.valid&&Number.isSafeInteger(value);
            save.disabled=!valid||value===card.quantity;
            save.textContent=valid&&value===0?"Remove group":"Save quantity";
            warning.hidden=!(valid&&value===0);
            warning.textContent=(card.quantity===1?"Remove 1 copy":"Remove all "+countText(card.quantity)+" copies")+" in this location and group. Other groups and binders stay unchanged.";
          });
          let transferSection;
          const annotationAction=button(moveReview,"Edit condition or note",()=>{
            if(!available())return;
            annotationAction.hidden=true;edit.hidden=true;actions.hidden=true;
            if(transferSection)transferSection.hidden=true;
            const annotation=make("section");annotation.setAttribute("aria-label","Edit condition and note");
            annotationAction.after(annotation);
            const selected=entryField(annotation,"Copies to edit","input");
            selected.type="number";selected.min="1";selected.max=String(card.quantity);selected.step="1";selected.value=String(card.quantity);selected.required=true;
            const condition=entryField(annotation,"New condition","select");
            for(const [value,label] of [["","Not specified"],...Object.entries(conditionNames)]){
              const option=add(condition,"option",label);option.value=value;
            }
            condition.value=card.condition??"";
            const note=entryField(annotation,"New private note","textarea");note.value=card.note??"";note.rows=3;note.maxLength=1000;
            const info=add(annotation,"p");info.setAttribute("role","status");
            const confirm=button(annotation,"Save condition and note",()=>{
              if(!available()||!selected.validity.valid||selected.value==="")return;
              const next=copyGroupAnnotationRequest(card,Number(selected.value),condition.value,note.value);
              if(next.request)void mutate(next.request);
            },true);
            function update(){
              const count=Number(selected.value),valid=selected.value!==""&&selected.validity.valid&&Number.isSafeInteger(count);
              const fields=normalizedAnnotations(condition.value,note.value);
              const changed=fields&&(fields.condition!==(card.condition??null)||fields.note!==(card.note??null));
              confirm.disabled=!valid||!changed;
              info.textContent=!fields?"Check the private note (up to 500 characters).":!valid?"Choose a quantity from 1 to "+countText(card.quantity)+".":
                "Edit "+countText(count)+" of "+countText(card.quantity)+" copies in "+locationName(card.binder)+". Other copies stay unchanged.";
            }
            selected.addEventListener("input",update);condition.addEventListener("change",update);note.addEventListener("input",update);
            button(annotation,"Cancel note edit",()=>{
              annotation.remove();edit.hidden=false;actions.hidden=false;
              if(transferSection)transferSection.hidden=false;
              annotationAction.hidden=false;annotationAction.focus();
            });
            update();condition.focus();
          });
          if(targets.length){
            const transfer=transferSection=add(moveReview,"section");transfer.setAttribute("aria-label","Move copies to binder");
            const target=entryField(transfer,"Destination binder","select");
            const blank=add(target,"option","Choose a binder");blank.value="";
            for(const [index,b] of targets.entries()){
              const opt=add(target,"option",b.name);opt.value=String(index);
            }
            const amount=entryField(transfer,"Move quantity","input");
            amount.type="number";amount.min="1";amount.max=String(card.quantity);amount.step="1";amount.value="1";amount.required=true;
            const confirm=button(transfer,"Move copy",()=>{
              if(!available()||target.value===""||!amount.validity.valid||amount.value==="")return;
              const destination=targets[Number(target.value)],request=destination&&moveCopiesRequest(card,destination.id,Number(amount.value));
              if(request)void mutate(request);
            },true);
            const update=()=>{
              const count=Number(amount.value),valid=amount.value!==""&&amount.validity.valid&&Number.isSafeInteger(count);
              confirm.disabled=target.value===""||!valid;
              confirm.textContent=valid&&count>1?"Move copies":"Move copy";
            };
            target.addEventListener("change",update);amount.addEventListener("input",update);
          }
          const actions=add(moveReview,"div");actions.className="binder-move-actions";
          button(actions,"Cancel",()=>{moveReview.hidden=true;moveReview.replaceChildren();manage.focus();});
          quantity.focus();
        });
        manage.setAttribute("aria-label","Manage copies");manage.className="binder-copy-action";
      }
      // Empty sleeves are purely the geometry of the physical page: they
      // have no printing, image, interactive action, accessible row or count.
      // All Cards and list view never manufacture additional owned entries.
      if(binderPage)for(let i=visibleRows.length;i<9;i++){
        const sleeve=add(gallery,"li");sleeve.className="binder-empty-pocket";
        sleeve.setAttribute("aria-hidden","true");sleeve.setAttribute("role","presentation");
        add(sleeve,"div").className="binder-empty-frame";
      }
      if(!allCards&&view==="grid")warmAdjacentImages(rows);else releaseWarmImages();
      // Keep async status below the physical sleeves; completion cannot
      // change the position of the page, pagination or card actions.
      list.append(detailNotice,retryDetails);
      // Only the rendered nine entries (deduplicated by exact public UUID).
      // Never send the private inventory, note, owner, quantity, or query to
      // a provider; never warm other pages' missing metadata. A changed view
      // or grant cancels unfinished consumers, with an independent guard on
      // each result before touching its original still-connected DOM.
      if(unresolvedRows.size){
        const controller=detailAbort=new AbortController();
        const valid=()=>current()&&!controller.signal.aborted&&detailAbort===controller&&gallery.isConnected;
        detailPending=unresolvedRows.size;describeStatus();
        detailTimer=setTimeout(()=>{
          detailTimer=null;
          if(!valid())return;
          for(const [printing,bindings] of unresolvedRows){
            void (async()=>{
              let good=true;
              try{
                const raw=await api.resolveExactPrinting(printing,{signal:controller.signal});
                if(!valid())return;
                for(const {card,item,paintDetails,wasMissing} of bindings){
                  if(!item.isConnected)continue;
                  const admitted=collectionOwnedPrintingMetadata(card,raw);
                  if(admitted){if(wasMissing)unresolved--;pageDetails.set(printing,admitted);paintDetails(admitted);}
                  if(!admitted||!admitted.image)good=false;
                }
              }catch{good=false;}
              finally{if(valid()){detailPending--;if(!good)detailFailed++;describeStatus();}}
            })();
          }
        },150);
      }else describeStatus();
    }
    draw();
    body.appendChild(workspaceActions);
    reviewClear=()=>!draftChecks.some(hasDraft=>hasDraft())&&(!displayedCopyReview||displayedCopyReview.hidden);
  }
  if(typeof registerRefresh==="function"){
    for(const event of revalidationEvents)host.addEventListener(event,scheduleRevalidation,event==="toggle");
    registerRefresh(requestRevalidation);
  }
  return refresh().catch(()=>{if(current())announce.textContent="Collection is unavailable.";}).finally(()=>{initializing=false;scheduleRevalidation();});
}


// The existing account adapter supplies a new, owner-scoped API on each verified
// session transition. These UI lifetimes are not an authorization check. Never
// rebind a client to a different user while its original request is in flight.
export function mountSessionBinderPreview(host,wishlist){
  let lifetime,revalidate,registry,closed=false;
  const stop=()=>{registry?.close();registry=null;lifetime?.abort();lifetime=null;revalidate=null;host.replaceChildren();};
  return Object.freeze({
    replaceSession(api,{state="signed-out"}={}){
      if(closed)return Promise.resolve();
      stop();
      if(!api){
        const status=host.ownerDocument.createElement("p");
        status.setAttribute("role","status");
        status.textContent=state==="checking"?"Opening your collection…":state==="unavailable"?"Collection is unavailable.":"Sign in to see your collection.";
        host.appendChild(status);
        return Promise.resolve();
      }
      const entry=lifetime=new AbortController(),controls=registry=createCollectionNativeControls(host);
      return mountBinderPreview(host,api,{wishlist,signal:entry.signal,registerControl:controls.register,registerRefresh:fn=>{
        if(lifetime===entry&&!closed)revalidate=fn;
      }});
    },
    refreshInventory(){return revalidate?revalidate():Promise.resolve(false);},
    allowsEvent(event){return !closed&&registry?.allows(event)===true;},
    close(){closed=true;stop();}
  });
}


