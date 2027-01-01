import {createNativeCatalog} from './native-catalog.mjs';
import {openInstalledShellLibrary} from './shell-library.mjs';
import {createAccountShellMount} from './shell-mount.mjs';
import {createInstalledBackupPort,recordVerifiedDeviceTransfer,createRetainedCopyPublication} from './installed-backup.mjs';
import {mountAccountPreferences} from './preference-panel.mjs';
import {mountAccountProfile} from './profile-panel.mjs';
import {createDeviceStateStore,createAccountDeckOpens} from './device-state.mjs';
import {createDeviceProfileMedia} from './profile-media.mjs';
import {createVerifiedInventoryReader} from './inventory-reader.mjs';
import {createInstalledCollectionsSurface,createRetainedCollectionsSurface} from '../collections/collection-installed-surface.mjs';
import {createInstalledSocialProfileWriter,createVerifiedProfileReader,createAccountProfileSync,openAccountProfileStore} from './profile-sync.mjs';
import {createAccountFeatureRuntime} from './feature-runtime.mjs';
import {bindAccountSyncLifecycle} from './lifecycle.mjs';
import {openAccountOutbox,hasPendingGuestCopies,listSyncedGuestCopies} from './outbox.mjs';

// Preserve only the validated visibility projection, not the selected deck
// revision, identity or raw server response. The original handle stays in the
// closure so compare-and-set and account-generation fences remain authoritative.
export async function prepareInstalledVisibilitySelection({enabled,currentScope,client,deckId}){
  const scope=currentScope();
  const context=()=>{
    const now=currentScope();
    return scope&&now&&scope.subject===now.subject&&scope.generation===now.generation?
      {state:'member',subject:now.subject,generation:now.generation}:null;
  };
  if(enabled!==true||!context()||typeof client.communityDeckClient!=='function')throw Error('Visibility unavailable');
  const community=await client.communityDeckClient({enabled:true,currentContext:context});
  if(!context())throw Error('Account changed');
  const selected=await community.prepareVisibility(deckId,{reusable:true});
  if(!context())throw Error('Account changed');
  return Object.freeze({visibility:selected.visibility,active:selected.active,version:selected.version,
    ...(Object.hasOwn(selected,'legacySharing')?{legacySharing:selected.legacySharing}:{}),
    commit:async visibility=>{
      if(!context())throw Error('Account changed');
      return community.confirmVisibility(selected,{visibility});
    }});
}

