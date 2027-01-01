// Offline account sync queue, isolated from the existing device-local deck
// library. This module does not send anything until a verified session + an
// idempotent, revision-aware canonical writer are supplied by the caller.
import {validateCanonicalContent,contentFromAccountSnapshot,canonicalContentEqual} from './canonical-codec.mjs';
const uuid = x => typeof x === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const rev = x => x === null || (typeof x === 'string' && /^[a-f0-9]{64}$/.test(x));
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const clone = value => structuredClone(value);
const maxBytes = 2 * 1024 * 1024;
function sessionEqual(a,b) {return !!a && !!b && a.subject === b.subject && a.generation === b.generation;}
function checkedSession(value) {
  if (!uuid(value?.subject) || !Number.isSafeInteger(value.generation) || value.generation < 0) throw Error('Verified account required');
  return {subject:value.subject,generation:value.generation};
}
function checkedIntent(intent,deckId) {
  // Never accept a whole localStorage export. The versioned canonical deck
  // codec (not this transport) must populate only approved deck fields.
  if (!object(intent) || !['save','delete','restore'].includes(intent.kind) ||
      Object.keys(intent).some(k=>!['kind','snapshot','sourceDeckId','restoreRevision'].includes(k))) throw Error('Invalid deck change');
  if (intent.kind === 'save') {
    if (!object(intent.snapshot) || typeof intent.snapshot.name !== 'string' || !Array.isArray(intent.snapshot.cards) ||
        Object.keys(intent.snapshot).some(k=>!['name','cards','notes','prefs','organization','details','versions'].includes(k)) ||
        Object.keys(intent).length!==2 || Object.keys(intent.snapshot).length!==7 ||
        !object(intent.snapshot.prefs) || !object(intent.snapshot.organization) || !object(intent.snapshot.details) ||
        !(intent.snapshot.notes===null || typeof intent.snapshot.notes==='string') ||
        intent.snapshot.cards.length>500 || !Array.isArray(intent.snapshot.versions) || intent.snapshot.versions.length>200 ||
        new TextEncoder().encode(JSON.stringify(intent.snapshot)).length > maxBytes) throw Error('Invalid deck snapshot');
  } else if (intent.kind === 'delete') {
    if (Object.keys(intent).length !== 1) throw Error('Invalid delete intent');
  } else if (Object.keys(intent).length!==3 || !uuid(intent.sourceDeckId) || !rev(intent.restoreRevision) || intent.restoreRevision === null || Object.hasOwn(intent,'snapshot')) throw Error('Invalid restore revision');
  return intent.kind==='save'?{kind:'save',snapshot:validateCanonicalContent(intent.snapshot,deckId)}:clone(intent);
}
function mutation(id,base,intent) {
  if (!uuid(id) || !rev(base)) throw Error('Invalid mutation revision');
  return {id,baseRevision:base,intent};
}
function initial(subject,deckId,baseRevision) {
  return {subject,deckId,revision:baseRevision,pending:null,next:null,conflict:null};
}
function validKey(subject,deckId) {
  if (!uuid(subject) || !uuid(deckId)) throw Error('Invalid account deck key');
}
// This is only a delivery marker, never a legality proof or public consent.
// Only an explicit successful Analyze save on an existing deck can create
// one. The restricted server writer independently runs the analysis.
function newCompletedAnalysis(payload,expected) {
  if(payload.kind!=='save'||!expected)return false;
  const run=payload.snapshot.details?.native?.runs?.at(-1);
  const previous=expected.details?.native?.runs??[];
  const count=payload.snapshot.cards.filter(c=>c.board==='main').reduce((n,c)=>n+c.qty,0);
  return count===100&&run?.manual===true&&run.from==='engine'&&run.incomplete===false&&
    run.count===100&&Number.isFinite(run.at)&&Number.isFinite(run.score)&&run.score===run.engine?.score&&
    !previous.some(old=>canonicalContentEqual(old,run));
}
const validDelivery=d=>object(d)&&uuid(d.mutationId)&&typeof d.revision==='string'&&rev(d.revision);
const sameDelivery=(a,b)=>validDelivery(a)&&validDelivery(b)&&a.mutationId===b.mutationId&&a.revision===b.revision;
// A revision string alone is not the readback. Require the exact, still
// current delivery marker and an available canonical snapshot, including
// when another tab has started a refresh while auth was being resolved.
function analysisDeliveryReady(row,s,deckId,marker){
  return !!row&&row.subject===s.subject&&row.deckId===deckId&&sameDelivery(row.analysisDelivery,marker)&&
    !row.pending&&!row.next&&!row.conflict&&!row.remoteTombstone&&!row.lastApplied&&!row.readUnavailable&&!row.readTicket&&
    row.revision===marker.revision&&row.cachedSnapshot?.revision===marker.revision;
}
// Ambiguous or temporarily unverified policy/catalog results are not
// acknowledged. Reconnect/foreground uses the existing sync scheduler.
function finalAnalysisResult(result) {
  if(!object(result))return false;
  if(['published','already-published'].includes(result.status))return Object.keys(result).length===1;
  if(result.status==='not-completed')return ['canonical-revision-required','deck-incomplete'].includes(result.reason);
  if(result.status==='not-published')return ['public-intent-absent','profile-not-public','publication-moderated'].includes(result.reason);
  return false;
}
// Real persistent IDB backend. Normal edits use one record; explicit conflict
// recovery can atomically replace the source and create at most two new copies.
// A transaction abort never acknowledges a partial change.
export function openAccountOutbox(indexedDB, name='evercraft-account-sync-v1') {
  if (!indexedDB || typeof indexedDB.open !== 'function') return Promise.reject(Error('Durable sync storage unavailable'));
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(name,1);
    let blocked=false;
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore('outbox',{keyPath:['subject','deckId']});
      store.createIndex('subject','subject',{unique:false});
    };
    req.onerror=()=>reject(req.error||Error('Cannot open sync storage'));
    req.onblocked=()=>{blocked=true;reject(Error('Sync storage upgrade blocked'));};
    req.onsuccess=()=>{
      const db=req.result;
      if(blocked){db.close();return;}
      db.onversionchange=()=>db.close();
      resolve({
        close:()=>db.close(),
        change(subject,deckId,mutate){
          validKey(subject,deckId);
          return new Promise((resolve,reject)=>{
            const tx=db.transaction('outbox','readwrite');
            const store=tx.objectStore('outbox');
            let value, failure;
            tx.oncomplete=()=>resolve(value);
            tx.onabort=()=>reject(failure||tx.error||Error('Sync storage transaction aborted'));
            const read=store.get([subject,deckId]);
            read.onsuccess=()=>{
              try{
                const next=mutate(read.result??null);
                if (!next || next.subject!==subject || next.deckId!==deckId) throw Error('Invalid outbox scope');
                value=clone(next);
                store.put(next);
              }catch(e){failure=e;tx.abort();}
            };
          });
        },
        changeMany(subject,deckIds,mutate){
          if(!Array.isArray(deckIds)||deckIds.length<1||deckIds.length>3||
             new Set(deckIds).size!==deckIds.length)throw Error('Invalid conflict transaction');
          for(const id of deckIds)validKey(subject,id);
          return new Promise((resolve,reject)=>{
            const tx=db.transaction('outbox','readwrite'),store=tx.objectStore('outbox');
            let value,failure,left=deckIds.length;
            const rows=new Array(left);
            tx.oncomplete=()=>resolve(value);
            tx.onabort=()=>reject(failure||tx.error||Error('Sync storage transaction aborted'));
            deckIds.forEach((id,i)=>{
              const read=store.get([subject,id]);
              read.onsuccess=()=>{
                rows[i]=read.result??null;
                if(--left!==0)return;
                try{
                  const next=mutate(rows);
                  if(!Array.isArray(next)||next.length!==deckIds.length||
                     !next.every((row,j)=>row?.subject===subject&&row.deckId===deckIds[j]))
                    throw Error('Invalid outbox scope');
                  value=clone(next);
                  for(const row of next)store.put(row);
                }catch(e){failure=e;tx.abort();}
              };
            });
          });
        },
        read(subject,deckId){
          validKey(subject,deckId);
          return new Promise((resolve,reject)=>{
            const tx=db.transaction('outbox','readonly');
            const req=tx.objectStore('outbox').get([subject,deckId]);
            tx.oncomplete=()=>resolve(req.result??null);
            tx.onabort=()=>reject(tx.error||Error('Cannot read sync storage'));
          });
        },
        deckIds(subject){
          if(!uuid(subject))throw Error('Invalid account key');
          return new Promise((resolve,reject)=>{
            const tx=db.transaction('outbox','readonly');
            const req=tx.objectStore('outbox').index('subject').getAllKeys(subject);
            tx.oncomplete=()=>{
              if(!Array.isArray(req.result)||!req.result.every(key=>Array.isArray(key)&&key[0]===subject&&uuid(key[1])))return reject(Error('Invalid outbox keys'));
              resolve(req.result.map(key=>key[1]));
            };
            tx.onabort=()=>reject(tx.error||Error('Cannot list sync storage'));
          });
        }
      });
    };
  });
}
// Only an already-authorized, unfinished guest transfer needs a retained
// device shell to resume on a later verified account admission. Inspect the
// canonical account outbox, never the original local device deck library.
// The source of authority remains the previous explicit consent transaction.
export async function hasPendingGuestCopies({storage,scope,isCurrent}){
  const check=()=>{if(!isCurrent())throw Error('Account changed');};
  check();
  const ids=await storage.deckIds(scope.subject);check();
  if(!Array.isArray(ids)||!ids.every(uuid))throw Error('Invalid account deck list');
  for(const deckId of new Set(ids)){
    check();
    const row=await storage.read(scope.subject,deckId);check();
    if(row&&(row.subject!==scope.subject||row.deckId!==deckId))throw Error('Invalid account deck scope');
    if(row&&typeof row.adoptionFingerprint==='string'&&rev(row.adoptionFingerprint)&&
       !row.conflict&&!row.remoteTombstone&&
       (row.pending?.intent?.kind==='save'&&row.pending.baseRevision===null&&row.revision===null||
        row.lastApplied?.intent?.kind==='save'&&!row.cachedSnapshot))return true;
  }
  return false;
}
// Explicit publication review is limited to previously adopted device decks
// that have a complete canonical readback. Never return raw deck data, other
// account decks or a pending/local-only copy to the public-publish control.
export async function listSyncedGuestCopies({storage,scope,isCurrent}){
  const check=()=>{if(!isCurrent())throw Error('Account changed');};
  check();
  const ids=await storage.deckIds(scope.subject);check();
  if(!Array.isArray(ids)||!ids.every(uuid))throw Error('Invalid account deck list');
  const eligible=[];
  for(const deckId of new Set(ids)){
    check();
    const row=await storage.read(scope.subject,deckId);check();
    if(row&&(row.subject!==scope.subject||row.deckId!==deckId))throw Error('Invalid account deck scope');
    if(!row||typeof row.adoptionFingerprint!=='string'||!rev(row.adoptionFingerprint)||
       row.pending||row.next||row.conflict||row.remoteTombstone||row.lastApplied||row.readUnavailable||
       typeof row.revision!=='string'||!rev(row.revision)||row.cachedSnapshot?.revision!==row.revision)continue;
    try{
      const content=contentFromAccountSnapshot(row.cachedSnapshot,deckId);
      const cards=content.cards.filter(card=>card.board==='main'),commanders=cards.filter(card=>card.commander);
      if(cards.reduce((n,card)=>n+card.qty,0)!==100||commanders.length<1||commanders.length>2||
         commanders.some(card=>card.qty!==1)||cards.some(card=>!uuid(card.printing_id)||!['nonfoil','foil','etched'].includes(card.finish)))continue;
      eligible.push({id:deckId,name:content.name,revision:row.revision});
    }catch{/* An unreadable account cache is never a public deck candidate. */}
  }
  check();return eligible;
}
export function createAccountOutbox({storage,currentSession,send,readConflictDeck,analyzedPublicationEnabled=false,creationVisibilityEnabled=false,newId=()=>crypto.randomUUID()}) {
  function capture(){return checkedSession(currentSession());}
  function same(s){return sessionEqual(s,currentSession());}
  function fence(s){if(!same(s))throw Error('Account changed');}
  async function enqueue(deckId,baseRevision,intent,{expectedContent,analysisCompleted=false,creationVisibility}={}) {
    const s=capture(); validKey(s.subject,deckId);
    if(!rev(baseRevision))throw Error('Invalid base revision');
    const payload=checkedIntent(intent,deckId);
    const creation=creationVisibility===undefined?null:clone(creationVisibility);
    if(creationVisibility!==undefined&&(creationVisibilityEnabled!==true||!object(creation)||
      Object.keys(creation).length!==2||!['public','friends','private'].includes(creation.visibility)||
      creation.disclosure!=='public-after-analysis-v1'||payload.kind!=='save'||baseRevision!==null||
      expectedContent!==null||payload.snapshot.versions.length!==0))throw Error('Invalid disclosed creation');
    if(payload.kind==='restore' && (baseRevision!==null || payload.sourceDeckId===deckId)) throw Error('Invalid recovery target or deletion revision');
    const expected=expectedContent===undefined||expectedContent===null?expectedContent:validateCanonicalContent(expectedContent,deckId);
    const analyzed=analyzedPublicationEnabled===true&&analysisCompleted===true&&newCompletedAnalysis(payload,expected);
    const record=await storage.change(s.subject,deckId,old=>{
      fence(s);
      if(creation&&old!==null)throw Error("Creation requires a new deck");
      const row=old??initial(s.subject,deckId,baseRevision);
      if (row.revision !== baseRevision) throw Error('Deck revision changed; review the latest copy');
      if(expected!==undefined){
        // Check inside the same IndexedDB transaction as the replacement.
        // Multiple tabs can share the same server revision while offline.
        const newest=row.next??row.pending?.intent??row.lastApplied?.intent;
        const actual=newest?.kind==='save'?validateCanonicalContent(newest.snapshot,deckId):
          !newest&&row.cachedSnapshot?contentFromAccountSnapshot(row.cachedSnapshot,deckId):null;
        if((expected===null&&old!==null)||!canonicalContentEqual(expected,actual))
          throw Error('Local deck changed; reopen the latest copy');
      }
      if(payload.kind==='delete'&&baseRevision===null&&row.pending?.intent?.kind!=='save')
        throw Error('Invalid deletion revision');
      if (row.conflict) throw Error('Resolve deck conflict before saving');
      if (row.lastApplied?.intent?.kind === 'delete' || row.remoteTombstone)
        throw Error('Deleted account deck must be recovered as a new private copy');
      if (row.remoteKnown && row.revision === null && !row.pending)
        throw Error('Read the complete account deck before editing');
      // A later local save invalidates any undelivered completion for an
      // older revision. No marker is included in the canonical mutation.
      delete row.analysisDelivery;delete row.pendingAnalysis;delete row.nextAnalysis;
      if (row.pending) {
        if (row.pending.intent.kind === 'restore' || payload.kind === 'restore' || row.pending.intent.kind === 'delete' || row.next?.kind === 'delete')
          throw Error('Wait for deletion receipt before restoring');
        // Once persisted, an in-flight mutation is immutable: retries must use
        // the same ID and exact payload. A newer edit waits for its receipt.
        row.next=payload;
        if(analyzed)row.nextAnalysis=true;
      } else {
        row.pending=mutation(newId(),row.revision,payload);
        if(creation)row.pending.creationVisibility=creation;
        if(analyzed)row.pendingAnalysis=row.pending.id;
      }
      return row;
    });
    fence(s);
    return record;
  }
  // Consent-approved guest copies are create-only and idempotent across
  // tabs. A separate existing canonical row is never overwritten.
  async function enqueueGuestCopy(deckId,fingerprint,snapshot){
    const s=capture();validKey(s.subject,deckId);
    if(typeof fingerprint!=='string'||!rev(fingerprint))throw Error('Invalid guest copy fingerprint');
    const intent=checkedIntent({kind:'save',snapshot},deckId);
    let existing=false;
    const row=await storage.change(s.subject,deckId,old=>{
      fence(s);
      if(old){
        if(old.adoptionFingerprint!==fingerprint)throw Error('A different account deck already uses this ID');
        existing=true;return old;
      }
      const next=initial(s.subject,deckId,null);
      next.adoptionFingerprint=fingerprint;
      next.pending=mutation(newId(),null,intent);
      return next;
    });
    fence(s);return {existing,record:row};
  }
  // Explicit, lossless conflict recovery. Keep the current cloud deck (or
  // confirmed tombstone) untouched, save every distinct unsent local payload
  // as a fresh private deck, and acknowledge only one atomic local commit.
  // No blind rebasing, force overwrite, automatic deletion, or owner input.
  const conflictPlans=new WeakMap();
  async function prepareConflict(deckId){
    const s=capture();validKey(s.subject,deckId);
    if(typeof storage.changeMany!=='function'||typeof readConflictDeck!=='function')throw Error('Conflict recovery unavailable');
    const row=await storage.read(s.subject,deckId);fence(s);
    if(row?.subject!==s.subject||row.deckId!==deckId||!row.conflict||!row.pending||
       !rev(row.conflict.revision)||row.conflict.revision===null||!uuid(row.pending.id)||!rev(row.pending.baseRevision)||
       row.pending.baseRevision!==row.revision)throw Error('No current deck conflict');
    const original=clone(row);
    const pending=checkedIntent(row.pending.intent,deckId);
    const waiting=row.next?checkedIntent(row.next,deckId):null;
    if(waiting?.kind==='restore'||pending.kind==='restore'&&waiting||pending.kind==='delete'&&waiting)
      throw Error('Invalid pending conflict');
    const local=[];
    for(const intent of [pending,waiting].filter(Boolean)){
      if(intent.kind==='delete')continue;
      if(!local.some(other=>canonicalContentEqual(other,intent)))local.push(intent);
    }
    const remote=await readConflictDeck(deckId);fence(s);
    if(!sessionEqual(remote,s)||remote.deckId!==deckId)throw Error('Unverified conflict read');
    const tombstone=original.remoteTombstone;
    let cloud,source;
    if(tombstone){
      if(tombstone.deck_id!==deckId||!rev(tombstone.revision)||tombstone.revision===null||
         !Number.isFinite(Date.parse(tombstone.deleted_at))||remote.snapshot!==null)throw Error('Cloud deletion not verified');
      cloud={kind:'deleted',revision:tombstone.revision};
      source={...original,revision:tombstone.revision};
    }else{
      // A null read is not evidence of deletion. No source state is changed.
      if(!remote.snapshot)throw Error('Cloud copy unavailable; try again when connected');
      const content=contentFromAccountSnapshot(remote.snapshot,deckId);
      if(!Number.isFinite(Date.parse(remote.snapshot.deck.updated_at)))throw Error('Invalid cloud copy');
      cloud={kind:'deck',revision:remote.snapshot.revision,name:content.name,cardCount:content.cards.reduce((n,c)=>n+c.qty,0)};
      source={...original,revision:remote.snapshot.revision,cachedSnapshot:clone(remote.snapshot),
        summary:{id:deckId,name:content.name,updated_at:remote.snapshot.deck.updated_at}};
    }
    Object.assign(source,{pending:null,next:null,conflict:null,lastApplied:null,readTicket:null,remoteKnown:true,readUnavailable:false});
    delete source.analysisDelivery;delete source.pendingAnalysis;delete source.nextAnalysis;
    // Preserve history content but use fresh version IDs: the server's
    // canonical version primary key is globally unique, including across decks.
    const used=new Set([deckId,original.pending.id]);
    for(const intent of local)if(intent.kind==='save')for(const version of intent.snapshot.versions)used.add(version.id);
    for(const version of remote.snapshot?.versions??[])used.add(version.id);
    function fresh(){const id=newId();if(!uuid(id)||used.has(id))throw Error('Invalid conflict copy ID');used.add(id);return id;}
    const copies=local.map(intent=>{
      const id=fresh();
      let payload=intent;
      if(intent.kind==='save'){
        const content=intent.snapshot;
        payload=checkedIntent({kind:'save',snapshot:{...content,
          cards:content.cards.map(card=>({...card,deck_id:id})),
          versions:content.versions.map(version=>({...version,deck_id:id,id:fresh()}))}},id);
      }else if(intent.sourceDeckId===id)throw Error('Invalid recovery target');
      return {...initial(s.subject,id,null),pending:mutation(fresh(),null,payload)};
    });
    const handle=Object.freeze({});
    conflictPlans.set(handle,{s,deckId,original,source,copies,busy:false});
    return {handle,cloud:clone(cloud),local:local.map(intent=>intent.kind==='restore'?{kind:'restore'}:
      {kind:'save',name:intent.snapshot.name,cardCount:intent.snapshot.cards.reduce((n,c)=>n+c.qty,0)}),
      cancelsDeletion:pending.kind==='delete'||waiting?.kind==='delete'};
  }
  async function confirmConflict(handle,choice){
    const plan=conflictPlans.get(handle);
    if(!plan||plan.busy||choice!=='preserve-private-copies')throw Error('Review conflict before confirming');
    const {s,deckId,original,source,copies}=plan;fence(s);
    plan.busy=true;
    try{
      const committed=await storage.changeMany(s.subject,[deckId,...copies.map(c=>c.deckId)],rows=>{
        fence(s);
        if(!canonicalContentEqual(rows[0],original)||rows.slice(1).some(row=>row!==null))
          throw Error('Conflict changed; review the latest copies');
        return [clone(source),...clone(copies)];
      });
      // Local transaction completion is the only acknowledgement. A
      // cloud delivery can follow, never a source-deck force overwrite.
      conflictPlans.delete(handle);
      fence(s);
      return {state:'resolved-locally',deckId,copies:committed.slice(1).map(c=>c.deckId)};
    }finally{plan.busy=false;}
  }
  function cancelConflict(handle){const plan=conflictPlans.get(handle);if(plan&&!plan.busy)conflictPlans.delete(handle);}
  async function flush(deckId) {
    const s=capture();validKey(s.subject,deckId);
    const row=await storage.read(s.subject,deckId);
    fence(s);
    if (!row?.pending || row.conflict) return {state:row?.conflict?'conflict':'idle'};
    const pending=clone(row.pending);
    // Pausing the disclosed path cannot silently downgrade pending consent.
    if(pending.creationVisibility&&creationVisibilityEnabled!==true)return {state:"queued"};
    // The transport MUST bind its bearer to this captured, verified account
    // and reject on an account switch before dispatch, including auto-renewal.
    // No authentication material is persisted here.
    let receipt;
    try {receipt=await send({session:s,deckId,mutation:clone(pending),isCurrent:()=>same(s)});}
    catch(error){return {state:same(s)?'queued':'account-changed'};}
    if (!same(s)) return {state:'account-changed'};
    if (!object(receipt) || receipt.mutationId!==pending.id || receipt.deckId!==deckId ||
        receipt.subject!==s.subject || !rev(receipt.revision) || receipt.revision===null ||
        !['applied','conflict'].includes(receipt.status)) return {state:'queued'};
    if (receipt.status==='applied' && receipt.revision===pending.baseRevision) return {state:'queued'};
    const result=await storage.change(s.subject,deckId,current=>{
      fence(s);
      // Another tab may have already acknowledged this exact request.
      if (current?.pending?.id!==pending.id || current.conflict) return current;
      if (current.remoteTombstone && pending.intent.kind==='delete' && receipt.revision!==current.remoteTombstone.revision) return current;
      if (receipt.status==='conflict') {
        // Preserve both pending and newer draft; never auto-resurrect a
        // deleted deck or replace a newer remote revision.
        current.conflict={revision:receipt.revision};
        delete current.analysisDelivery;delete current.pendingAnalysis;delete current.nextAnalysis;
      } else {
        // Keep the last accepted intent alongside the receipt until a fresh
        // canonical snapshot arrives. Otherwise a successful save followed
        // by loss of connectivity would expose the previous cached content.
        current.lastApplied={revision:receipt.revision,intent:clone(pending.intent)};
        current.revision=receipt.revision;
        if(analyzedPublicationEnabled===true&&current.pendingAnalysis===pending.id&&!current.next&&pending.intent.kind==='save')
          current.analysisDelivery={mutationId:pending.id,revision:receipt.revision};
        else delete current.analysisDelivery;
        delete current.pendingAnalysis;
        current.pending=current.next?mutation(newId(),receipt.revision,current.next):null;
        if(analyzedPublicationEnabled===true&&current.pending&&current.nextAnalysis===true&&current.pending.intent.kind==='save')
          current.pendingAnalysis=current.pending.id;
        delete current.nextAnalysis;
        current.next=null;
      }
      return current;
    });
    if (!same(s))return {state:'account-changed'};
    return {state:result.conflict?'conflict':result.pending?'queued':'synced',revision:result.revision};
  }
  // On launch, foreground and reconnect, a caller can resume every durable
  // entry for only the currently verified subject. Keep conflicts and queue
  // failures visible; another account's pending work is never inspected.
  async function flushAll() {
    const s=capture();
    const ids=await storage.deckIds(s.subject);
    fence(s);
    if (!Array.isArray(ids) || ids.some(id=>!uuid(id))) throw Error('Invalid account deck list');
    const results=[];
    for (const deckId of new Set(ids)) {
      if(!same(s))return {state:'account-changed',results:[]};
      const result=await flush(deckId);
      if(!same(s))return {state:'account-changed',results:[]};
      results.push({deckId,...result});
    }
    return {state:'checked',results};
  }
  // Run only after ordinary canonical reconciliation. A valid save receipt
  // alone is insufficient: require the existing complete verified readback.
  // Keep retry state in the same scoped outbox; never send raw native history.
  async function flushAnalyzedPublications(deliver) {
    if(analyzedPublicationEnabled!==true||typeof deliver!=='function')return;
    const s=capture(),ids=await storage.deckIds(s.subject);fence(s);
    if(!Array.isArray(ids)||ids.some(id=>!uuid(id)))throw Error('Invalid account deck list');
    for(const deckId of new Set(ids)){
      fence(s);
      const row=await storage.read(s.subject,deckId);fence(s);
      const marker=row?.analysisDelivery;
      if(!validDelivery(marker)||row.subject!==s.subject||row.deckId!==deckId)continue;
      const clear=()=>storage.change(s.subject,deckId,current=>{
        fence(s);if(sameDelivery(current?.analysisDelivery,marker))delete current.analysisDelivery;return current;
      });
      if(row.pending||row.next||row.conflict||row.remoteTombstone||row.revision!==marker.revision){
        await clear();continue;
      }
      if(!analysisDeliveryReady(row,s,deckId,marker))continue;
      // Authentication and module initialization can yield to edits from this
      // or another tab. Check the durable marker again after those awaits,
      // immediately before the transport is invoked. Server revision/intent
      // checks still protect an actual request already in flight.
      const isDeliveryCurrent=async()=>{
        if(!same(s))return false;
        try{
          const latest=await storage.read(s.subject,deckId);
          return same(s)&&analysisDeliveryReady(latest,s,deckId,marker);
        }catch{return false;}
      };
      let answer;
      try{answer=await deliver({session:s,deckId,revision:marker.revision,isCurrent:()=>same(s),isDeliveryCurrent});}
      catch{if(!same(s))return;continue;}
      if(!same(s))return;
      if(finalAnalysisResult(answer))await clear();
    }
  }
  return {enqueue,enqueueGuestCopy,prepareConflict,confirmConflict,cancelConflict,flush,flushAll,flushAnalyzedPublications};
}

