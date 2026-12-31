// Private, read-only deck editor extension. The real account adapter must
// expose the approved #185 current-owner canonical deck document and its
// revision fence on the same connection as the owner inventory. No legacy
// deck membership, client owner parameter, second storage or writes.
import {createCollectionsScopeBridge} from "./collection-account-bridge.mjs";
import {matchesOwnershipFilter} from "./collection-deck-coverage.mjs";

export function mountVerifiedDeckOwnership(host,{account,connect,deckId,resolveIdentity,signal,registerOwnershipControls}){
 if(signal?.aborted)return Object.freeze({refresh:async()=>false,close(){}});
 if(typeof resolveIdentity!=="function")throw TypeError("Verified public identity resolver required");
 return mountDeckOwnershipView(host,{deckId,signal,registerOwnershipControls,createBridge(workspace){
  const bridge=createCollectionsScopeBridge({account,workspace,connect});
  return {refresh:bridge.refresh,read:options=>bridge.readCanonicalDeckCoverage(deckId,resolveIdentity,options),close:bridge.close};
 }});
}
// Classic retained device deck has only the main board. This explicit view
// cannot obtain the canonical deck port or register canonical shell controls.
export function mountRetainedDeckOwnership(host,{reader,document,signal}){
 if(typeof reader?.read!=="function"||typeof reader?.close!=="function"||typeof document?.isVisible!=="function")
  throw TypeError("Verified retained document required");
 return mountDeckOwnershipView(host,{signal,boards:[["main","Main deck"]],createBridge(workspace){
  let closed=false;
  const current=()=>!closed&&!signal?.aborted&&document.isVisible();
  return {
   async refresh(){const active=current();workspace.replaceSession(active?{}:null,{state:"unavailable"});return active;},
   async read(options){if(!current())return null;return reader.read(options);},
   close(){if(closed)return;closed=true;reader.close();workspace.close();}
  };
 }});
}
function mountDeckOwnershipView(host,{deckId,signal,registerOwnershipControls,createBridge,boards=[["main","Main deck"],["side","Sideboard"],["maybe","Maybeboard"]]}){
 if(signal?.aborted)return Object.freeze({refresh:async()=>false,close(){}});
 const doc=host.ownerDocument;
 const add=(parent,tag,text)=>{const element=doc.createElement(tag);if(text!==undefined)element.textContent=text;return parent.appendChild(element);};
 const details=add(host,"details");details.className="collection-deck-ownership";
 const summary=add(details,"summary","Collection ownership");
 const body=add(details,"div");body.className="collection-deck-ownership-body";
 let closed=false,connection=false,epoch=0,refreshEpoch=0,controller=null,coverage=null,board="main",mode="canonical",filter="all";
 // Only the real shared shell may authorize its exact currently visible
 // native read-only controls. The unregistered path is for isolated previews
 // only; no production shell should mount without its verified port.
 const protectedControls=typeof registerOwnershipControls==="function";
 let revoke=null,observer=null;
 if(protectedControls){host.dataset.accountOwnershipHost="";summary.dataset.accountOwnershipControl="disclosure";host.hidden=true;}
 const current=()=>!closed&&!signal?.aborted&&host.isConnected&&(!protectedControls||!!revoke&&!host.hidden);
 function register(extra=[]){
  if(!protectedControls)return true;
  if(closed||signal?.aborted||!host.isConnected)return false;
  let next=null;
  try{next=registerOwnershipControls({deckId,host,controls:[summary,...extra]});}catch{}
  if(typeof next!=="function"){
   revoke?.();revoke=null;host.hidden=true;
   return false;
  }
  // Existing registration is atomically replaced by the shared shell.
  // Do not reuse an old document authorization or unhide an unauthorized host.
  revoke=next;return !host.hidden;
 }
 function invalidate(message){
  epoch++;controller?.abort();controller=null;coverage=null;
  body.replaceChildren();if(message){const status=add(body,"p",message);status.setAttribute("role","status");}
  return closed?false:register();
 }
 const workspace={
  replaceSession(api,{state="signed-out"}={}){
   connection=!!api;
   if(!api){board="main";mode="canonical";filter="all";}
   // The bridge calls this synchronously on scope retirement, before
   // awaiting the new account. The prior owner's data is removed immediately.
   invalidate(details.open?(api||state==="checking"?"Checking collection ownership…":state==="unavailable"?"Collection ownership unavailable.":"Sign in to check collection ownership."):"");
  },
  close(){invalidate();details.remove();}
 };
 const bridge=createBridge(workspace);
 function select(parent,label,options,value,onChange,role){
  // Native closed selects must have a stable accessible label. Nesting
  // selectable option text inside the label can concatenate every option
  // into its name in Chromium and WebKit.
  const field=add(parent,"div");field.className="collection-deck-ownership-field";
  const title=add(field,"label",label),control=add(field,"select");
  if(protectedControls)control.dataset.accountOwnershipControl=role;
  control.id="collection-deck-control-"+crypto.randomUUID();title.htmlFor=control.id;
  for(const [key,name] of options){const option=add(control,"option",name);option.value=key;}
  control.value=value;control.addEventListener("change",()=>onChange(control.value));
  return control;
 }
 function render({focusBoard=false}={}){
  if(!current()||!details.open||!coverage)return;
  body.replaceChildren();
  const label=add(body,"p");label.setAttribute("role","status");
  const noCards=add(body,"p","No cards on this board.");
  const controls=add(body,"div");controls.className="collection-deck-ownership-controls";
  const boardControl=boards.length>1?select(controls,"Board",boards,board,value=>{board=value;void load({focusBoard:true});},"board"):null;
  const matchControl=select(controls,"Ownership match",[["canonical","Any printing"],["exact","Exact printing & finish"]],mode,value=>{mode=value;draw();},"match");
  const filterControl=select(controls,"Show",[["all","All cards"],["owned","Owned"],["covered","Fully covered"],["missing","Confirmed missing"],["unknown","Unverified"]],filter,value=>{filter=value;draw();},"filter");
  const retry=add(controls,"button","Refresh ownership");retry.type="button";retry.addEventListener("click",()=>void refresh());
  if(protectedControls)retry.dataset.accountOwnershipControl="refresh";
  const rows=add(body,"ul");rows.setAttribute("aria-label","Deck collection coverage");
  const noMatch=add(body,"p","No matching cards.");
  add(body,"p","Deck edits do not allocate or consume physical copies.").className="collection-deck-ownership-note";
  const number=n=>n.toLocaleString("en-US");
  function draw(){
   if(!current()||!details.open||!coverage||!rows.isConnected)return;
   const exact=mode==="exact",totals=exact?coverage.printingCoverage:coverage.cardCoverage;
   label.textContent=totals.verifiedCovered+" of "+totals.required+" needed copies covered · "+totals.verifiedMissing+" confirmed missing"+(totals.unknownDemand?" · "+totals.unknownDemand+" unverified":"");
   noCards.hidden=!!totals.required;
   rows.replaceChildren();
   for(const row of (exact?coverage.exact:coverage.canonical)){
    if(!matchesOwnershipFilter(row,filter))continue;
    const item=add(rows,"li");
    const coordinates=exact?[row.set?.toUpperCase(),row.collector?"#"+row.collector:null,row.finish].filter(Boolean).join(" · "):"";
    add(item,"strong",row.name+(coordinates?" · "+coordinates:""));
    const owned=(row.complete?"":"At least ")+number(row.owned)+" owned";
    const missing=row.missing===null?"shortage unverified":row.missing===0?"covered":number(row.missing)+" missing";
    add(item,"p",number(row.required)+" needed · "+owned+" · "+missing);
   }
   const unknown=exact?coverage.unresolvedPrintingDemand:coverage.unresolvedCardDemand;
   if(unknown&&(filter==="all"||filter==="unknown")){
    const item=add(rows,"li");add(item,"strong",number(unknown)+" needed copies with unverified "+(exact?"printing or finish":"card identity"));
    add(item,"p","Ownership cannot be determined.");
   }
   noMatch.hidden=!!rows.children.length||!totals.required;
  }
  // Native filter and match controls are not replaced during local filtering:
  // their accessible names, focus and open selection state remain stable.
  // Re-register the actual new refs when the controls are rebuilt; the old
  // refs cannot authorize detached controls. Refusal clears the private rows.
  if(!register([boardControl,matchControl,filterControl,retry].filter(Boolean))){close();return false;}
  draw();if(focusBoard&&boardControl)boardControl.focus({preventScroll:true});return true;
 }
 async function load({focusBoard=false}={}){
  if(!current()||!details.open||!connection)return false;
  if(!invalidate("Checking collection ownership…"))return false;
  const token=epoch,captured=controller=new AbortController(),selectedBoard=board;
  const valid=()=>current()&&details.open&&epoch===token&&!captured.signal.aborted;
  try{
   const result=await bridge.read({board:selectedBoard,signal:captured.signal});
   if(!valid())return false;
   if(!result){invalidate("Collection ownership unavailable for this deck.");return false;}
   coverage=result;return render({focusBoard})===true;
  }catch{
   if(valid())invalidate("Collection ownership changed or is unavailable. Close and reopen to check again.");
   return false;
  }finally{if(controller===captured)controller=null;}
 }
 async function refresh(){
  if(!current())return false;
  const token=++refreshEpoch;
  // Refresh can also be called on a same-owner document or inventory change.
  // Drop old results first rather than presenting stale quantity during a read.
  if(connection&&!invalidate(details.open?"Checking collection ownership…":""))return false;
  const ready=await bridge.refresh();
  if(!current()||token!==refreshEpoch||!details.open||!ready)return false;
  return await load();
 }
 function close(){
  if(closed)return;closed=true;refreshEpoch++;observer?.disconnect();
  const retire=revoke;revoke=null;retire?.();if(protectedControls)host.hidden=true;
  bridge.close();
 }
 details.addEventListener("toggle",()=>{
  if(details.open)void refresh();else{refreshEpoch++;invalidate();}
 });
 signal?.addEventListener("abort",close,{once:true});
 if(protectedControls){
  if(!register()){close();return Object.freeze({refresh:async()=>false,close});}
  // The shared guard hides the host on an invalid document/withdrawal. Clear
  // private rows and abort any outstanding read on that exact revocation.
  observer=new doc.defaultView.MutationObserver(()=>{if(host.hidden)close();});
  observer.observe(host,{attributes:true,attributeFilter:["hidden"]});
 }
 // Capture the existing scope even before opening, but fetch no private
 // inventory or canonical deck document until explicitly requested.
 void bridge.refresh();
 return Object.freeze({refresh,close});
}

