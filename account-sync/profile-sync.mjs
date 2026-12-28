// The same durable owner-row engine as recommendation preferences, with a
// distinct typed profile dataset (not a second session, deck or identity).
import {typedAccountValueStore} from './account-value-sync.mjs';
import {validProfile,validProfileRead,validProfileReceipt,profileRevision} from './profile-contract.mjs';
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const unavailable=()=>Error('Verified account profile unavailable');
const changed=()=>Error('Profile changed; review the latest values');

export function createVerifiedProfileReader({enabled=false,client,currentScope}){
  return async function read(){
    const s=currentScope();
    if(enabled!==true||!uuid(s?.subject)||!Number.isSafeInteger(s.generation)||s.generation<0||
       typeof client?.verifiedAccountProfile!=='function')throw unavailable();
    const scope={subject:s.subject,generation:s.generation};
    const checked=await client.verifiedAccountProfile();
    if(!same(scope,currentScope())||typeof checked?.isCurrent!=='function'||!checked.isCurrent()||
       !validProfileRead(checked.data,scope.subject))throw unavailable();
    const {revision,profile}=structuredClone(checked.data.data);
    if(!same(scope,currentScope())||!checked.isCurrent())throw unavailable();
    // The exact revision and opaque live-session proof bind future edits
    // to the actual authoritative self row, not a legacy profile projection.
    return {...scope,revision,profile,isCurrent:()=>same(scope,currentScope())&&checked.isCurrent()};
  };
}


const equal=(a,b)=>!!a&&!!b&&['name','handle','bio','theme','discoverable','acceptsRequests'].every(key=>a[key]===b[key]);
const engine=typedAccountValueStore({
  field:'profile',storeName:'profiles',validValue:validProfile,
  validRead:data=>validProfileRead({subject:'profile',data},'profile'),
  validReceipt:validProfileReceipt,validRevision:profileRevision,equal,unavailable,changed,
  rejection:{status:"username_taken",key:profile=>profile.handle,error:()=>Error("Choose a different username")},
  // Explicit conflict review retains only fields deliberately changed in
  // the device draft; unrelated edits on another device stay intact.
  resolveLocal:(before,local,cloud)=>Object.fromEntries(Object.keys(cloud).map(key=>[key,local[key]===before[key]?cloud[key]:local[key]]))
});
export const openAccountProfileStore=(indexedDB,name='evercraft-account-profile-v1')=>engine.open(indexedDB,name);
export function createAccountProfileSync({readProfile,...options}){
  return engine.sync({...options,readValue:async()=>{
    const result=await readProfile();
    if(!result?.isCurrent?.())throw unavailable();
    const {subject,generation,revision,profile}=result;
    return {subject,generation,revision,profile};
  }});
}

// Existing Social controls still require a confirmed online write. When the
// account library is active, route them through the same durable CAS writer as
// Account Settings, never through the retired unversioned Social mutation.
// Require the complete previously displayed self projection to match the
// current canonical revision before issuing a mutation; an unrelated remote
// profile edit must not be overwritten by a stale Social form.
export function createInstalledSocialProfileWriter({currentScope,profile,readVerified}){
  const usernameTaken=()=>Object.assign(Error('Choose a different username'),{status:409});
  return async function write({subject,previous,desired,live=()=>true,onboarding=false}){
    const current=currentScope(),scope=current&&{...current};
    const check=()=>{
      if(!scope||scope.subject!==subject||!same(scope,currentScope())||!live())throw unavailable();
    };
    check();
    if(!validProfile(previous)||!validProfile(desired,true)||!profile)throw unavailable();
    const onlyOnboarding=value=>['name','bio','theme','acceptsRequests'].every(key=>value?.[key]===previous[key]);
    if(onboarding===true&&(previous.handle!==null||!desired.handle||!onlyOnboarding(desired)))throw changed();
    const refreshed=await profile.wake();check();
    // First-time onboarding must be able to correct a rejected username
    // without dropping another account editor's unconfirmed profile draft.
    // Revalidate the exact current server revision and permit only the original
    // onboarding fields (username and discoverability) in the pending intent.
    let rejectedCloud=null;
    if(refreshed.state==='rejected'&&onboarding===true&&previous.handle===null&&typeof readVerified==='function'){
      rejectedCloud=await readVerified();check();
      if(!same(scope,rejectedCloud)||!rejectedCloud.isCurrent()||!equal(previous,rejectedCloud.profile))throw changed();
    }else if(refreshed.state!=='checked')throw changed();
    const edit=await profile.beginEdit();
    try{
      check();
      if(!same(scope,edit))throw changed();
      if(rejectedCloud){
        if(edit.state!=='rejected'||edit.revision!==rejectedCloud.revision||!rejectedCloud.isCurrent()||!onlyOnboarding(edit.profile)||!onlyOnboarding(desired)||!desired.handle)throw changed();
        if(edit.rejectedValue===desired.handle)throw usernameTaken();
      }else{
        if(edit.state!=='cached')throw changed();
        // A previous attempt may have been applied while its response was
        // lost. The fresh canonical read is sufficient to avoid a duplicate
        // mutation when the entire desired profile is already confirmed.
        if(equal(edit.profile,desired))return true;
        if(!equal(edit.profile,previous))throw changed();
      }
      if(equal(previous,desired))return true;
      const result=await profile.save(edit.handle,desired);check();
      if(!same(scope,result))throw unavailable();
      const confirmed=await profile.wake();check();
      if(confirmed.state==='rejected')throw usernameTaken();
      if(confirmed.state!=='checked')throw changed();
      const readback=await profile.readCached();check();
      if(!same(scope,readback)||readback.state!=='cached'||!equal(readback.profile,desired))throw changed();
      return true;
    }finally{profile.cancel(edit.handle);}
  };
}
