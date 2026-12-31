// Installed #119 route/lifetime composition. The existing protected bootstrap
// is the only caller that may enable it. No URL, user storage, global fixture
// flag, parallel event subscription, or client-supplied owner can admit it.
import {createInstalledCollectionPorts,createVerifiedCollectionConnection,createVerifiedCollectionReadPort,mountVerifiedCollectionsWorkspace} from "./collection-account-bridge.mjs";
import {mountVerifiedDeckOwnership,mountRetainedDeckOwnership} from "./collection-deck-ownership-preview.mjs";
import {createRetainedDeckCoverageReader} from "./retained-deck-coverage.mjs";
import {createRetainedDeckDocument} from "./retained-deck-document.mjs";

const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const validScope=s=>typeof s?.subject==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s.subject)&&Number.isSafeInteger(s.generation)&&s.generation>=0;

// Route lifetime consumes the actual bootstrap's existing refresh/check/
// withdraw notifications. It never registers competing global listeners.
// The two mount functions are the existing owner-scoped workspace and
// registered canonical deck ownership components, not separate inventories.
export function bindInstalledCollectionsRoutes({ports,mountCollection,mountOwnership,mountRetainedOwnership,resolveIdentity,collectionOnly=false}){
 if(typeof ports?.account?.syncScope!=="function"||typeof ports?.connect!=="function"||
    typeof mountCollection!=="function"||(!collectionOnly&&(typeof ports?.registerOwnershipControls!=="function"||
    typeof mountOwnership!=="function"||typeof resolveIdentity!=="function")))
  throw TypeError("Verified installed Collections route ports required");
 let closed=false,lease=null,active=null;
 function retire(entry=active){
  if(!entry||entry!==active)return;
  active=null;
  entry.signal.removeEventListener("abort",entry.cancel);
  entry.view?.close();
 }
 function check(){
  if(closed)return false;
  let scope=null;
  try{scope=ports.account.syncScope();}catch{}
  if(!validScope(scope)||(lease&&!same(lease,scope))){
   retire();
   // Once an owner has been admitted this controller belongs to that sealed
   // document only. A later sign-in must create a fresh installed bootstrap.
   if(lease)closed=true;
   return false;
  }
  lease??=Object.freeze({subject:scope.subject,generation:scope.generation});
  if(active&&(!active.host.isConnected||active.signal.aborted))retire();
  return true;
 }
 function open(kind,host,{signal,deckId,document}={}){
  if(!check()||!host?.isConnected||!signal||typeof signal.addEventListener!=="function"||
     typeof signal.removeEventListener!=="function"||signal.aborted)return false;
  if(kind==="retained-ownership"&&(!collectionOnly||typeof mountRetainedOwnership!=="function"||typeof document?.isVisible!=="function"||document.isVisible()!==true))return false;
  if(kind==="ownership"&&(typeof deckId!=="string"||!validScope({subject:deckId,generation:0})))return false;
  // Duplicate shell render notifications must not reset a live review.
  if(active?.kind===kind&&active.host===host&&active.signal===signal&&active.deckId===deckId&&active.document===document)return true;
  retire();
  const entry={kind,host,signal,deckId,document,view:null,cancel:null};
  entry.cancel=()=>retire(entry);
  active=entry;signal.addEventListener("abort",entry.cancel,{once:true});
  try{
   const options={account:ports.account,connect:ports.connect};
   const view=kind==="collection"?mountCollection(host,options):
    kind==="retained-ownership"?mountRetainedOwnership(host,{...options,document,signal}):
    mountOwnership(host,{...options,deckId,signal,resolveIdentity,registerOwnershipControls:ports.registerOwnershipControls});
   if(typeof view?.close!=="function"||typeof view?.refresh!=="function")throw TypeError("Invalid Collections view");
   entry.view=view;
   // A route or document may have been retired synchronously by the mount.
   if(active!==entry){view.close();return false;}
   if(!check())return false;
   if(kind==="collection"){
    // The ownership view initializes itself without reading inventory until
    // its registered native disclosure is opened. Collection initializes once.
    Promise.resolve(view.refresh()).catch(()=>{if(active===entry&&!check())retire(entry);});
   }
   return true;
  }catch{
   retire(entry);
   return false;
  }
 }
 async function refresh(){
  if(!check()||!active)return false;
  const entry=active;
  try{
   // Same-grant inventory notifications must respect existing pending
   // mutations/reviews and monotonic reads, not remount the binder.
   const result=await (entry.kind==="collection"?entry.view.refreshInventory():entry.view.refresh());
   return check()&&active===entry&&result===true;
  }catch{check();return false;}
 }
 return Object.freeze({
  available:check,
  check,
  // Only the live Collection workspace admits its own exact native
  // controls. Deck ownership uses #185's existing registration directly.
  // Shared scanner/viewer overlays still require their own exact registered
  // surface in the classic shell; never give a blanket root exception.
  allowsEvent(event){
   if(!check()||active?.kind!=="collection")return false;
   const entry=active;
   const allowed=entry.view?.allowsEvent?.(event)===true;
   return check()&&active===entry&&allowed;
  },
  mountRoute:(host,options)=>open("collection",host,options),
  mountOwnership:(host,options)=>!collectionOnly&&open("ownership",host,options),
  mountRetainedOwnership:(host,options)=>collectionOnly&&typeof mountRetainedOwnership==="function"&&open("retained-ownership",host,options),
  refresh,
  close(){closed=true;retire();}
 });
}

