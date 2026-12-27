// Installed Commander route composition. The ordinary protected account
// bootstrap owns a real admitted service receipt and explicit account context;
// this module cannot mint either. No DOM/global/query/storage flag admits it.
import {mountCommanderCommunityView} from "./community-view.mjs";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const validContext=context=>context&&Number.isSafeInteger(context.generation)&&context.generation>=0&&
  (context.state==="guest"&&context.subject===null||context.state==="member"&&UUID.test(context.subject||""));
const fallback=root=>{
  const doc=root.ownerDocument,h=doc.createElement("h2"),p=doc.createElement("p");
  h.textContent="Community decks";p.textContent="Public deck discovery is not available yet. Your unpublished decks stay private.";
  root.replaceChildren(h,p);
};
// Only the service owner supplies the admitted receipt (including revocation),
// the exact #787 client produced by the existing pages client, verified
// account context, and approved exact-print/artwork/public detail callbacks.
export function connectInstalledCommanderCommunity({enabled=false,window,client,admission,currentContext,cardName,renderArtwork,openPublishedDeck,strategyLabel,strategyId}={}){
  if(enabled!==true)return null;
  const doc=window?.document,app=doc?.getElementById("app");
  if(!app||!client||typeof admission!=="function"||typeof currentContext!=="function")throw TypeError("Missing verified installed community ports");
  let disposed=false,slot=null,view=null,search=null,signature="",bound=null;
  const authority=()=>{
    try{
      const a=admission(),s=currentContext();
      if(a?.status!=="admitted"||typeof a.generation!=="string"||!a.generation||!validContext(s))return null;
      return JSON.stringify([a.generation,s.state,s.subject,s.generation]);
    }catch{return null;}
  };
  const routeSlot=()=>window.location.hash.split("?")[0]==="#/cards/commanders"?
    app.querySelector('main.directory-archive[data-archive-mode="commanders"] > .directory-surface > [data-commander-community-slot]'):null;
  function unmount(){
    search?.abort();search=null;signature="";bound=null;
    view?.dispose();view=null;
    if(slot){
      slot.communityMounted=false;
      const root=slot.querySelector(".journey-community");
      if(root)fallback(root);
      slot.hidden=!slot.communitySelection?.showFallback;
    }
    slot=null;
  }
  function isCurrent(ticket,owner,scope){return !disposed&&ticket===search&&!ticket.signal.aborted&&slot===owner&&slot.isConnected&&routeSlot()===slot&&authority()===scope;}
  async function apply(force=false){
    if(disposed)return;
    const owner=routeSlot(),scope=authority(),selection=owner?.communitySelection;
    if(owner!==slot||scope!==bound||!selection?.visible){unmount();}
    if(!owner||!selection?.visible||!scope)return;
    const root=owner.querySelector(".journey-community");
    if(!root)return;
    if(!view){
      // Stable native slot; catalog grid replacement does not dispose the
      // selected public deck/comparison or duplicate the parent filters.
      view=mountCommanderCommunityView({enabled:true,root,client,admission,currentContext,accountEvents:window,cardName,renderArtwork,openPublishedDeck,strategyLabel,readQuote:owner.readPublicPrintingQuote,priceEvents:owner});
      slot=owner;bound=scope;slot.communityMounted=true;slot.hidden=false;
    }
    let strategy;
    try{if(selection.strategyLabel&&typeof strategyId==="function")strategy=strategyId(selection.strategyLabel);}catch{}
    const parent={identity:selection.identity||"",mode:selection.mode||"contains",query:selection.query||"",
      ...(selection.catalogFacet?{catalogFacet:selection.catalogFacet}:{}),...(Number.isInteger(selection.bracket)?{bracket:selection.bracket}:{}),...(selection.setup?{setup:selection.setup}:{}),
      ...(strategy?{strategy}:selection.strategyLabel?{unsupportedStrategy:true}:{})};
    const key=JSON.stringify([scope,parent]);
    if(!force&&key===signature)return;
    signature=key;
    search?.abort();search=new AbortController();
    const ticket=search;
    // Synchronously retire the previous result before waiting for a changed
    // catalog search. No stale cards, query or private local data are shown.
    if(parent.query&&!parent.unsupportedStrategy){
      await view.update(parent);
      if(!isCurrent(ticket,owner,scope))return;
      if(typeof owner.resolvePublicSearch!=="function")return;
      let resolved;
      try{resolved=await owner.resolvePublicSearch(parent.query,{signal:ticket.signal});}
      catch{return;}
      if(!isCurrent(ticket,owner,scope))return;
      await view.update({...parent,publicSearch:resolved});
    }else await view.update(parent);
  }
  const onSelection=event=>{if(event.target===routeSlot())void apply();};
  const changed=()=>{unmount();void apply(true);};
  const observe=new window.MutationObserver(()=>{if(routeSlot()!==slot||authority()!==bound)void apply();});
  app.addEventListener("evercraft:commander-community-selection",onSelection);
  window.addEventListener("evercraft:account-changed",changed);
  window.addEventListener("hashchange",changed);
  // Only top-level route mounts/teardowns; catalog DOM changes and scroll do
  // not wake this host or reread the account scope.
  observe.observe(app,{childList:true});
  void apply();
  return Object.freeze({
    // Service owner invokes this on current admission/withdrawal changes.
    invalidate:changed,
    dispose(){disposed=true;observe.disconnect();app.removeEventListener("evercraft:commander-community-selection",onSelection);window.removeEventListener("evercraft:account-changed",changed);window.removeEventListener("hashchange",changed);unmount();}
  });
}

// The account bootstrap calls only after the existing service owner has
// admitted the real capability. This is intentionally not invoked by the
// current production bootstrap while that authority remains unverified.
export async function connectAdmittedInstalledCommanderCommunity({enabled=false,window,account,pagesClient,admission,...presentation}={}){
  if(enabled!==true)return null;
  if(!account||typeof pagesClient?.communityDeckClient!=="function"||typeof admission!=="function")throw TypeError("Missing existing account and community ports");
  let generation=0,previous;
  const currentContext=()=>{
    const state=account.snapshot(),scope=account.syncScope();
    // Preserve the ordinary account's verified grant/generation. Unknown,
    // expired, checking or failed states NEVER turn into community guest.
    const member=state?.state==="signed-in"&&scope&&scope.generation===state.generation&&UUID.test(scope.subject||"");
    const guest=state?.state==="signed-out"&&!state.reason&&!state.issue&&account.localAccess();
    const signature=JSON.stringify([state?.state,state?.generation,member?scope.subject:null,state?.reason,state?.issue,!!guest]);
    if(signature!==previous){generation++;previous=signature;}
    if(member)return {state:"member",subject:scope.subject,generation};
    if(guest)return {state:"guest",subject:null,generation};
    return null;
  };
  const a=admission(),initial=currentContext();
  if(a?.status!=="admitted"||typeof a.generation!=="string"||!a.generation||!initial)return null;
  const client=await pagesClient.communityDeckClient({enabled:true,currentContext});
  const received=admission();
  if(!client||received?.status!=="admitted"||received.generation!==a.generation||JSON.stringify(currentContext())!==JSON.stringify(initial))return null;
  return connectInstalledCommanderCommunity({enabled:true,window,client,admission,currentContext,...presentation});
}
