// Private integration seam for #119. Uses the verified installed-account
// syncScope() contract from #185; it is not an authentication system, storage
// provider, server authorization check or public route. The future connect
// implementation MUST bind a server-verified owner and session to this exact
// scope. A subject UUID supplied by the client is never a credential.
import {mountSessionBinderPreview,isCollectionCommitReceipt} from "./binder-preview.mjs";
import {collectionDeckCoverage} from "./collection-deck-coverage.mjs";
import {collectionSnapshotReview,COLLECTION_LIMITS} from "./collection-store.mjs";

const validSubject=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const same=(left,right)=>!!left&&!!right&&left.subject===right.subject&&left.generation===right.generation;
const changed=()=>Object.assign(Error("Collection account changed"),{code:"collection-account-changed"});

// Verify the *existing* collection-store read envelope before any UI or
// ownership consumer accepts an account response. The transport must still
// prove the verified subject/session; shape validation is not authorization.
// Reuse the portable parser for limits, group consistency, row uniqueness,
// binder references and quantities. Catalog identity is retained separately.
const readFailure=()=>Object.assign(Error("Invalid collection read"),{code:"invalid-collection-read"});
const staleRead=()=>Object.assign(Error("Collection read predates observed version"),{code:"stale-collection-read"});
const exact=(v,fields)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&
 Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
const nullableText=v=>v===null||typeof v==="string";
function portableCollectionRead({binders,cards}){
 const schema=cards.some(row=>Object.hasOwn(row,"group"))?2:1;
 const portable=cards.map(({printing,finish,binder,quantity,group,condition,note})=>({
  printing,finish,binder,quantity,...(schema===2?{group:group??null,condition:condition??null,note:note??null}:{})
 }));
 return collectionSnapshotReview({format:"evercraft-collection",schema,binders,cards:portable});
}
export function validateCollectionRead(value){
 if(!exact(value,["version","binders","cards"])||!Number.isSafeInteger(value.version)||value.version<0||
    !Array.isArray(value.binders)||!Array.isArray(value.cards)||
    value.binders.length>COLLECTION_LIMITS.binders||value.cards.length>COLLECTION_LIMITS.cardRows||
    (value.version===0&&(value.binders.length||value.cards.length)))throw readFailure();
 const cards=[];
 for(const row of value.cards){
  const grouped=!!row&&Object.hasOwn(row,"group");
  const fields=["printing","finish","binder","quantity","oracle","set","collector","language",...(grouped?["group","condition","note"]:[])];
  if(!exact(row,fields)||!nullableText(row.oracle)||!nullableText(row.language)||
     typeof row.set!=="string"||!row.set.trim()||typeof row.collector!=="string"||!row.collector.trim()||
     (grouped&&(!validSubject.test(typeof row.group==="string"?row.group:"")||row.condition===undefined||row.note===undefined)))throw readFailure();
  const {printing,finish,binder,quantity,oracle,set,collector,language}=row;
  const ownRow={printing,finish,binder,quantity};
  const annotations=grouped?{group:row.group,condition:row.condition,note:row.note}:{};
  cards.push(Object.freeze({...ownRow,oracle,set,collector,language,...annotations}));
 }
 let reviewed;
 try{reviewed=portableCollectionRead({binders:value.binders,cards});}
 catch{throw readFailure();}
 // Server reads must already be canonical, not silently normalized as import
 // files can be. Returned data has no owner, receipt or transport fields.
 const normalized=new Map(reviewed.snapshot.binders.map(b=>[b.id,b.name]));
 if(value.binders.some(b=>normalized.get(b.id)!==b.name))throw readFailure();
 const binders=Object.freeze(value.binders.map(({id,name})=>Object.freeze({id,name})));
 return Object.freeze({version:value.version,binders,cards:Object.freeze(cards)});
}

