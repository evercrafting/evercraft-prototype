// One authenticated backend receipt decides which persistence implementation
// can write. A canonical document is sealed permanently, including failures,
// sign-outs and actor switches. Emergency continuity preserves an existing
// device-only library before any canonical mount; it never admits legacy cloud writes.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const exact=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
export function createAccountReleaseAdmission({currentScope,readMode,activate,now=Date.now,notify=()=>{},deviceLibraryState=()=> 'empty'}){
  let confirmed=null,flight=null,sealed=null,binding=null,deferred=null;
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
    if(deferred&&!same(deferred.scope,current)){confirmed=null;return Promise.resolve(false);}
    if(!current){confirmed=null;return Promise.resolve(false);}
    if(flight&&same(flight.scope,current))return flight.promise;
    const scope={...current},ticket={scope};
    flight=ticket;
    const run=Promise.resolve().then(readMode).then(receipt=>{
      if(flight!==ticket||!live(scope))return false;
      const row=receipt?.data;
      if(typeof receipt?.isCurrent!=='function'||!receipt.isCurrent()||!exact(row,['subject','data'])||
         row.subject!==scope.subject||!exact(row.data,['mode'])||!['legacy','canonical','paused'].includes(row.data.mode))
        throw Error('Account storage mode unavailable');
      const mode=row.data.mode;
      confirmed={scope,mode,at:now()};
      if(deferred||mode==='legacy')return false;
      // A populated (or unreadable) original device library must not be
      // silently replaced by an account projection. This source remains
      // device-only: no canonical reads, writes or implicit adoption.
      let state='unknown';
      try{const observed=deviceLibraryState();if(['empty','present','unknown'].includes(observed))state=observed;}catch{}
      if(state!=='empty'){
        deferred={scope,state};
        notify('Device library retained. Account deck sync is temporarily unavailable on this device.');
        return false;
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
        return false;
      });
      return binding;
    }).catch(()=>{
      if(flight===ticket&&live(scope)){
        confirmed=null;
        notify('Account storage could not be verified. Saved data is unchanged; retry when connected.');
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
    if(!active||!same(scope,sealed)||!live(scope)||typeof active.writeSocialProfile!=='function')return false;
    return active.writeSocialProfile(request);
  }
  return Object.freeze({check,deviceWritable,profileWriter:()=>!deferred&&deviceWritable()?undefined:writeProfile});
}
