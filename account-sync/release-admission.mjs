// One authenticated backend receipt decides which persistence implementation
// can write. A canonical document is sealed permanently, including failures,
// sign-outs and actor switches. Emergency continuity preserves an existing
// device-only library before any canonical mount; it never admits legacy cloud writes.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const exact=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
export function createAccountReleaseAdmission({currentScope,readMode,activate,retain,isTransferred=async()=>false,now=Date.now,notify=()=>{},deviceLibraryState=()=> 'empty',notifyHome=()=>{}}){
  let confirmed=null,flight=null,sealed=null,binding=null,deferred=null,retained=null;
  const closeRetained=()=>{const previous=retained;retained=null;previous?.binding?.close();};
  function retainedCurrent(scope){return !sealed&&deferred?.state==='present'&&same(deferred.scope,scope)&&live(scope)&&same(confirmed?.scope,scope)&&confirmed.mode==='canonical'&&now()-confirmed.at<60000;}
  async function checkRetained(scope){
    if(!retainedCurrent(scope)){closeRetained();return false;}
    // Foreground wake may have run before the mode receipt was renewed.
    // Resume prior consented work only *after* the fresh verified receipt.
    // The binding owns deduplication and never reads new device decks here.
    if(retained){retained.binding?.refreshVerifiedCollections?.();void retained.binding?.resumePendingCopies?.();return false;}
    if(!retain)return false;
    const ticket={binding:null};retained=ticket;
    const current=()=>retained===ticket&&retainedCurrent(scope);
    try{
      const connected=await retain(scope,current);
      if(!current()){connected?.close();return false;}
      ticket.binding=connected;
      void connected?.resumePendingCopies?.();
    }catch{if(current())notify('Device library retained. Private copy is unavailable; reopen EverCraft to try again.');}
    return false;
  }
  const live=scope=>same(scope,currentScope());
  function legacy(){return !sealed&&same(confirmed?.scope,currentScope())&&confirmed.mode==='legacy'&&now()-confirmed.at<60000;}
  function deviceWritable(){
    if(deferred)return !sealed&&deferred.state==='present'&&same(deferred.scope,currentScope())&&
      same(confirmed?.scope,currentScope())&&['canonical','paused','legacy'].includes(confirmed.mode)&&now()-confirmed.at<60000;
    return !sealed&&(!currentScope()||legacy());
  }
  function check(){
    const current=currentScope();
    if(sealed)return binding??Promise.resolve(false);
    if(deferred&&!same(deferred.scope,current)){confirmed=null;closeRetained();return Promise.resolve(false);}
    if(!current){confirmed=null;return Promise.resolve(false);}
    if(flight&&same(flight.scope,current))return flight.promise;
    const scope={...current},ticket={scope};
    flight=ticket;
    const run=Promise.resolve().then(readMode).then(async receipt=>{
      if(flight!==ticket||!live(scope))return false;
      const row=receipt?.data;
      if(typeof receipt?.isCurrent!=='function'||!receipt.isCurrent()||!exact(row,['subject','data'])||
         row.subject!==scope.subject||!exact(row.data,['mode'])||!['legacy','canonical','paused'].includes(row.data.mode))
        throw Error('Account storage mode unavailable');
      const mode=row.data.mode;
      confirmed={scope,mode,at:now()};
      if(deferred)return checkRetained(scope);
      if(mode==='legacy'){notifyHome('device');return false;}
      // A populated (or unreadable) original device library must not be
      // silently replaced by an account projection. This source remains
      // device-only: no shell mount or implicit adoption. The existing
      // private-copy settings port may open only after explicit review.
      let state='unknown';
      try{const observed=deviceLibraryState();if(['empty','present','unknown'].includes(observed))state=observed;}catch{}
      const transferred=state==='present'&&await isTransferred(scope);
      if(flight!==ticket||!live(scope)||!receipt.isCurrent())return false;
      if(state!=='empty'&&!transferred){
        deferred={scope,state};
        notify('Device library retained. Account deck sync is not active for this device library.');
        notifyHome('device');
        return checkRetained(scope);
      }
      sealed=scope;
      // Seal before an async module load or IndexedDB open can race a
      // guest save or an onboarding/profile write.
      binding=Promise.resolve().then(()=>{
        if(!live(scope))throw Error('Account changed');
        return activate(scope,()=>live(scope),mode);
      }).then(active=>{
        if(!active||!live(scope))throw Error('Account changed');
        return active;
      }).catch(()=>{
        notify('Account synchronization is unavailable. Reopen EverCraft to try again.');
        if(live(scope))notifyHome('unavailable');
        return false;
      });
      return binding;
    }).catch(()=>{
      if(flight===ticket&&live(scope)){
        confirmed=null;closeRetained();
        notify('Account storage could not be verified. Saved data is unchanged; retry when connected.');
        notifyHome('unavailable');
      }
      return false;
    }).finally(()=>{if(flight===ticket)flight=null;});
    ticket.promise=run;
    return run;
  }
  async function writeProfile(request){
    const scope=currentScope();
    if(!scope||request?.subject!==scope.subject)return false;
    const active=await check();
    if(active&&same(scope,sealed)&&live(scope)&&typeof active.writeSocialProfile==='function')
      return active.writeSocialProfile(request);
    // Retaining a device library must not block an independent account profile
    // save. Only the current verified canonical receipt can use this port;
    // never activate the deck shell or fall back to the legacy mutation.
    const ticket=retained;
    if(!retainedCurrent(scope)||typeof ticket?.binding?.writeSocialProfile!=='function')return false;
    const current=()=>retained===ticket&&retainedCurrent(scope)&&(!request.live||request.live());
    if(!current())return false;
    const saved=await ticket.binding.writeSocialProfile({...request,live:current});
    return current()&&saved===true;
  }
  return Object.freeze({check,deviceWritable,profileWriter:()=>!deferred&&deviceWritable()?undefined:writeProfile});
}