// Read-only adapter for the verified #185 createVerifiedInventoryReader port.
// The upstream reader authenticates the real actor, pins every page and
// binds the verified grant; this adapter checks that its outer envelope still
// matches the exact bridge scope, then extracts only canonical inventory.
// Deliberately returns a read function, not a connect/apply implementation.
// Do not mount this alone: the real account command/recovery port is required.
export function createVerifiedCollectionReadPort({account,scope,readInventory,signal:lifetimeSignal}={}){
 if(typeof account?.syncScope!=="function"||typeof readInventory!=="function"||
    typeof scope?.subject!=="string"||!validSubject.test(scope.subject)||
    !Number.isSafeInteger(scope.generation)||scope.generation<0)throw TypeError("Verified inventory read port required");
 const expectedScope=Object.freeze({subject:scope.subject,generation:scope.generation});
 function check(signal){
  if(lifetimeSignal?.aborted||signal?.aborted)throw changed();
  let current;
  try{current=account.syncScope();}catch{throw changed();}
  if(!same(expectedScope,current))throw changed();
 }
 return async function read({signal}={}){
  check(signal);
  // Both the connection lifetime and the individual UI request may end
  // independently. Keep one abort controller only for this pending read.
  const sources=[...new Set([lifetimeSignal,signal].filter(Boolean))];
  const controller=new AbortController(),abort=()=>controller.abort();
  for(const source of sources)source.addEventListener("abort",abort,{once:true});
  try{
   check(signal);
   const envelope=await readInventory({expectedScope,signal:controller.signal});
   check(signal);
   if(!exact(envelope,["subject","generation","version","binders","cards"])||
      !same(expectedScope,envelope))throw readFailure();
   const {version,binders,cards}=envelope;
   return validateCollectionRead({version,binders,cards});
  }catch(error){check(signal);throw error;}
  finally{for(const source of sources)source.removeEventListener("abort",abort);}
 };
}

