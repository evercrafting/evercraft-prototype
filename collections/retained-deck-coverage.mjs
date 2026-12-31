// Read-only coverage for the signed-in user's currently visible retained
// device deck. A retained deck is NOT an account deck: never manufacture a
// cloud revision, adopt it, publish it, or mutate it to count ownership.
import {collectionDeckCoverage} from "./collection-deck-coverage.mjs";
const changed=()=>Object.assign(Error("Retained deck document changed"),{code:"collection-deck-changed"});
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const validScope=x=>typeof x?.subject==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x.subject)&&Number.isSafeInteger(x.generation)&&x.generation>=0;
// readInventory is the existing verified scoped Collections read port,
// including envelope, validation and version floor. readCurrentDeck and
// isCurrentDeck are trusted renderer ports for the exact visible document,
// not a caller-supplied localStorage deck ID or arbitrary user rows.
// The renderer must replace the opaque token on any edit/reopen/route change.
export function createRetainedDeckCoverageReader({account,readInventory,readCurrentDeck,isCurrentDeck,resolveIdentity,lifetimeSignal}={}){
 if(typeof account?.syncScope!=="function"||[readInventory,readCurrentDeck,isCurrentDeck,resolveIdentity].some(x=>typeof x!=="function"))
  throw TypeError("Verified retained deck coverage ports required");
 const initial=account.syncScope();
 if(!validScope(initial))throw changed();
 const scope=Object.freeze({subject:initial.subject,generation:initial.generation});
 let closed=false,floor=0;
 function checkAccount(signal){
  let active;try{active=account.syncScope();}catch{}
  if(closed||signal?.aborted||lifetimeSignal?.aborted||!same(scope,active))throw changed();
 }
 return Object.freeze({
  async read({board="main",signal}={}){
   checkAccount(signal);
   const deck=readCurrentDeck();
   if(deck===null)return null;
   if(!deck||!deck.documentToken||typeof deck.documentToken!=="object"||Array.isArray(deck.documentToken)||
      !Array.isArray(deck.rows)||deck.rows.length>500)throw changed();
   const token=deck.documentToken;
   // Preserve only the canonical row contract; no private notes, account,
   // list names or deck metadata are passed to a public catalog resolver.
   const identityKey=(name,printing,finish,set,collector)=>JSON.stringify([name,printing,finish,set,collector]);
   const hints=new Map();
   for(const row of deck.rows){
    if(row?.oracleHint==null)continue;
    const key=identityKey(row.name,row.printing_id,row.finish,row.set_code,row.collector_number);
    const set=hints.get(key)??new Set();set.add(row.oracleHint);hints.set(key,set);
   }
   const rows=deck.rows.map(row=>Object.freeze({board:row?.board,qty:row?.qty,name:row?.name,
     printing_id:row?.printing_id,finish:row?.finish,set_code:row?.set_code,collector_number:row?.collector_number}));
   let inventoryVersion;
   function assertCurrent(){
    checkAccount(signal);
    if(isCurrentDeck(token)!==true||inventoryVersion!==undefined&&inventoryVersion<floor)throw changed();
   }
   assertCurrent();
   const snapshot=await readInventory({signal});
   assertCurrent();
   if(!snapshot||!Number.isSafeInteger(snapshot.version)||snapshot.version<0||!Array.isArray(snapshot.cards)||
      snapshot.version<floor||snapshot.version===0&&snapshot.cards.length)throw changed();
   inventoryVersion=snapshot.version;floor=inventoryVersion;
   const result=await collectionDeckCoverage(snapshot.cards,rows,async request=>{
    const candidates=hints.get(identityKey(request.name,request.printingId,request.finish,request.setCode,request.collectorNumber));
    if(candidates&&candidates.size!==1)return null;
    const oracleHint=candidates?.values().next().value;
    const result=await resolveIdentity(request,{signal,oracleHint});
    return !oracleHint||result?.oracle===oracleHint?result:null;
   },{board,assertCurrent});
   assertCurrent();return result;
  },
  // Existing inventory notification can advance this floor while an identity
  // lookup is pending; never produce coverage from a known stale snapshot.
  observeInventoryVersion(version){
   checkAccount();
   if(!Number.isSafeInteger(version)||version<0)throw changed();
   floor=Math.max(floor,version);
  },
  close(){closed=true;}
 });
}