export function createInstalledCollectionsSurface(options={}){
 if(options?.enabled!==true)return null;
 const ports=createInstalledCollectionPorts(options);
 return bindInstalledCollectionsRoutes({ports,mountCollection:mountVerifiedCollectionsWorkspace,
  mountOwnership:mountVerifiedDeckOwnership,resolveIdentity:options.resolveIdentity});
}

// A retained device deck library is not the owner of the authenticated card
// inventory. Reuse the existing canonical inventory reader/commands and scope
// guards, without creating a canonical cloud deck document or ownership port.
// A separate classic renderer may expose its exact saved main-deck document
// for read-only coverage; the existing canonical ownership entry stays off.
// The ordinary bootstrap supplies a renewable, verified canonical-mode scope.
export function createRetainedCollectionsSurface({enabled=false,account,client,createInventoryReader,catalog}={}){
 if(enabled!==true)return null;
 if(typeof account?.syncScope!=="function"||typeof client?.accountDeckSender!=="function"||
    typeof createInventoryReader!=="function"||typeof catalog?.describeExactPrinting!=="function")
  throw TypeError("Verified retained Collections ports required");
 const lease=account.syncScope();
 if(!validScope(lease))throw Error("Verified retained account unavailable");
 const currentScope=()=>{
  const scope=account.syncScope();
  return same(scope,lease)?scope:null;
 };
 const scopedAccount=Object.freeze({syncScope:currentScope});
 const readInventory=createInventoryReader({enabled:true,client,currentScope});
 const sender=client.accountDeckSender({enabled:true,currentScope});
 const ports=Object.freeze({account:scopedAccount,connect(scope,{signal}={}){
  return createVerifiedCollectionConnection({account:scopedAccount,scope,readInventory,sender,
   describe:catalog.describeExactPrinting.bind(catalog),catalog,signal});
 }});
 const routes=bindInstalledCollectionsRoutes({ports,mountCollection:mountVerifiedCollectionsWorkspace,collectionOnly:true,
  mountRetainedOwnership:typeof catalog.resolveExactPrinting==="function"?(host,{document,signal})=>{
   const read=createVerifiedCollectionReadPort({account:scopedAccount,scope:lease,readInventory,signal});
   const reader=createRetainedDeckCoverageReader({account:scopedAccount,readInventory:read,
    readCurrentDeck:document.readCurrentDeck,isCurrentDeck:document.isCurrentDeck,lifetimeSignal:signal,
    resolveIdentity:async(request,{signal,oracleHint}={})=>{
     if(!request.printingId)return null;
     const cached=oracleHint?catalog.describeExactPrinting(request.printingId,{oracle:oracleHint}):null;
     const row=cached??await catalog.resolveExactPrinting(request.printingId,{signal});
     if(!row||row.id!==request.printingId||row.name!==request.name||
        !Array.isArray(row.games)||!row.games.includes("paper")||!Array.isArray(row.finishes)||
        request.finish!==null&&!row.finishes.includes(request.finish))return null;
     return {name:row.name,oracle:row.oracle_id,paper:true,printingId:row.id,
       finish:request.finish,setCode:row.set,collectorNumber:String(row.collector_number)};
    }});
   return mountRetainedDeckOwnership(host,{reader,document,signal});
  }:undefined});
 return Object.freeze({...routes,createRetainedDeckDocument:options=>{if(!routes.available())throw Error("Retained Collections unavailable");return createRetainedDeckDocument(options);}});
}