// Dark, narrow adapter for the independently verified #185
// accountDeckSender(...).inventory port. No storage, authentication, retry
// system, provider proof ingestion, full connection or production mount.
// The caller owns the reviewed operation/version and the real sender owns
// renewable session/actor verification. Never pass owner metadata from UI.
export function createVerifiedCollectionCommandPort({account,scope,sendInventory,prepareInventory,signal:lifetimeSignal}={}){
 if(typeof account?.syncScope!=="function"||typeof sendInventory!=="function"||
    typeof scope?.subject!=="string"||!validSubject.test(scope.subject)||
    !Number.isSafeInteger(scope.generation)||scope.generation<0)throw TypeError("Verified inventory command port required");
 const expectedScope=Object.freeze({subject:scope.subject,generation:scope.generation});
 const invalid=()=>Object.assign(Error("Invalid collection command"),{code:"invalid-request"});
 const unavailable=()=>Object.assign(Error("Collection change could not be confirmed"),{code:"collection-unavailable"});
 const verified422=new Set(["binder-not-found","binder-exists","collection-group-conflict","transfer-overdraw","annotation-overdraw",
  "annotation-no-change","quantity-out-of-range","collection-not-empty","invalid-collection-snapshot","unverified-printing","inventory-capacity"]);
 const current=signal=>{
  if(signal?.aborted||lifetimeSignal?.aborted)return false;
  try{return same(expectedScope,account.syncScope());}catch{return false;}
 };
 const check=signal=>{if(!current(signal))throw changed();};
 function commandFields(request){
  const base=["type","binder","printing","finish","quantity"],group=Object.hasOwn(request??{},"group");
  switch(request?.type){
   case "create-binder":case "rename-binder":return ["type","binder","name"];
   case "delete-binder":return ["type","binder"];
   case "put":return [...base,...group?["group","condition","note"]:[]];
   case "transfer":return ["type","printing","finish","quantity","from","to",...group?["group"]:[]];
   case "annotate":return [...base,"targetGroup","condition","note",...group?["group"]:[]];
   default:throw invalid();
  }
 }
 // The shared sender owns catalog proof preparation. This is deliberately
 // separate from a mutation receipt: no mutation, replay, inventory version
 // floor, queue or persistent client proof is implied by a ready response.
 async function prepare(request,{signal}={}){
  check(signal);
  if(typeof prepareInventory!=="function")throw unavailable();
  if(!exact(request,["printing","finish"])||typeof request.printing!=="string"||
     !validSubject.test(request.printing)||!["nonfoil","foil","etched"].includes(request.finish))throw invalid();
  const {printing,finish}=request;
  const sources=[...new Set([signal,lifetimeSignal].filter(Boolean))],controller=new AbortController();
  const abort=()=>controller.abort();
  for(const source of sources)source.addEventListener("abort",abort,{once:true});
  try{
   check(signal);
   const receipt=await prepareInventory({session:expectedScope,printing,finish,
    isCurrent:()=>current(signal)&&!controller.signal.aborted,signal:controller.signal});
   check(signal);
   if(!exact(receipt,["subject","printing","finish","status"])||receipt.subject!==expectedScope.subject||
      receipt.printing!==printing||receipt.finish!==finish||receipt.status!=="ready")throw unavailable();
   return true;
  }catch(error){
   check(signal);
   if(error?.status===422&&error.code==="unverified-printing"||
      error?.status===503&&error.code==="catalog-unavailable")
    throw Object.assign(Error("Printing preparation unavailable"),{code:error.code});
   throw unavailable();
  }finally{for(const source of sources)source.removeEventListener("abort",abort);}
 }
 async function dispatch(request,command,signal){
  check(signal);
  const {operation,version}=request;
  if(typeof operation!=="string"||!validSubject.test(operation)||!Number.isSafeInteger(version)||version<0||!Number.isSafeInteger(version+1))throw invalid();
  // Clone once before the asynchronous sender; caller mutation cannot alter
  // the command in flight. Both the lifetime and operation cancellation fence
  // are checked again before any response/error is allowed out.
  const immutable=structuredClone(command);
  const sources=[...new Set([signal,lifetimeSignal].filter(Boolean))],controller=new AbortController();
  const abort=()=>controller.abort();
  for(const source of sources)source.addEventListener("abort",abort,{once:true});
  let receipt;
  try{
   check(signal);
   receipt=await sendInventory({session:expectedScope,operation,version,command:immutable,
    isCurrent:()=>current(signal)&&!controller.signal.aborted,signal:controller.signal});
   check(signal);
  }catch(error){
   check(signal);
   // Only the existing sender's closed, status-bound authoritative rejection
   // codes may clear the UI attempt. Raw errors, cancellation and unknown
   // transport responses are ambiguous, never a locally guessed rejection.
   if(error?.status===422&&verified422.has(error.code)||error?.status===409&&error.code==="operation-conflict"||
      error?.status===503&&error.code==="catalog-unavailable")throw Object.assign(Error("Collection command rejected"),{code:error.code});
   throw unavailable();
  }finally{for(const source of sources)source.removeEventListener("abort",abort);}
  if(!exact(receipt,["subject","operation","status","version","replayed"])||receipt.subject!==expectedScope.subject||receipt.operation!==operation||
     !Number.isSafeInteger(receipt.version)||receipt.version<0||typeof receipt.replayed!=="boolean")throw unavailable();
  if(receipt.status==="conflict"&&receipt.version!==version&&receipt.replayed===false)
   throw Object.assign(Error("Collection version changed"),{code:"version-conflict"});
  if(receipt.status!=="applied"||receipt.version!==version+1)throw unavailable();
  return Object.freeze({version:receipt.version,replayed:receipt.replayed});
 }
 return Object.freeze({
  prepare,
  async apply(request,{signal}={}){
   check(signal);const fields=commandFields(request);
   if(!exact(request,["operation","version",...fields]))throw invalid();
   const command=Object.fromEntries(fields.map(field=>[field,request[field]]));
   return dispatch(request,command,signal);
  },
  async restoreSnapshot(request,{signal}={}){
   check(signal);
   if(!exact(request,["operation","version","snapshot"]))throw invalid();
   let snapshot;try{snapshot=collectionSnapshotReview(request.snapshot).snapshot;}
   catch{throw Object.assign(Error("Invalid reviewed collection snapshot"),{code:"invalid-collection-snapshot"});}
   return dispatch(request,{type:"restore-file",snapshot},signal);
  }
 });
}