// Read candidate capabilities only from the real admitted community receipt,
// under the same verified canonical account generation. Absent, retired or
// failed admission leaves the existing account shell operational and closed.
// Local fence only for an admission read started before the profile read has
// verified the account. It is never an account identity: the broker binds the
// receipt to the authenticated session.
const earlyAdmissionScope=Object.freeze({state:'member',subject:'00000000-0000-4000-8000-000000000000',generation:0});
export async function readAnalyzedPublicationCapabilities({account,client,isCurrent,signal,earlySession=false}={}){
  const disabled=Object.freeze({analyzedPublicationEnabled:false,creationVisibilityEnabled:false});
  try{
    const initial=account?.syncScope?.();
    const context=()=>{
      const current=account?.syncScope?.();
      return !signal?.aborted&&isCurrent?.()===true&&initial&&current&&initial.subject===current.subject&&initial.generation===current.generation?
        {state:'member',subject:current.subject,generation:current.generation}:null;
    };
    // An early read starts before the profile read has verified the account.
    // The broker still authenticates the stored session and binds the receipt
    // to its own actor; the admission result is only consumed later, under the
    // verified scope and the caller's own isCurrent fence.
    const early=earlySession===true&&!initial;
    const requestContext=early?()=>signal?.aborted?null:earlyAdmissionScope:context;
    if(!(early||context())||typeof client?.communityDeckClient!=='function')return disabled;
    const community=await client.communityDeckClient({enabled:true,currentContext:requestContext});
    if(!(early||context()))return disabled;
    const receipt=await community.admission({signal});
    if(!(early||context())||receipt?.status!=='admitted'||typeof receipt.generation!=='string'||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(receipt.generation)||
      typeof receipt.policyVersion!=='string'||!receipt.policyVersion.trim()||
      !exact(receipt.capabilities,['analyzedPublication','disclosedCreation'])||
      receipt.capabilities.analyzedPublication!==true||typeof receipt.capabilities.disclosedCreation!=='boolean')return disabled;
    return Object.freeze({analyzedPublicationEnabled:true,creationVisibilityEnabled:receipt.capabilities.disclosedCreation===true});
  }catch{return disabled;}
}

