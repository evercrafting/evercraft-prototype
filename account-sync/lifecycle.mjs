// Existing installed account identity, verified transport, canonical library
// and durable outbox. No guest adoption, credentials, or live shell imports.
// The active shell must opt in only after protected integrated acceptance.
import {createAccountFeatureRuntime} from './feature-runtime.mjs';
import {createVerifiedDeckReader} from './verified-reader.mjs';
import {createAccountLibrary} from './account-library.mjs';
import {createAccountOutbox} from './outbox.mjs';
import {canonicalContentEqual} from './canonical-codec.mjs';
import {createGuestAdoption} from './guest-adoption.mjs';
import {createAccountPreferenceSync} from './preference-sync.mjs';
import {createAccountProfileSync,createVerifiedProfileReader} from './profile-sync.mjs';

const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const unavailable=()=>Error('Verified account synchronization unavailable');
const maxConcurrent=4;
// Backend pages can order rows differently from the native deck's insertion
// order. Compare every field of every row, ignoring only array row order.
const orderedCopy=c=>({...c,cards:[...c.cards].sort((a,b)=>a.board.localeCompare(b.board)||a.name.localeCompare(b.name)),versions:[...c.versions].sort((a,b)=>a.id.localeCompare(b.id))});

export function createAccountSyncLifecycle({enabled=false,analyzedPublicationEnabled=false,creationVisibilityEnabled=false,account,client,storage,preferenceStorage=null,profileStorage=null,notify=()=>{},notifyPreference=()=>{},notifyProfile=()=>{},newId=()=>crypto.randomUUID()}){
  let disposed=false,active=null,analysisDrain=null;
  // This is deliberately the existing verified account object's scope, not
  // a copied profile, email, sessionStorage entry or user-selected owner.
  const currentScope=()=>enabled===true&&!disposed?account.syncScope():null;
  const features=createAccountFeatureRuntime({currentScope});
  const reader=createVerifiedDeckReader({enabled,action:(name,params)=>client.action(name,params),currentScope});
  const library=createAccountLibrary({enabled,storage,reader,currentScope,newId});
  const sender=enabled===true?client.accountDeckSender({enabled:true,currentScope}):async()=>{throw unavailable();};
  const queue=createAccountOutbox({storage,currentSession:currentScope,newId,readConflictDeck:reader.readDeck,send:sender,analyzedPublicationEnabled,creationVisibilityEnabled:analyzedPublicationEnabled===true&&creationVisibilityEnabled===true});
  const preferences=enabled===true&&preferenceStorage&&typeof sender.preferences==='function'?createAccountPreferenceSync({
    enabled:true,currentScope,storage:preferenceStorage,readPreferences:reader.readPreferences,send:sender.preferences,newId,notify:notifyPreference
  }):null;
  const profile=enabled===true&&profileStorage&&typeof sender.profile==='function'&&typeof client.verifiedAccountProfile==='function'?createAccountProfileSync({
    enabled:true,currentScope,storage:profileStorage,readProfile:createVerifiedProfileReader({enabled:true,client,currentScope}),
    send:sender.profile,newId,notify:notifyProfile
  }):null;
  function capture(){
    const s=currentScope();
    if(!s)throw unavailable();
    return s;
  }
  function fence(s){if(!same(s,currentScope()))throw unavailable();}
  function report(s,state){
    if(same(s,currentScope()))notify({...s,state});
  }
  // Schedule from the existing exact readback pass, not a polling loop or
  // another account/session stack. Publication failure cannot block a save,
  // account reconciliation, or make a local receipt look like a cloud one.
  function deliverCompletedAnalyses(s){
    if(analyzedPublicationEnabled!==true||typeof client.communityDeckClient!=='function'||!same(s,currentScope()))return;
    if(analysisDrain&&same(analysisDrain.scope,s)){analysisDrain.again=true;return;}
    const job={scope:s,again:false};analysisDrain=job;
    const context=()=>{const now=currentScope();return same(s,now)?{state:'member',subject:now.subject,generation:now.generation}:null;};
    void (async()=>{
      try{
        do{
          job.again=false;
          await queue.flushAnalyzedPublications(async({session,deckId,revision,isCurrent,isDeliveryCurrent})=>{
            if(!same(session,s)||!isCurrent()||!context())throw unavailable();
            const controller=new AbortController();
            const timer=setTimeout(()=>controller.abort(),12000);
            try{
              const community=await client.communityDeckClient({enabled:true,currentContext:context});
              if(!isCurrent()||!context()||controller.signal.aborted||typeof community?.analyzeComplete!=='function')throw unavailable();
              return await community.analyzeComplete(deckId,revision,{signal:controller.signal,
                beforeDispatch:isDeliveryCurrent});
            }finally{clearTimeout(timer);}
          });
        }while(job.again&&same(s,currentScope())&&analysisDrain===job);
      }catch{/* the existing durable marker remains for the next real wake */}
      finally{if(analysisDrain===job)analysisDrain=null;}
    })();
  }
  // A complete reconciliation is additive except explicit owner tombstones.
  // Write receipt failures leave durable intent untouched. A missing deck
  // or partial page is never assumed to be a confirmed deletion.
  async function reconcile(s){
    report(s,'checking');
    // The deck list read does not depend on the tombstone reads or the outbox
    // drain, so start it now. It is applied below only after every tombstone
    // page and the outbox drain, exactly as when it was sent afterwards.
    const firstList=typeof library.prefetchFirstPage==='function'?library.prefetchFirstPage():null;
    let after=null,partial=false;
    const seen=new Set();
    try{
      do{
        fence(s);
        const page=await library.refreshDeletedPage(after);
        fence(s);after=page.next;
      }while(after!==null);
      // The immutable pending intent may have one newer edit queued behind
      // it. Drain both without busy looping on a failed or conflicting write.
      const first=await queue.flushAll();
      fence(s);
      if(first.state!=='checked')throw unavailable();
      for(const row of first.results){
        if(row.state==='queued'&&row.revision){
          fence(s);await queue.flush(row.deckId);fence(s);
        }
      }
      // Update the status banner as soon as the outbox drains, before the
      // remaining cloud reads. The final reconciliation reports again.
      const flushed=await library.listCached();fence(s);
      if(!flushed.decks.some(row=>['queued','delete-pending','recovering'].includes(row.state)))report(s,'outbox-flushed');
      after=null;
      do{
        fence(s);
        const page=await library.refreshPage(after,after===null?firstList:null);
        fence(s);after=page.next;
        for(const row of page.decks)seen.add(row.deckId);
        // Fetch full canonical content with bounded concurrency. Even when
        // a summary is unchanged, a canonical revision may have changed.
        const rows=page.decks.filter(x=>!['deleted','conflict','queued','delete-pending','recovering'].includes(x.state));
        for(let i=0;i<rows.length;i+=maxConcurrent){
          fence(s);
          const results=await Promise.allSettled(rows.slice(i,i+maxConcurrent).map(x=>library.refreshDeck(x.deckId)));
          fence(s);
          if(results.some(r=>r.status==='rejected'||['cached-unavailable','summary-only','unavailable','refresh-needed','synced-awaiting-read'].includes(r.value?.state)))partial=true;
        }
      }while(after!==null);
      const result=await library.listCached();
      fence(s);
      // Pending/conflict/partial local copies are intentionally not reported
      // as synced. This is a checked reconciliation, not a permanent sync
      // guarantee about other devices that may still be editing.
      const states=new Set(result.decks.map(x=>x.state));
      if(result.decks.some(x=>!seen.has(x.deckId)&&['cached','cached-unavailable','summary-only'].includes(x.state)))partial=true;
      const state=states.has('conflict')?'conflict':
        ['queued','delete-pending','recovering','refresh-needed','synced-awaiting-read'].some(x=>states.has(x))?'pending':
        partial||states.has('cached-unavailable')||states.has('summary-only')?'partial':'checked';
      report(s,state);deliverCompletedAnalyses(s);return {state};
    }catch{
      if(!same(s,currentScope()))return {state:'account-changed'};
      report(s,'unavailable');return {state:'unavailable'};
    }
  }
  function wake({localChange=false}={}){
    const s=currentScope();
    if(!s){
      if(!disposed&&enabled===true)notify({state:'unavailable'});
      return Promise.resolve({state:'unavailable'});
    }
    if(active&&same(active.scope,s)){
      if(localChange)active.again=true;
      return active.promise;
    }
    const run={scope:s,again:false,promise:null};
    active=run;
    run.promise=Promise.resolve().then(async()=>{
      let result;
      do{
        run.again=false;
        result=await reconcile(s);
        // Failed connections are retried by reconnect/foreground, not in
        // a tight loop. A new local write during an active pass can request
        // one more reconciliation after that pass succeeds.
      }while(run.again&&same(s,currentScope())&&result.state!=='unavailable'&&result.state!=='account-changed');
      return result;
    }).finally(()=>{if(active===run)active=null;});
    return run.promise;
  }
  async function enqueue(deckId,baseRevision,intent,options){
    const s=capture();
    await queue.enqueue(deckId,baseRevision,intent,options);
    fence(s);const result=await library.getCached(deckId);fence(s);
    // Local IDB acknowledgement is independent of network success.
    // Do not imply a cloud save; callers render the returned queued state.
    void wake({localChange:true});
    return result;
  }
  features.register({id:'decks',mode:'account',enabled,create:()=>({wake,dispose(){active=null;}})});
  if(preferences)features.register({id:'recommendation-preferences',mode:'account',enabled:true,create:()=>preferences});
  if(profile)features.register({id:'profile',mode:'account',enabled:true,create:()=>profile});
  return {
    currentScope,
    wake,
    // The one foreground/reconnect scheduler, not a new database authority.
    wakeAll:features.wakeAll,
    activeFeatures:features.describe,
    registerFeature(spec){
      if(enabled!==true||disposed)throw unavailable();
      const service=features.register(spec);
      if(service)void features.wake(spec.id);
      return service;
    },
    preferences,profile,
    // Only a dedicated explicit-consent controller may copy guest decks.
    // Launch/foreground/sign-in reconciliation has no guest-storage access.
    guestAdoption:({readGuestDeck,resolveCard,prepareDeck})=>createGuestAdoption({currentScope,readGuestDeck,resolveCard,prepareDeck,newId,
      async verifyGuestCopies(reviewed){
        const s=capture();
        // One bounded reconciliation. A queue acknowledgement alone is not
        // a server snapshot, and partial/conflicting libraries cannot switch.
        const check=await wake({localChange:true});fence(s);
        if(check.state!=='checked')return false;
        for(const deck of reviewed){
          const row=await library.getCached(deck.deckId);fence(s);
          if(row.state!=='cached'||!row.content||!canonicalContentEqual(orderedCopy(row.content),orderedCopy(deck.payload)))return false;
        }
        return true;
      },
      enqueueGuestCopy:async (...args)=>{
        const result=await queue.enqueueGuestCopy(...args);
        // A previously confirmed, identical copy may still be queued.
        // Re-use its immutable mutation; do not create a second deck.
        if(!result.existing||!result.record.conflict&&!result.record.remoteTombstone&&
           (result.record.pending?.intent?.kind==='save'||result.record.lastApplied?.intent?.kind==='save'))
          void wake({localChange:true});
        return result;
      }}),
    prepareConflict:deckId=>queue.prepareConflict(deckId),
    async confirmConflict(handle,choice){
      const s=capture(),result=await queue.confirmConflict(handle,choice);fence(s);
      void wake({localChange:true});return result;
    },
    cancelConflict:handle=>queue.cancelConflict(handle),
    listCached:()=>library.listCached(),
    getCached:id=>library.getCached(id),
    listHistory:(id,cursor)=>reader.listHistory(id,cursor),
    save:(id,revision,snapshot,options)=>enqueue(id,revision,{kind:'save',snapshot},options),
    remove:(id,revision,options)=>enqueue(id,revision,{kind:'delete'},options),
    recover:(id,sourceDeckId,restoreRevision,options)=>enqueue(id,null,{kind:'restore',sourceDeckId,restoreRevision},options),
    dispose(){disposed=true;active=null;analysisDrain=null;features.close();}
  };
}

// Register only on the actual installed auth lifecycle when the protected
// integration is enabled. Sign-out/switch delivery masks old account scope
// immediately; the lifecycle itself fences every pending async continuation.
export function bindAccountSyncLifecycle({window,document,lifecycle}){
  const wake=()=>{void lifecycle.wakeAll();};
  const foreground=()=>{if(!document.hidden)wake();};
  const listeners=[[window,'evercraft:account-changed',wake],[window,'pageshow',wake],[window,'online',wake],[document,'visibilitychange',foreground]];
  for(const [target,type,callback] of listeners)target.addEventListener(type,callback);
  wake();
  return ()=>{for(const [target,type,callback] of listeners)target.removeEventListener(type,callback);lifecycle.dispose();};
}