// Dark composition of the exact existing #185 reader and sender. The
// caller supplies the independently verified account and public catalog;
// no storage, authentication, recovery or proof authority is created here.
// A complete connection is required; do not silently fall back to local data.
// Only the isolated acceptance fixture calls this until shared cutover.
const publicCatalogMethods=Object.freeze(["suggestCards","printingsForCard","openExactCard","scanExactPrinting","resolveExactPrinting","quoteExact"]);
export function createVerifiedCollectionConnection({account,scope,readInventory,sender,describe,catalog,signal}={}){
 if(typeof sender?.inventory!=="function"||typeof sender?.prepareInventory!=="function"||
    typeof describe!=="function"||signal?.aborted||!same(scope,account?.syncScope?.())||
    catalog!==undefined&&(!catalog||publicCatalogMethods.some(name=>typeof catalog[name]!=="function")))
  throw TypeError("Complete verified collection connection required");
 const read=createVerifiedCollectionReadPort({account,scope,readInventory,signal});
 const commands=createVerifiedCollectionCommandPort({account,scope,sendInventory:sender.inventory,
  prepareInventory:sender.prepareInventory,signal});
 // Public catalog methods are borrowed, never replaced with an inventory-
 // specific provider. Expose only exact shared ports; never spread a client,
 // its owner context, transport, caches or private mutation methods.
 const ports=catalog===undefined?{}:Object.fromEntries(publicCatalogMethods.map(name=>[name,catalog[name].bind(catalog)]));
 if(typeof catalog?.knownOracleNames==="function")ports.knownOracleNames=catalog.knownOracleNames.bind(catalog);
 // The portable file is a projection of one complete verified read, not
 // independent backup storage. Never export a different version from the
 // one shown in the workspace's explicit review.
 async function exportSnapshot({signal:requestSignal,expectedVersion}={}){
  if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw staleRead();
  const state=await read({signal:requestSignal});
  if(state.version!==expectedVersion)throw staleRead();
  return portableCollectionRead(state).snapshot;
 }
 return Object.freeze({read,apply:commands.apply,prepare:commands.prepare,restoreSnapshot:commands.restoreSnapshot,exportSnapshot,describe,...ports});
}

// Installed intake composition. Default-off, and only the actual sealed #185
// document can admit the current verified grant. The caller supplies the
// existing reader factory and Pages client (no replacement transport/cache).
// The existing bootstrap owns the activation and lifecycle wake/withdrawal.
export function createInstalledCollectionPorts(options={}){
 if(options?.enabled!==true)return null;
 const {account,mount,client,createInventoryReader,describe,catalog}=options;
 if(typeof account?.syncScope!=="function"||typeof mount?.ownsDocument!=="function"||
    typeof mount?.check!=="function"||typeof mount?.current!=="function"||
    typeof mount?.readCanonicalDeck!=="function"||typeof mount?.isCurrentDeckRevision!=="function"||
    typeof mount?.registerOwnershipControls!=="function"||typeof client?.accountDeckSender!=="function"||
    typeof createInventoryReader!=="function"||typeof describe!=="function"||
    !catalog||publicCatalogMethods.some(name=>typeof catalog[name]!=="function"))
  throw TypeError("Complete installed account and collection ports required");
 const currentScope=()=>{
  try{
   if(mount.check()!==true||mount.ownsDocument()!==true||mount.current()!==true)return null;
   return account.syncScope();
  }catch{return null;}
 };
 const scopedAccount=Object.freeze({syncScope:currentScope});
 const readInventory=createInventoryReader({enabled:true,client,currentScope});
 const sender=client.accountDeckSender({enabled:true,currentScope});
 return Object.freeze({
  account:scopedAccount,
  connect(scope,{signal}={}){
   const connection=createVerifiedCollectionConnection({account:scopedAccount,scope,readInventory,sender,describe,catalog,signal});
   return Object.freeze({...connection,readCanonicalDeck:mount.readCanonicalDeck.bind(mount),
    isCurrentDeckRevision:mount.isCurrentDeckRevision.bind(mount)});
  },
  // Only the shared shell registers the actual, currently visible ownership
  // controls. A replaced/retired document never inherits another permission.
  registerOwnershipControls(request){
   if(!currentScope())return null;
   return mount.registerOwnershipControls(request);
  }
 });
}

