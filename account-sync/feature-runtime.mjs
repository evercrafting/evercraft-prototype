// One composition root for authenticated feature lifecycles. Not an auth or
// database authority: services still use verified readers, typed codecs,
// revision-aware writers, server RLS and explicit activation. Device-only
// adapters must never claim a cloud receipt.
const same=(a,b)=>a===null&&b===null||!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const valid=s=>!!s&&typeof s.subject==='string'&&s.subject.length>0&&Number.isSafeInteger(s.generation)&&s.generation>=0;
const copy=s=>valid(s)?Object.freeze({subject:s.subject,generation:s.generation}):null;
const unavailable=()=>Error('Verified account feature scope unavailable');

export function createAccountFeatureRuntime({currentScope}){
  let closed=false;
  const entries=new Map();
  const scope=()=>closed?null:copy(currentScope());
  const capture=()=>{const s=scope();if(!s)throw unavailable();return s;};
  const assertCurrent=s=>{if(!valid(s)||!same(s,scope()))throw unavailable();};
  const context=Object.freeze({currentScope:scope,capture,assertCurrent});
  function register({id,mode,enabled,create}){
    if(closed||typeof id!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(id)||
       !['account','device'].includes(mode)||typeof create!=='function'||entries.has(id))throw Error('Invalid or duplicate account feature');
    if(enabled!==true)return null;
    const service=create(context);
    if(!service||typeof service.wake!=='function'||typeof service.dispose!=='function')throw Error('Account feature must own wake and dispose');
    entries.set(id,{id,mode,service,active:null});
    return service;
  }
  function wakeEntry(entry){
    const s=scope();
    if(closed)return Promise.resolve({id:entry.id,mode:entry.mode,state:'closed'});
    if(entry.active&&same(entry.active.scope,s))return entry.active.promise;
    const run={scope:s,promise:null};
    entry.active=run;
    // Call each registered controller independently. A failing feature cannot
    // stop the other features waking or force a retry loop.
    run.promise=Promise.resolve().then(()=>{
      if(closed||!same(s,scope()))return {state:'account-changed'};
      return entry.service.wake();
    }).then(value=>{
      if(closed||!same(s,scope()))return {id:entry.id,mode:entry.mode,state:'account-changed'};
      // Only a domain controller can confirm its own remote receipt. This
      // summary deliberately carries no account content or mutation handle.
      const state=entry.mode==='device'?'device':typeof value?.state==='string'?value.state:'unavailable';
      return {id:entry.id,mode:entry.mode,state};
    },()=>({id:entry.id,mode:entry.mode,state:closed||!same(s,scope())?'account-changed':'unavailable'})).finally(()=>{if(entry.active===run)entry.active=null;});
    return run.promise;
  }
  const wakeAll=()=>Promise.all([...entries.values()].map(wakeEntry));
  function close(){
    if(closed)return;
    closed=true;
    for(const entry of entries.values()){
      entry.active=null;
      try{entry.service.dispose();}catch{/* Keep retiring all other controllers. */}
    }
    entries.clear();
  }
  return Object.freeze({register,wakeAll,wake:id=>{
    const entry=entries.get(id);if(!entry||closed)return Promise.resolve({id,state:'unavailable'});return wakeEntry(entry);
  },close,describe:()=>[...entries.values()].map(({id,mode})=>({id,mode}))});
}
