import {mountGrimoireWishlist} from "./grimoire-wishlist.mjs";
import {openViewerWishSession} from "./wishlist-viewer.mjs";
// Installed #119 route/lifetime composition. The existing protected bootstrap
// is the only caller that may enable it. No URL, user storage, global fixture
// flag, parallel event subscription, or client-supplied owner can admit it.
import {createInstalledCollectionPorts,createVerifiedCollectionConnection,mountVerifiedCollectionsWorkspace} from "./collection-account-bridge.mjs";
import {mountVerifiedDeckOwnership} from "./collection-deck-ownership-preview.mjs";

const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const validScope=s=>typeof s?.subject==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s.subject)&&Number.isSafeInteger(s.generation)&&s.generation>=0;

// Route lifetime consumes the actual bootstrap's existing refresh/check/
// withdraw notifications. It never registers competing global listeners.
// The two mount functions are the existing owner-scoped workspace and
// registered canonical deck ownership components, not separate inventories.
export function bindInstalledCollectionsRoutes({ports,mountCollection,mountOwnership,resolveIdentity,wishlist,collectionOnly=false}){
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
 function open(kind,host,{signal,deckId}={}){
  if(!check()||!host?.isConnected||!signal||typeof signal.addEventListener!=="function"||
     typeof signal.removeEventListener!=="function"||signal.aborted)return false;
  if(kind==="ownership"&&(typeof deckId!=="string"||!validScope({subject:deckId,generation:0})))return false;
  // Duplicate shell render notifications must not reset a live review.
  if(active?.kind===kind&&active.host===host&&active.signal===signal&&active.deckId===deckId)return true;
  retire();
  const entry={kind,host,signal,deckId,view:null,cancel:null};
  entry.cancel=()=>retire(entry);
  active=entry;signal.addEventListener("abort",entry.cancel,{once:true});
  try{
   const options={account:ports.account,connect:ports.connect};
   const view=kind==="collection"?mountCollection(host,options):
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
  openViewerWishSession(selection,current,signal){
   if(!wishlist||!check())return null;
   return openViewerWishSession({...wishlist,account:ports.account},selection,()=>check()&&current(),signal);
  },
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
  refresh,
  close(){closed=true;retire();}
 });
}

export function createInstalledCollectionsSurface(options={}){
 if(options?.enabled!==true)return null;
 const ports=createInstalledCollectionPorts(options);
 return bindInstalledCollectionsRoutes({ports,wishlist:{client:options.client,catalog:options.catalog},mountCollection:(host,view)=>mountVerifiedCollectionsWorkspace(host,{...view,wishlist:{mount:mountGrimoireWishlist,account:view.account,client:options.client,catalog:options.catalog}}),
  mountOwnership:mountVerifiedDeckOwnership,resolveIdentity:options.resolveIdentity});
}

// A retained device deck library is not the owner of the authenticated card
// inventory. Reuse the existing canonical inventory reader/commands and scope
// guards, without creating a deck document, canonical-deck or ownership port.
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
 return bindInstalledCollectionsRoutes({ports,wishlist:{client,catalog},mountCollection:(host,view)=>mountVerifiedCollectionsWorkspace(host,{...view,wishlist:{mount:mountGrimoireWishlist,account:view.account,client,catalog}}),collectionOnly:true});
}