// The ordinary installed bootstrap does not enable this integration until
// every route's durable writer has passed protected candidate acceptance.
// Test callers exercise the exact same composition; no query or storage
// switch, account ID input, or production credentials are introduced.
export async function connectInstalledAccountSync({enabled=false,collectionsEnabled=false,analyzedPublicationEnabled=false,creationVisibilityEnabled=false,account,client,window,document,indexedDB}){
  if(enabled!==true)return null;
  document??=window.document;indexedDB??=window.indexedDB;
  const ports=window.EvercraftAccountSyncPorts;
  if(!ports)throw Error('Account library shell is not ready');
  let mount,binding,openedLibrary,backup,preferencePanel,profilePanel,collections,closed=false,profileTicket=0;
  const currentScope=()=>!closed&&mount?.current()?account.syncScope():null;
  const media=createDeviceProfileMedia({indexedDB,currentScope});
  const deckOpens=createAccountDeckOpens({storage:{getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value),removeItem:key=>window.localStorage.removeItem(key)},currentScope});
  const device=createDeviceStateStore({storage:{getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)},currentScope});
  async function refreshProfile(){
    const ticket=++profileTicket,scope=currentScope();
    if(!scope||!binding?.lifecycle.profile)return;
    try{
      const row=await binding.lifecycle.profile.readCached(),art=await media.read();
      if(ticket!==profileTicket||!currentScope()||scope.subject!==currentScope().subject||scope.generation!==currentScope().generation||
         row.subject!==scope.subject||row.generation!==scope.generation||row.state!=='cached')return;
      surface.publishProfile?.(row.profile,art);
      return true;
    }catch{}
  }
  const check=()=>{if(!closed){mount?.check();collections?.check();}};
  const refresh=()=>{if(!closed&&mount?.check())void mount.refresh().then(()=>{if(!closed&&mount.check())return collections?.refresh();});};
  const prepareVisibility=deckId=>prepareInstalledVisibilitySelection({enabled:analyzedPublicationEnabled,currentScope,client,deckId});
  const catalog=createNativeCatalog(ports);
  const surface=ports.createView(()=>mount?.check()===true,{
    exportCachedDecks:()=>mount.exportCachedDecks(),
    beginEdit:id=>mount.beginEdit(id),
    mutateDisplayedDeck:input=>mount.mutateDisplayedDeck(input),
    undoDisplayedDeck:input=>mount.undoDisplayedDeck(input),
    beginCreate:()=>mount.beginCreate(),
    rename:(...args)=>mount.rename(...args),
    pin:(...args)=>mount.pin(...args),
    remove:handle=>mount.remove(handle),
    readSyncStates:async()=>{
      const b=await openedLibrary;
      if(!b||closed||!mount?.current())throw Error('Account library changed');
      const result=await b.lifecycle.listCached(),scope=account.syncScope();
      if(closed||!mount.current()||!scope||result.subject!==scope.subject||result.generation!==scope.generation)
        throw Error('Account library changed');
      return result.decks.map(row=>row.state);
    },
    listHistory:(...args)=>mount.listHistory(...args),
    recover:handle=>mount.recover(handle),
    prepareConflict:id=>mount.prepareConflict(id),
    confirmConflict:handle=>mount.confirmConflict(handle),
    cancelConflict:handle=>mount.cancelConflict(handle),
    save:(...args)=>mount.save(...args),
    undo:(...args)=>mount.undo(...args),
    ...(analyzedPublicationEnabled===true?{prepareVisibility}:{}),
    disclosedCreationEnabled:analyzedPublicationEnabled===true&&creationVisibilityEnabled===true,
    refresh:options=>mount.refresh(options),
    saveProfileMedia:(before,next)=>media.save(before,next),
    readDeviceState:()=>device.read(),
    readDeckOpens:()=>deckOpens.read(),
    saveDeckOpen:(id,at)=>deckOpens.write(id,at),
    saveDeviceState:value=>device.save(value),
    refreshProfile
  });
  const view={...surface,withdraw(){deckOpens.retire();collections?.close();media.close();profilePanel?.close();preferencePanel?.close();backup?.close();surface.withdraw();}};
  const listeners=[
    [window,'evercraft:account-changed',refresh],
    [window,'storage',check],
    [window,'pageshow',refresh],
    [document,'visibilitychange',()=>{if(!document.hidden)refresh();}]
  ];
  try{
    // Seal a verified document before awaiting IndexedDB open. An account
    // change during DB initialization must retire rather than show old data.
    const opened=openInstalledShellLibrary({enabled:true,analyzedPublicationEnabled,creationVisibilityEnabled,account,client,window,document,indexedDB,
      ...catalog,notify:status=>{
        if(status.state==='checking')return;
        surface.publishSyncStatus?.(status.state);
        if(status.state!=='outbox-flushed')refresh();
      },notifyPreference:status=>preferencePanel?.notify(status),notifyProfile:status=>{profilePanel?.notify(status);if(status.state==='checked')void refreshProfile();}});
    openedLibrary=opened;
    const delayedShell={
      snapshot:async()=>(await opened).shell.snapshot(),
      exportCachedDecks:async()=>(await opened).shell.exportCachedDecks(),
      readCanonicalDeck:async (...args)=>(await opened).shell.readCanonicalDeck(...args),
      isCurrent:value=>binding?.shell.isCurrent(value)===true,
      beginEdit:async id=>(await opened).shell.beginEdit(id),
      beginCreate:async()=>(await opened).shell.beginCreate(),
      rename:async (...args)=>(await opened).shell.rename(...args),
      pin:async (...args)=>(await opened).shell.pin(...args),
      listHistory:async (...args)=>(await opened).shell.listHistory(...args),
      recover:async (...args)=>(await opened).shell.recover(...args),
      prepareConflict:async id=>(await opened).shell.prepareConflict(id),
      confirmConflict:async handle=>(await opened).shell.confirmConflict(handle),
      cancelConflict:handle=>binding?.shell.cancelConflict(handle),
      save:async (...args)=>(await opened).shell.save(...args),
      undo:async (...args)=>(await opened).shell.undo(...args),
      remove:async (...args)=>(await opened).shell.remove(...args)
    };
    mount=createAccountShellMount({account,shell:delayedShell,view});
    // Explicit capability-specific admission from the ordinary protected
    // bootstrap. No guest/local cache fallback, query, environment or user
    // setting can enable the inventory. Attach before the first document seal.
    if(collectionsEnabled===true){
      const shared=surface.collectionCatalog;
      collections=createInstalledCollectionsSurface({enabled:true,account,mount,client,
        createInventoryReader:createVerifiedInventoryReader,catalog:shared,
        describe:shared.describeExactPrinting.bind(shared),
        resolveIdentity:async(request,{signal}={})=>{
          if(!request.printingId)return null;
          const row=await shared.resolveExactPrinting(request.printingId,{signal});
          if(!row||row.id!==request.printingId||row.name!==request.name||
             !row.games.includes('paper')||!row.finishes.includes(request.finish)||
             row.set!==request.setCode||String(row.collector_number)!==String(request.collectorNumber))return null;
          return {name:row.name,oracle:row.oracle_id,paper:true,printingId:row.id,
            finish:request.finish,setCode:row.set,collectorNumber:String(row.collector_number)};
        }
      });
      surface.attachCollections(collections);
    }
    for(const [target,type,handler] of listeners)target.addEventListener(type,handler,true);
    const initial=mount.refresh();
    binding=await opened;
    await initial;
    if(!mount.retired()){
      // The consent port reads the legacy key only after a deliberate review.
      // Bind to the sealed document, not a later account in the same page.
      backup=createInstalledBackupPort({lifecycle:binding.lifecycle,
        storage:{getItem:key=>window.localStorage.getItem(key)},
        decodeLibrary:ports.decodeLibrary,readBundledCards:ports.readBundledCards,lookupExact:ports.lookupExact,lookupExactBatch:ports.lookupExactBatch});
      backup.mount({window,account:{syncScope:()=>mount.current()?account.syncScope():null}});
      if(binding.lifecycle.preferences&&surface.publishPreferences)
        preferencePanel=mountAccountPreferences({window,currentScope:()=>mount.current()?account.syncScope():null,
          preferences:binding.lifecycle.preferences,publish:preferences=>{if(mount.current())surface.publishPreferences(preferences);}});
      profilePanel=mountAccountProfile({window,currentScope:()=>mount.current()?account.syncScope():null,client,profile:binding.lifecycle.profile});
      await mount.refresh();
      void refreshProfile();
    }
    const writeSocialProfile=createInstalledSocialProfileWriter({currentScope,profile:binding.lifecycle.profile,
      readVerified:createVerifiedProfileReader({enabled:true,client,currentScope})});
    return {mount,lifecycle:binding.lifecycle,writeSocialProfile,close(){
      if(closed)return;
      closed=true;collections?.close();media.close();
      for(const [target,type,handler] of listeners)target.removeEventListener(type,handler,true);
      profilePanel?.close();preferencePanel?.close();backup?.close();mount.close();binding.close();
    }};
  }catch(e){
    collections?.close();media.close();
    for(const [target,type,handler] of listeners)target.removeEventListener(type,handler,true);
    profilePanel?.close();preferencePanel?.close();backup?.close();mount?.close();binding?.close();throw e;
  }
}

