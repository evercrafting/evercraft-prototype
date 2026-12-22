// Read-only deckbuilding projection. Consumes one already-verified owner's
// current inventory and the existing #185 canonical deck card row shape.
// Do not persist the result, add cards to inventory, or allocate physical
// copies to decks. A saved virtual deck is not an ownership record.
import {collectionOwnership} from "./collection-store.mjs";
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const validFinish=x=>["nonfoil","foil","etched"].includes(x);
const boards=["main","side","maybe"];
const failure=()=>Object.assign(Error("Invalid canonical deck coverage input"),{code:"invalid-deck-coverage"});
const countStatus=(quantity,required,complete)=>{
 const missing=complete?Math.max(0,required-quantity):quantity>=required?0:null;
 return Object.freeze({owned:quantity,required,missing,complete,status:missing===0?"covered":missing===null?"unknown":quantity>0?"partial":"missing"});
};
const nullableText=x=>x===null||typeof x==="string";
function publicIdentity(row){
 if(!row||!boards.includes(row.board)||!Number.isSafeInteger(row.qty)||row.qty<1||row.qty>999999999||
    typeof row.name!=="string"||!row.name.trim()||row.name.length>300||
    ![row.printing_id,row.finish,row.set_code,row.collector_number].every(nullableText))throw failure();
 // Only public card identity leaves the deck projection. No deck ID, owner,
 // tags, notes, quantity, role/analysis or any private collection metadata.
 return Object.freeze({name:row.name,printingId:row.printing_id,finish:row.finish,setCode:row.set_code,collectorNumber:row.collector_number});
}
function verifiedIdentity(request,response){
 if(!response||response.name!==request.name||!uuid(response.oracle)||response.paper!==true)return null;
 // A legacy partial selection remains partial; do not invent an exact print
 // ID, silently replace a chosen print or claim a different finish.
 if(request.printingId!==null&&(!uuid(request.printingId)||response.printingId!==request.printingId))return null;
 if(request.setCode!==null&&response.setCode!==request.setCode)return null;
 if(request.collectorNumber!==null&&response.collectorNumber!==request.collectorNumber)return null;
 if(request.finish!==null&&(!validFinish(request.finish)||response.finish!==request.finish))return null;
 const coordinate=(value,max)=>typeof value==="string"&&value.length<=max?value:null;
 return {oracle:response.oracle,name:response.name,exact:uuid(request.printingId)&&validFinish(request.finish)
    ?{printing:request.printingId,finish:request.finish,name:response.name,
      set:coordinate(response.setCode,16),collector:coordinate(response.collectorNumber,64)}:null};
}
function increment(map,key,identity,quantity){
 const old=map.get(key);
 if(old){old.required+=quantity;return;}
 map.set(key,{...identity,required:quantity});
}
// resolveIdentity is the existing verified public catalog port; it must
// return {name,oracle,paper,printingId,finish,setCode,collectorNumber} or null.
// A provider/identity miss is unknown; never guess from a name or deck slug.
// Only one explicitly selected board is counted, so a maybe-board does not
// create artificial demand on the actual deck. Commander rows are already
// quantities in main and must not be counted a second time.
export async function collectionDeckCoverage(inventory,deckRows,resolveIdentity,{board="main",assertCurrent=()=>{}}={}){
 if(!Array.isArray(inventory)||!Array.isArray(deckRows)||deckRows.length>500||!boards.includes(board)||
   typeof resolveIdentity!=="function"||typeof assertCurrent!=="function")throw failure();
 assertCurrent();
 const index=collectionOwnership(inventory), canonical=new Map(),exact=new Map(),cache=new Map();
 let total=0,unknownCopies=0,exactUnknownCopies=0;
 for(const row of deckRows){
  const request=publicIdentity(row);
  if(row.board!==board)continue;
  total+=row.qty;
  const key=JSON.stringify(request);
  if(!cache.has(key)){
   assertCurrent();
   let result;
   try{result=await resolveIdentity(request)}catch{result=null;}
   assertCurrent(); // scope revocation is not a catalog miss
   cache.set(key,verifiedIdentity(request,result));
  }
  const identity=cache.get(key);
  if(!identity){unknownCopies+=row.qty;exactUnknownCopies+=row.qty;continue;}
  increment(canonical,identity.oracle,{oracle:identity.oracle,name:identity.name},row.qty);
  if(identity.exact){
   const {printing,finish}=identity.exact;
   increment(exact,printing+":"+finish,identity.exact,row.qty);
  }else exactUnknownCopies+=row.qty;
 }
 assertCurrent();
 const canonicalRows=[...canonical.values()].map(({oracle,name,required})=>{
  const owned=index.canonicalOwned(oracle);
  return Object.freeze({oracle,name,...countStatus(owned.quantity,required,owned.complete)});
 });
 const exactRows=[...exact.values()].map(({printing,finish,name,set,collector,required})=>Object.freeze({
  printing,finish,name,set,collector,...countStatus(index.exactOwned(printing,finish),required,true)
 }));
 // Do not display a total missing count when any demand or relevant
 // ownership is unknown. Verified lower bounds remain usable as such.
 const totals=(rows,unresolved)=>Object.freeze({
  required:total,
  verifiedCovered:rows.reduce((n,row)=>n+Math.min(row.required,row.owned),0),
  verifiedMissing:rows.reduce((n,row)=>n+(row.missing??0),0),
  unknownDemand:unresolved+rows.reduce((n,row)=>n+(row.missing===null?Math.max(0,row.required-row.owned):0),0),
  complete:unresolved===0&&rows.every(row=>row.missing!==null)
 });
 return Object.freeze({board,canonical:Object.freeze(canonicalRows),exact:Object.freeze(exactRows),
  unresolvedCardDemand:unknownCopies,unresolvedPrintingDemand:exactUnknownCopies,
  cardCoverage:totals(canonicalRows,unknownCopies),printingCoverage:totals(exactRows,exactUnknownCopies)});
}
// A useful filter for the same verified projection. Unknown is separate from
// missing, and "owned" means a known positive copy count, not deck membership.
export function matchesOwnershipFilter(coverage,filter){
 if(!coverage||!["all","owned","covered","missing","unknown"].includes(filter))throw failure();
 return filter==="all"||filter==="owned"&&coverage.owned>0||filter==="covered"&&coverage.missing===0||
  filter==="missing"&&coverage.missing!==null&&coverage.missing>0||filter==="unknown"&&coverage.missing===null;
}
