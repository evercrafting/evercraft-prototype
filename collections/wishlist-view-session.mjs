// Dormant UI session for the existing private Wish List port. No route, DOM,
// catalog fetch, account capability or service is enabled by this module.
import {prepareWishMutation,validWishTarget,validateWishSnapshot,wishTargetKey} from "./wishlist-account.mjs";
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const version=x=>Number.isSafeInteger(x)&&x>=0;
const scopeValid=x=>typeof x?.subject==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x.subject)&&version(x.generation);
const keys=x=>new Set(x.items.map(wishTargetKey));
const empty=()=>Object.freeze({status:"unavailable",version:null,items:Object.freeze([]),canRetry:false});
function unavailable(){return Object.assign(Error("Wish List unavailable"),{code:"wishlist-unavailable"});}

// Never treat a card name, a guessed foil state, alternate art or a digital
// record as a paper printing. The broker independently verifies this witness.
export function wishChoicesForPaperPrinting(row,finish){
 if(!row||!Array.isArray(row.games)||!row.games.includes("paper")||
  !Array.isArray(row.finishes)||!row.finishes.includes(finish))return null;
 const exact={oracle:row.oracle_id,printing:row.id,finish};
 if(!validWishTarget(exact))return null;
 return Object.freeze({
  any:Object.freeze({target:Object.freeze({oracle:exact.oracle,printing:null,finish:null}),witness:Object.freeze({printing:exact.printing,finish})}),
  exact:Object.freeze({target:Object.freeze(exact),witness:null})
 });
}
export function createWishlistViewSession({account,port,newMutationId,signal:lifetime,onChange=()=>{}}){
 if(typeof account?.syncScope!=="function"||typeof port?.read!=="function"||typeof port?.apply!=="function"||
  typeof port?.close!=="function"||typeof newMutationId!=="function"||typeof onChange!=="function"||
  !lifetime||typeof lifetime.addEventListener!=="function"||lifetime.aborted)throw unavailable();
 const source=account.syncScope();
 if(!scopeValid(source))throw unavailable();
 const scope=Object.freeze({subject:source.subject,generation:source.generation});
 let closed=false,state=empty(),snapshot=null,command=null,inFlight=false,readJob=null,floor=0;
 const emit=()=>{try{onChange(state)}catch{}};
 function retire(){
  if(closed)return;closed=true;snapshot=null;command=null;inFlight=false;
  readJob?.abort();readJob=null;state=empty();
  lifetime.removeEventListener("abort",retire);
  try{port.close()}catch{}
  emit();
 }
 function guard(){
  let now=null;try{now=account.syncScope()}catch{}
  if(closed||lifetime.aborted||!same(scope,now)){retire();return false}
  return true;
 }
 function set(status){
  if(!guard())return false;
  state=Object.freeze({status,version:snapshot?.version??null,items:snapshot?.items??Object.freeze([]),
   canRetry:status==="retry-needed"&&command!==null});emit();return guard();
 }
 lifetime.addEventListener("abort",retire,{once:true});
 async function read(status="ready"){
  if(!guard())return false;
  readJob?.abort();
  const job=new AbortController();readJob=job;
  if(!set("loading"))return false;
  if(!guard()||readJob!==job||job.signal.aborted)return false;
  try{
   const result=validateWishSnapshot(await port.read({signal:job.signal}));
   if(!guard()||readJob!==job||job.signal.aborted)return false;
   if(result.version<floor)throw unavailable();
   floor=result.version;snapshot=result;return set(status);
  }catch{
   if(!guard()||readJob!==job||job.signal.aborted)return false;
   set("refresh-needed");return false;
  }finally{if(readJob===job)readJob=null}
 }
 async function refresh(){
  if(!guard()||inFlight||command)return false;
  return read();
 }
 async function send(){
  if(!guard()||!command||inFlight)return false;
  const op=command;inFlight=true;
  if(!set("saving")){inFlight=false;return false}
  try{
   if(!guard()||command!==op)return false;
   const receipt=await port.apply(op,{signal:lifetime});
   if(!guard()||command!==op)return false;
   if(!receipt||receipt.mutationId!==op.mutationId||!version(receipt.version)||
      !(receipt.status==="applied"&&receipt.version===op.baseVersion+1||
        receipt.status==="conflict"&&receipt.version!==op.baseVersion))throw unavailable();
   floor=Math.max(floor,receipt.version);command=null;
   // A receipt does not replace an authoritative list. Conflicts require
   // explicit renewed intention, never an automatic second write.
   const refreshed=await read(receipt.status==="conflict"?"conflict":"ready");
   return receipt.status==="applied"&&refreshed;
  }catch{
   if(!guard()||command!==op)return false;
   // A transport failure may have committed: retain the same immutable
   // command, and let an explicit retry obtain/replay the receipt.
   set("retry-needed");return false;
  }finally{inFlight=false}
 }
 function change({target,witness=null,saved}={}){
  if(!guard()||inFlight||readJob||command||!snapshot||!["ready","conflict"].includes(state.status))return Promise.resolve(false);
  if(!validWishTarget(target)||typeof saved!=="boolean")throw unavailable();
  if(keys(snapshot).has(wishTargetKey(target))===saved)return Promise.resolve(true);
  command=prepareWishMutation({mutationId:newMutationId(),baseVersion:snapshot.version,target,saved,witness:saved?witness:null});
  return send();
 }
 return Object.freeze({snapshot(){guard();return state},refresh,change,
  retry(){if(!guard()||state.status!=="retry-needed")return Promise.resolve(false);return send()},
  close:retire});
}