/* Retained device view: expose the existing explicit copy port without sealing
 * or replacing the ordinary app. Open the existing lifecycle after review,
 * or to resume a durable, previously consented account outbox entry.
 * No new guest bytes enter the cloud without ownership confirmation. */
export function connectRetainedDeviceBackup({account,client,window,isCurrent,collectionsEnabled=false,openLibrary=openInstalledShellLibrary,openOutbox=openAccountOutbox}){
  const ports=window.EvercraftAccountSyncPorts;
  if(!ports||!isCurrent())throw Error('Account library unavailable');
  const scope=account.syncScope();
  let closed=false,binding=null,opening=null,epoch=0,reviewedRaw=null,profileOpening=null,profileClose=null;
  const current=()=>{
    const latest=account.syncScope();
    return !closed&&isCurrent()&&latest?.subject===scope?.subject&&latest?.generation===scope?.generation?latest:null;
  };
  if(!current())throw Error('Account changed');
  const scopedAccount={syncScope:current};
  let collectionSurface=null,detachCollections=null;
  function closeCollections(){
    const detach=detachCollections;detachCollections=null;
    detach?.();collectionSurface?.close();collectionSurface=null;
  }
  function refreshVerifiedCollections(){
    if(collectionsEnabled!==true||!current())return closeCollections();
    try{
      if(collectionSurface?.available()){void collectionSurface.refresh();return;}
      closeCollections();
      const catalog=ports.retainedCollectionsCatalog?.();
      if(!catalog)return;
      collectionSurface=createRetainedCollectionsSurface({enabled:true,account:scopedAccount,client,
        createInventoryReader:createVerifiedInventoryReader,catalog});
      detachCollections=ports.attachRetainedCollections(collectionSurface);
    }catch{closeCollections();}
  }
  let resumeFlight=null,checkPending=true,pendingEpoch=0;
  function open(){
    if(!current())throw Error('Account changed');
    if(!opening){
      opening=Promise.resolve().then(()=>openLibrary({enabled:true,account:scopedAccount,client,window,
        document:window.document,indexedDB:window.indexedDB,profileEnabled:false,...createNativeCatalog(ports)})).then(value=>{
        if(!current()){value.close();throw Error('Account changed');}
        binding=value;return value.lifecycle;
      }).catch(error=>{opening=null;throw error;});
    }
    return opening;
  }
  // The verified admission is refreshed on normal foreground operation.
  // A prior explicit copy must survive document closure and expired mode
  // windows. No account lifecycle/network reads if the account outbox has
  // no pending consented copy, and no access here to the legacy ec5 key.
  async function pendingCopies(){
    const storage=await openOutbox(window.indexedDB);
    try{return await hasPendingGuestCopies({storage,scope,isCurrent:()=>!!current()});}
    finally{storage.close();}
  }
  function resumePendingCopies(){
    if(!current()||!checkPending)return Promise.resolve(false);
    if(resumeFlight)return resumeFlight;
    const version=pendingEpoch;
    resumeFlight=(async()=>{
      try{
        if(await pendingCopies()){
          if(!current())return false;
          const lifecycle=await open();
          if(!current())return false;
          await lifecycle.wake({localChange:true});
          if(!current())return false;
          if(await pendingCopies())return false;
        }
        if(current()&&version===pendingEpoch)checkPending=false;
        return true;
      }catch{return false;} // Retry only from the next existing verified wake.
    })().finally(()=>{resumeFlight=null;});
    return resumeFlight;
  }
  // A retained device deck library does not own the verified account profile.
  // Open the existing typed profile store only on explicit use, independent
  // of the deck-copy consent. The copy-only lifecycle above has no profile
  // writer, so both routes cannot create competing profile outboxes.
  async function profileWriter(){
    if(!current())throw Error('Account changed');
    if(!profileOpening){
      profileOpening=(async()=>{
        const storage=await openAccountProfileStore(window.indexedDB);
        const features=createAccountFeatureRuntime({currentScope:current});
        let unbind=null;
        try{
          if(!current())throw Error('Account changed');
          const sender=client.accountDeckSender({enabled:true,currentScope:current});
          if(typeof sender?.profile!=='function')throw Error('Verified account profile unavailable');
          const readVerified=createVerifiedProfileReader({enabled:true,client,currentScope:current});
          const profile=features.register({id:'profile',mode:'account',enabled:true,
            create:()=>createAccountProfileSync({enabled:true,currentScope:current,storage,readProfile:readVerified,send:sender.profile})});
          const write=createInstalledSocialProfileWriter({currentScope:current,profile,readVerified});
          unbind=bindAccountSyncLifecycle({window,document:window.document,lifecycle:{wakeAll:features.wakeAll,dispose:features.close}});
          profileClose=()=>{unbind();storage.close();};
          return write;
        }catch(error){unbind?.();features.close();storage.close();throw error;}
      })().catch(error=>{profileOpening=null;throw error;});
    }
    return profileOpening;
  }
  const publication=createRetainedCopyPublication({
    currentScope:current,
    async readCopies(verifiedScope){
      const storage=await openOutbox(window.indexedDB);
      try{return await listSyncedGuestCopies({storage,scope:verifiedScope,isCurrent:()=>!!current()});}
      finally{storage.close();}
    },
    prepareOwner:(...args)=>{
      if(!current()||typeof window.EvercraftCommunityDeckVisibility!=='function')throw Error('Public deck publishing unavailable');
      return window.EvercraftCommunityDeckVisibility(...args);
    }
  });
  const backup=createInstalledBackupPort({publication,
    lifecycle:{guestAdoption(options){
      let adoption=null;
      return {
        async prepare(selected,reviewOptions){
          const ticket=++epoch;
          reviewedRaw=window.localStorage.getItem('ec5');
          const lifecycle=await open();
          if(!current()||ticket!==epoch)throw Error('Review changed');
          adoption??=lifecycle.guestAdoption(options);
          return adoption.prepare(selected,reviewOptions);
        },
        async confirm(input){
          if(!current()||!adoption)throw Error('Review unavailable');
          // Even a lost confirmation response may follow a durable local
          // commit. Recheck only the existing scoped outbox, not guest data.
          pendingEpoch++;checkPending=true;
          try{return await adoption.confirm(input);}
          finally{if(current())void resumePendingCopies();}
        },
        cancel(){++epoch;reviewedRaw=null;adoption?.cancel();}
      };
    }},
    storage:{getItem:key=>{if(!current())throw Error('Account changed');return window.localStorage.getItem(key);}},
    decodeLibrary:ports.decodeLibrary,readBundledCards:ports.readBundledCards,lookupExact:ports.lookupExact,lookupExactBatch:ports.lookupExactBatch,
    async activate({selected,results}){
      const raw=reviewedRaw,ticket=epoch;
      const valid=()=>!!current()&&ticket===epoch&&window.localStorage.getItem('ec5')===raw;
      if(!valid()||!binding||results.length!==selected.length)return false;
      // Check the actual renderer projection, not merely a successful write.
      const snapshot=await binding.shell.snapshot();
      if(!valid()||!binding.shell.isCurrent(snapshot)||snapshot.entries.some(e=>e.state!=='deleted'&&(!e.projection||!e.editable))||
         !results.every(r=>snapshot.entries.some(e=>e.deckId===r.deckId&&e.state==='cached'&&e.editable&&e.projection)))return false;
      if(!await recordVerifiedDeviceTransfer({storage:window.localStorage,scope,raw,isCurrent:valid})||!valid())return false;
      window.location.reload();return true;
    }
  });
  backup.mount({window,account:scopedAccount});
  refreshVerifiedCollections();
  return {resumePendingCopies,refreshVerifiedCollections,async writeSocialProfile(request){
    if(!current()||request?.subject!==scope.subject||request.live?.()===false)return false;
    const write=await profileWriter();
    if(!current()||request.live?.()===false)return false;
    return write(request);
  },close(){
    if(closed)return;
    closed=true;closeCollections();profileClose?.();backup.close();binding?.close();
  }};
}


