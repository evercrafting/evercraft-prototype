// Private, account-scoped Wish List. Deliberately independent of physical
// inventory, local decks, public Discovery and the card viewer. No local
// persistence, optimistic success, or fallback to an unverified account.
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const version=x=>Number.isSafeInteger(x)&&x>=0;
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const validScope=x=>uuid(x?.subject)&&version(x.generation);
const fail=(code="wishlist-unavailable")=>Object.assign(Error("Wish List unavailable"),{code});
export const WISHLIST_LIMIT=1000;
export function validWishTarget(t){
 return exact(t,["oracle","printing","finish"])&&uuid(t.oracle)&&
   (t.printing===null?t.finish===null:uuid(t.printing)&&["nonfoil","foil","etched"].includes(t.finish));
}
export function wishTargetKey(t){
 if(!validWishTarget(t))throw fail("invalid-wishlist-target");
 return JSON.stringify([t.oracle,t.printing,t.finish]);
}
export function validateWishSnapshot(data){
 if(!exact(data,["version","items"])||!version(data.version)||!Array.isArray(data.items)||
   data.items.length>WISHLIST_LIMIT||data.version===0&&data.items.length)throw fail();
 const seen=new Set(),items=[];
 for(const item of data.items){
  const key=wishTargetKey(item);
  if(seen.has(key))throw fail();seen.add(key);
  items.push(Object.freeze({oracle:item.oracle,printing:item.printing,finish:item.finish}));
 }
 return Object.freeze({version:data.version,items:Object.freeze(items)});
}
// UI chooses whether it wants any printing or the exact paper finishing.
// It must first resolve the public card identity. A name or default art is
// never enough to claim an exact printing. Broker MUST independently verify
// the catalog target before accepting an add; this is not authorization.
const validWitness=w=>exact(w,["printing","finish"])&&uuid(w.printing)&&["nonfoil","foil","etched"].includes(w.finish);
export function prepareWishMutation({mutationId,baseVersion,target,saved,witness=null}){
 if(!uuid(mutationId)||!version(baseVersion)||!validWishTarget(target)||typeof saved!=="boolean"||
    (saved&&target.printing===null?!validWitness(witness):witness!==null))throw fail("invalid-wishlist-mutation");
 // Any-printing intent still needs an actual paper printing as evidence of
 // the oracle's identity. The witness is never stored as the desired print.
 return Object.freeze({mutationId,baseVersion,target:Object.freeze({...target}),saved,
   witness:witness===null?null:Object.freeze({...witness})});
}
export function createWishlistAccount({account,client,signal:lifetime}={}){
 if(typeof account?.syncScope!=="function"||typeof client?.action!=="function")throw TypeError("Verified Wish List ports required");
 const initial=account.syncScope();
 if(!validScope(initial))throw fail();
 const scope=Object.freeze({subject:initial.subject,generation:initial.generation});
 let closed=false,floor=0;
 function check(signal){
  let now;try{now=account.syncScope();}catch{}
  if(closed||lifetime?.aborted||signal?.aborted||!same(scope,now))throw fail("wishlist-account-changed");
 }
 async function action(name,body,signal){
  check(signal);
  let response;
  try{response=await client.action(name,body);}catch(error){check(signal);throw error;}
  check(signal);
  if(!exact(response,["subject","data"])||response.subject!==scope.subject)throw fail();
  return response.data;
 }
 return Object.freeze({
  async read({signal}={}){
   const result=validateWishSnapshot(await action("accountDecks.wishlistRead",{},signal));
   check(signal);
   if(result.version<floor)throw fail("wishlist-stale-read");
   floor=result.version;return result;
  },
  async apply(command,{signal}={}){
   // Keep the identical mutation UUID and payload for ambiguous retries;
   // conflict is explicit and requires a fresh read and explicit intention.
   if(!exact(command,["mutationId","baseVersion","target","saved","witness"]))throw fail("invalid-wishlist-mutation");
   const op=prepareWishMutation(command);
   const receipt=await action("accountDecks.wishlistMutate",op,signal);
   if(!exact(receipt,["mutationId","status","version"])||receipt.mutationId!==op.mutationId||
     !version(receipt.version)||!(receipt.status==="applied"&&receipt.version===op.baseVersion+1||
       receipt.status==="conflict"&&receipt.version!==op.baseVersion))throw fail("wishlist-invalid-receipt");
   check(signal);floor=Math.max(floor,receipt.version);
   return Object.freeze({...receipt});
  },
  close(){closed=true;}
 });
}
