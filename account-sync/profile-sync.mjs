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