// The shell must call refresh on its existing account notification, route entry,
// sign-out, foreground and session-reverification paths. No polling or parallel
// identity cache. Every operation rechecks the opaque current-scope port before
// forwarding and after completion, independently of those shell notifications.
export function createCollectionsScopeBridge({account,workspace,connect}){
  if(typeof account?.syncScope!=="function"||typeof workspace?.replaceSession!=="function"||
     typeof workspace?.close!=="function"||typeof connect!=="function")throw TypeError("Verified account and scoped inventory ports required");
  let active=null,closed=false;
  const readScope=()=>{
    try{
      const value=account.syncScope();
      return value&&typeof value.subject==="string"&&validSubject.test(value.subject)&&
        Number.isSafeInteger(value.generation)&&value.generation>=0
        ?Object.freeze({subject:value.subject,generation:value.generation}):null;
    }catch{return null;}
  };
  function retire(state="signed-out"){
    const old=active;active=null;
    old?.controller.abort();
    // Clear the old view synchronously; its workspace aborts in-flight DOM work.
    return workspace.replaceSession(null,{state});
  }
  const current=entry=>!closed&&active===entry&&!entry.controller.signal.aborted&&same(readScope(),entry.scope);
  function check(entry){
    if(current(entry))return;
    // A stale wrapper from an earlier account must not clear the new view.
    if(!closed&&active===entry)retire(readScope()?"checking":"signed-out");
    throw changed();
  }
  function guard(entry,api){
    // Keep only methods explicitly part of the Collections UI/port contract.
    // No identity, tokens or provider transport internals are exposed.
    // Fence synchronous local effects (e.g. a previously reviewed file download)
    // even before the shell has notified us that the account changed.
    const result={assertCurrent:()=>check(entry)};
    for(const method of ["read","apply","prepare","search","suggestCards","printingsForCard","openExactCard","scanExactPrinting","resolveExactPrinting","exportSnapshot","restoreSnapshot","readCanonicalDeck"]){
      if(typeof api[method]!=="function")continue;
      result[method]=async(...args)=>{
        check(entry);
        try{
          const exportVersion=method==="exportSnapshot"?args[0]?.expectedVersion:undefined;
          if(exportVersion!==undefined&&exportVersion<entry.versionFloor)throw staleRead();
          const value=await api[method](...args);
          check(entry);
          if(exportVersion!==undefined&&exportVersion<entry.versionFloor)throw staleRead();
          if(method==="read"){
            const verified=validateCollectionRead(value);
            if(verified.version<entry.versionFloor)throw staleRead();
            entry.versionFloor=verified.version;
            return verified;
          }
          // Only the matching closed commit receipt can advance this floor
          // or leave the scoped connection. A malformed response is ambiguous,
          // not a transaction rejection; the UI retains the original operation.
          if(method==="apply"||method==="restoreSnapshot"){
            if(!isCollectionCommitReceipt(args[0],value))
              throw Object.assign(Error("Invalid collection receipt"),{code:"invalid-collection-receipt"});
            entry.versionFloor=Math.max(entry.versionFloor,value.version);
            return Object.freeze({version:value.version,replayed:value.replayed});
          }
          return value;
        }catch(error){check(entry);throw error;}
      };
    }
    // The existing shared price resolver's cached public quote only.
    // Never expose private note, binder, quantity, owner or provider transport.
    if(typeof api.quoteExact==="function")result.quoteExact=(printing,finish)=>{
      check(entry);const value=api.quoteExact(printing,finish);check(entry);return value;
    };
    if(typeof api.isCurrentDeckRevision==="function")result.isCurrentDeckRevision=(deckId,revision,documentToken)=>{
      check(entry);const value=api.isCurrentDeckRevision(deckId,revision,documentToken);check(entry);return value===true;
    };
    if(typeof api.knownOracleNames==="function")result.knownOracleNames=(...args)=>{
      check(entry);const value=api.knownOracleNames(...args);check(entry);return value;
    };
    result.describe=(...args)=>{
      check(entry);
      const value=api.describe(...args);
      check(entry);return value;
    };
    return Object.freeze(result);
  }
  function refresh(){
    if(closed)return Promise.resolve(false);
    const scope=readScope();
    if(active&&same(scope,active.scope)&&!active.controller.signal.aborted)return active.ready;
    retire(scope?"checking":"signed-out");
    if(!scope)return Promise.resolve(false);
    const entry={scope,controller:new AbortController(),ready:null,versionFloor:0};
    active=entry;
    entry.ready=(async()=>{
      try{
        // connect must enforce scope on the server and session on every call.
        const api=await connect(scope,{signal:entry.controller.signal});
        if(!current(entry)){if(active===entry)retire(readScope()?"checking":"signed-out");return false;}
        if(!api||["read","apply","describe"].some(method=>typeof api[method]!=="function"))throw TypeError("Incomplete scoped inventory port");
        entry.guarded=guard(entry,api);
        await workspace.replaceSession(entry.guarded);
        if(!current(entry)){if(active===entry)retire(readScope()?"checking":"signed-out");return false;}
        return true; // attached, not proof of authenticated storage or recovery
      }catch{
        if(active===entry&&!closed)retire(same(readScope(),scope)?"unavailable":"signed-out");
        return false;
      }
    })();
    return entry.ready;
  }
  return Object.freeze({
    refresh,
    // Trusted installed shell's narrow capture admission. The exact
    // native control reference and current verified owner/session must
    // both be live; a CSS selector alone is not sufficient.
    allowsEvent(event){
      const entry=active;
      if(!entry?.guarded||typeof workspace.allowsEvent!=="function")return false;
      try{check(entry);const allowed=workspace.allowsEvent(event);check(entry);return allowed===true;}
      catch{return false;}
    },
    // The existing account lifecycle invokes this on same-grant foreground/
    // reconnect or an inventory notification. Scope changes still retire the
    // old workspace synchronously. The workspace defers the read during a
    // review, pending mutation or immutable retry; no timer/polling/new cache.
    async refreshInventory(){
      const previous=active,pending=refresh(),entry=active;
      if(!entry||!await pending||!current(entry)||entry!==previous||typeof workspace.refreshInventory!=="function")return false;
      try{
        const refreshed=await workspace.refreshInventory();
        if(!current(entry)){if(active===entry&&!closed)retire(readScope()?"checking":"signed-out");return false;}
        return refreshed===true;
      }catch{
        if(active===entry&&!closed&&!current(entry))retire(readScope()?"checking":"signed-out");
        return false;
      }
    },
    // Future protected Deck Editor/ownership filter caller uses this same
    // verified owner connection. No raw collection notes, binders, receipt
    // data or owner identifier are returned to the deck view. A disconnected
    // scope is unavailable (null), not proof that someone owns zero cards.
    async readDeckCoverage(deckRows,resolveIdentity,{board="main",signal}={}){
      const entry=active;
      if(!entry?.guarded||signal?.aborted)return null;
      let version;
      const assertCurrent=()=>{check(entry);if(signal?.aborted)throw changed();if(version!==undefined&&version<entry.versionFloor)throw staleRead();};
      assertCurrent();
      const snapshot=await entry.guarded.read({signal});version=snapshot.version;
      assertCurrent();
      return collectionDeckCoverage(snapshot.cards,deckRows,resolveIdentity,{board,assertCurrent});
    },
    // Actual deck UI must consume the current owner's canonical document, not
    // arbitrary legacy deck rows or caller-supplied account identity. Both
    // optional ports bind to the existing #185 document/read lifetime. The
    // revision fence must ALSO check the opaque per-read visible document
    // token supplied by #185. A cloud revision alone is not a draft fence:
    // a reopened/replaced editor can have the same committed revision.
    // Never borrow a newer clean lease or expose tokens in coverage/catalog.
    // Until the verified connection exposes both, this path is unavailable.
    async readCanonicalDeckCoverage(deckId,resolveIdentity,{board="main",signal}={}){
      const entry=active,api=entry?.guarded;
      if(!api||signal?.aborted||typeof deckId!=="string"||!validSubject.test(deckId)||typeof api.readCanonicalDeck!=="function"||
         typeof api.isCurrentDeckRevision!=="function")return null;
      const snapshot=await api.readCanonicalDeck(deckId,{signal});
      if(signal?.aborted||!snapshot)return null;
      if(snapshot.deck?.id!==deckId||!Array.isArray(snapshot.cards)||!snapshot.cards.every(row=>row?.deck_id===deckId)||
         typeof snapshot.revision!=="string"||!(/^[a-f0-9]{64}$/).test(snapshot.revision)||
         !Object.hasOwn(snapshot,"documentToken")||!snapshot.documentToken||typeof snapshot.documentToken!=="object"||
         Array.isArray(snapshot.documentToken))throw TypeError("Verified canonical deck snapshot and document token required");
      const {revision,documentToken}=snapshot;
      let inventoryVersion;
      const assertCurrent=()=>{
        check(entry);
        if(signal?.aborted||!api.isCurrentDeckRevision(deckId,revision,documentToken))
          throw Object.assign(Error("Deck document changed"),{code:"collection-deck-changed"});
        if(inventoryVersion!==undefined&&inventoryVersion<entry.versionFloor)throw staleRead();
      };
      assertCurrent();
      const inventory=await api.read({signal});inventoryVersion=inventory.version;
      assertCurrent();
      const result=await collectionDeckCoverage(inventory.cards,snapshot.cards,request=>resolveIdentity(request,{signal}),{board,assertCurrent});
      assertCurrent();return result;
    },
    close(){
      if(closed)return;
      closed=true;const old=active;active=null;old?.controller.abort();
      workspace.close();
    }
  });
}

export function mountVerifiedCollectionsWorkspace(host,{account,connect,wishlist}){
  return createCollectionsScopeBridge({account,connect,workspace:mountSessionBinderPreview(host,wishlist)});
}
