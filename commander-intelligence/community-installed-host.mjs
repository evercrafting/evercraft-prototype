// Installed Commander route composition. The ordinary protected account
// bootstrap owns a real admitted service receipt and explicit account context;
// this module cannot mint either. No DOM/global/query/storage flag admits it.
import {mountCommanderCommunityView} from "./community-view.mjs";
import {connectCommunityDiscussionOutlet} from "../installed-social/community-discussion-outlet.mjs";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validContext=context=>context&&Number.isSafeInteger(context.generation)&&context.generation>=0&&
  (context.state==="guest"&&context.subject===null||context.state==="member"&&UUID.test(context.subject||""));
const fallback=(root,state="pending",retry)=>{
  const doc=root.ownerDocument,h=doc.createElement("h2"),p=doc.createElement("p");
  if(root.closest?.(".commander-public-page")){
    const message=state==="unavailable"?"Public decks couldn’t load.":"Loading public decks…";
    if(root.dataset.communityAdmissionState===state&&root.firstElementChild?.tagName==="P"&&root.firstElementChild.textContent===message)return;
    root.dataset.communityAdmissionState=state;
    p.textContent=message;p.setAttribute("role","status");p.setAttribute("aria-live","polite");
    root.replaceChildren(p);
    if(state==="unavailable"&&typeof retry==="function"){
      const button=doc.createElement("button");
      button.type="button";button.className="btn sm ec-action ec-action--secondary";button.textContent="Retry";button.dataset.communityAdmissionRetry="";
      button.addEventListener("click",()=>{if(root.isConnected)void retry();});
      root.append(button);
    }
    return;
  }
  h.textContent="Community Decks";p.textContent="Public deck discovery is not available yet. Your unpublished decks stay private.";
  root.replaceChildren(h,p);
};
// Only the service owner supplies the admitted receipt (including revocation),
// the exact #787 client produced by the existing pages client, verified
// account context, and approved exact-print/artwork/public detail callbacks.
export function connectInstalledCommanderCommunity({enabled=false,window,client,admission,currentContext,cardName,renderArtwork,openPublishedDeck,strategyLabel,strategyId}={}){
  if(enabled!==true)return null;
  const doc=window?.document,app=doc?.getElementById("app");
  if(!app||!client||typeof admission!=="function"||typeof currentContext!=="function")throw TypeError("Missing verified installed community ports");
  let disposed=false,slot=null,view=null,discussion=null,search=null,signature="",bound=null;
  const authority=()=>{
    try{
      const a=admission(),s=currentContext();
      if(a?.status!=="admitted"||typeof a.generation!=="string"||!a.generation||!validContext(s))return null;
      return JSON.stringify([a.generation,a.policyVersion??null,s.state,s.subject,s.generation]);
    }catch{return null;}
  };
  const routeSlot=()=>window.location.hash.split("?")[0]==="#/cards/commanders"?
    app.querySelector('main.directory-archive[data-archive-mode="commanders"] > .directory-surface > [data-commander-community-slot]'):null;
  function unmount(){
    search?.abort();search=null;signature="";bound=null;
    discussion?.dispose();discussion=null;
    view?.dispose();view=null;
    if(slot){
      slot.communityMounted=false;
      delete slot.communityDiscussionAllows;
      delete slot.communitySelectFeed;
      delete slot.communityReload;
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
      slot=owner;bound=scope;slot.communityMounted=true;slot.hidden=false;
      delete root.dataset.communityAdmissionState;
      const name=cardName||owner.communityCardName,art=renderArtwork||owner.renderCommunityArtwork;
      const scrollport=owner.closest("main.screen")||doc.scrollingElement;
      // Reuse #787's direct-publication outlet: one native scrollport, no
      // second feed, and no authorization beyond this exact admitted slot.
      if(!openPublishedDeck&&scrollport){
        discussion=connectCommunityDiscussionOutlet({enabled:true,shelf:root,scrollport,client,admission,currentContext,accountEvents:window,
          cardName:name,resolveCard:owner.resolvePublicCard,renderArtwork:art,
          signIn:()=>{if(!disposed&&slot===owner&&bound&&authority()===bound&&currentContext()?.state==="guest")window.location.hash="#/signin";},
          isCurrent:()=>!disposed&&slot===owner&&routeSlot()===owner&&owner.communitySelection?.visible===true&&authority()===bound,
          onInvalidate:()=>{if(slot===owner&&view){view.invalidate();signature="";void apply(true);}}});
        slot.communityDiscussionAllows=node=>discussion?.allows(node)===true;
      }
      view=mountCommanderCommunityView({enabled:true,root,client,admission,currentContext,accountEvents:window,cardName:name,resolveCard:owner.resolvePublicCard,renderArtwork:art,
        openPublishedDeck:openPublishedDeck||(discussion?(id=>discussion?.open(id)):undefined),strategyLabel:strategyLabel||owner.communityStrategyLabel,styleChoices:owner.communityStyleChoices,publicOnly:owner.communityPublicOnly===true,initialFeed:owner.communityPublicFeed?.(),onStyleSelection:owner.communityStyleSelection,onObservedStyles:ids=>{for(const id of ids)owner.communityObservedStyles?.add(id);},onSignIn:()=>{if(currentContext()?.state==="guest")window.location.hash="#/signin";},readQuote:owner.readPublicPrintingQuote,priceEvents:owner});
      slot.communitySelectFeed=id=>view?.selectFeed(id);
      slot.communityReload=()=>view?.reload();
    }
    let strategy=typeof selection.strategyId==="string"&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(selection.strategyId)?selection.strategyId:undefined;
    try{if(selection.strategyLabel&&typeof (strategyId||owner.communityStrategyId)==="function")strategy=(strategyId||owner.communityStrategyId)(selection.strategyLabel);}catch{}
    const directQuery=String(selection.query||"").trim();
    // The existing verified broker query explicitly searches published title,
    // commander name and Oracle text. A recognized style is its exact server tag.
    const styleSearch=owner.communityPublicOnly!==true&&!strategy&&directQuery&&owner.communityStyleChoices?.find(row=>row.label.toLowerCase()===directQuery.toLowerCase()||row.id===directQuery.toLowerCase());
    const parent={identity:selection.identity||"",mode:selection.mode||"contains",query:directQuery,serverColorMode:owner.communityPublicOnly===true,
      ...(directQuery?{communityText:true}:{}),...(styleSearch?{strategySearch:true}:{}),
      ...(selection.catalogFacet?{catalogFacet:selection.catalogFacet}:{}),...(Number.isInteger(selection.bracket)?{bracket:selection.bracket}:{}),...(selection.setup?{setup:selection.setup}:{}),...(Number.isInteger(selection.budgetMaxCents)?{budgetMaxCents:selection.budgetMaxCents}:{}),
      ...(strategy?{strategy}:selection.strategyLabel?{unsupportedStrategy:true}:styleSearch?{strategy:styleSearch.id}:{})};
    const key=JSON.stringify([scope,parent]);
    if(!force&&key===signature)return;
    discussion?.close();
    signature=key;
    search?.abort();search=new AbortController();
    const ticket=search;
    // Synchronously retire the previous result before waiting for a changed
    // catalog search. No stale cards, query or private local data are shown.
    if(owner.communityPublicOnly!==true&&parent.query&&!parent.strategySearch&&!parent.unsupportedStrategy&&typeof owner.resolvePublicSearch==="function"){
      // Preserve the existing literal commander-catalog search (without the
      // selected combined deck identity). The broker separately searches deck
      // titles, commander names, and Oracle text, so a missing catalog match
      // cannot exclude otherwise valid deck-title matches. A catalog-based
      // retry is useful only after a successful empty broker search.
      void view.update({...parent,communityText:false});
      let resolved;
      try{resolved=await owner.resolvePublicSearch(parent.query,{signal:ticket.signal});}catch{}
      if(!isCurrent(ticket,owner,scope))return;
      const direct=await view.update(parent);
      if(!isCurrent(ticket,owner,scope)||!direct||view.hasVerifiedMatches())return;
      if(resolved?.oracleIds?.length)await view.update({...parent,communityText:false,publicSearch:resolved});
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
  const currentContext=createInstalledCommunityContext(account);
  const a=admission(),initial=currentContext();
  if(a?.status!=="admitted"||typeof a.generation!=="string"||!a.generation||!initial)return null;
  const client=await pagesClient.communityDeckClient({enabled:true,currentContext});
  const received=admission();
  if(!client||received?.status!=="admitted"||received.generation!==a.generation||JSON.stringify(currentContext())!==JSON.stringify(initial))return null;
  return connectInstalledCommanderCommunity({enabled:true,window,client,admission,currentContext,...presentation});
}

function createInstalledCommunityContext(account){
  let generation=0,previous;
  return ()=>{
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
}

// Admission comes from the scoped backend, never a browser flag. Only probe on
// route entry or a real account/foreground/network transition. Scope changes
// abort pending reads and synchronously discard the previous public shelf.
export function connectInstalledCommunityLifecycle({window,account,pagesClient,profile}={}){
  const currentContext=createInstalledCommunityContext(account);
  let receipt=null,sharedClient=null,host=null,profileHost=null,flight=null,disposed=false,scope=null,admissionState="pending";
  const app=window.document.getElementById("app");
  // This only presents the outcome of the existing authority check. It does
  // not change admission, account context or public/private data.
  function paintAdmission(state=admissionState){
    admissionState=state;
    if(disposed||!commanderRelevant())return;
    const owner=app?.querySelector("main.commander-public-page [data-commander-community-slot]");
    if(!owner||owner.communityMounted)return;
    const root=owner.querySelector(".journey-community");
    if(!root)return;
    owner.communityRetryAdmission=refresh;
    fallback(root,state,refresh);
  }
  const onSelection=()=>paintAdmission();
  const profileDemand=()=>{try{return currentContext()?.state==="member"&&profile?.hasDemand?.()===true;}catch{return false;}};
  const commanderRelevant=()=>window.location.hash.split("?")[0]==="#/cards/commanders";
  const relevant=()=>commanderRelevant()||profileDemand();
  const clearProfile=()=>{profileHost?.dispose();profileHost=null;};
  const clearCommander=()=>{host?.dispose();host=null;};
  const clear=()=>{flight?.abort();flight=null;receipt=null;sharedClient=null;clearProfile();clearCommander();scope=null;};
  function syncCommander(client){
    if(!commanderRelevant()){clearCommander();return;}
    if(!host)host=connectInstalledCommanderCommunity({enabled:true,window,client,admission:()=>receipt,currentContext});
  }
  function syncProfile(client){
    if(!profileDemand()){clearProfile();return;}
    if(profileHost)return;
    try{
      const presentation=profile?.presentation?.();
      if(!presentation)return;
      profileHost=profile.connect?.({...presentation,enabled:true,client,admission:()=>receipt,currentContext})||null;
    }catch{clearProfile();}
  }
  async function refresh(){
    if(disposed)return;
    const context=currentContext(),key=JSON.stringify(context);
    if(!relevant()||window.document.hidden){clear();paintAdmission("pending");return;}
    if(!context){
      clear();
      const checking=account.snapshot()?.state==="checking";
      paintAdmission(checking?"pending":"unavailable");
      return;
    }
    if(!profileDemand())clearProfile();
    if(!commanderRelevant())clearCommander();
    if(flight&&scope===key)return;
    if(scope!==key)clear();
    const ticket=new AbortController();flight=ticket;scope=key;
    paintAdmission("pending");
    const current=()=>!disposed&&flight===ticket&&!ticket.signal.aborted&&relevant()&&JSON.stringify(currentContext())===key;
    // A hung admission is a real failure only after a bounded wait. Retire
    // the exact scoped request, never let its late response mount a shelf.
    const deadline=setTimeout(()=>{if(current()){clear();paintAdmission("unavailable");}},15000);
    try{
      const client=sharedClient||await pagesClient.communityDeckClient({enabled:true,currentContext});
      if(!current())return;
      const next=await client.admission({signal:ticket.signal});
      if(!current())return;
      if(next?.status!=="admitted"||!UUID.test(next.generation||""))throw Error("Invalid admission");
      if(sharedClient&&receipt?.generation===next.generation&&receipt.policyVersion===next.policyVersion&&
        (receipt.capabilities?.analyzedPublication===true)===(next.capabilities?.analyzedPublication===true)&&
        (receipt.capabilities?.disclosedCreation===true)===(next.capabilities?.disclosedCreation===true)){receipt=next;syncCommander(client);syncProfile(client);return;}
      clearProfile();clearCommander();receipt=next;sharedClient=client;
      syncCommander(client);syncProfile(client);
    }catch{if(current()){clear();paintAdmission("unavailable");}}
    finally{clearTimeout(deadline);if(flight===ticket)flight=null;}
  }
  function changed(){if(!profileDemand())clearProfile();if(!commanderRelevant())clearCommander();if(!relevant()||JSON.stringify(currentContext())!==scope)clear();void refresh();}
  const presentationReady=()=>{if(profileDemand()&&!profileHost)void refresh();};
  window.addEventListener("hashchange",changed);
  window.addEventListener("evercraft:account-changed",changed);
  window.addEventListener("online",refresh);
  window.document.addEventListener("visibilitychange",refresh);
  window.addEventListener("evercraft:community-presentation-ready",presentationReady);
  app?.addEventListener("evercraft:commander-community-selection",onSelection);
  const stopProfileDemand=profile?.observeDemand?.(changed);
  void refresh();
  async function prepareOwner(deckId,{signal,expectedRevision}={}){
    const context=currentContext();
    if(disposed||context?.state!=="member"||!UUID.test(deckId||""))throw Error("Verified account required");
    const client=await pagesClient.communityDeckClient({enabled:true,currentContext});
    const selection=await client.preparePublication(deckId,{signal});
    if(disposed||signal?.aborted||JSON.stringify(currentContext())!==JSON.stringify(context))throw Error("Account changed");
    // A retained-device publication review is pinned to the exact canonical
    // readback shown to the owner. The normal publication service still
    // independently verifies this revision and Commander legality.
    if(expectedRevision!==undefined&&selection.revision!==expectedRevision)throw Object.assign(Error("Deck changed; review the current version"),{code:"stale_publication"});
    return Object.freeze({active:selection.active,version:selection.version,
      publish:({confirmed,description,signal}={})=>client.confirmPublication(selection,{confirmed,description,signal}),
      withdraw:({confirmed,signal}={})=>client.confirmWithdrawal(selection,{confirmed,signal})});
  }
  return Object.freeze({prepareOwner,dispose(){disposed=true;stopProfileDemand?.();clear();app?.removeEventListener("evercraft:commander-community-selection",onSelection);window.removeEventListener("evercraft:community-presentation-ready",presentationReady);window.removeEventListener("hashchange",changed);window.removeEventListener("evercraft:account-changed",changed);window.removeEventListener("online",refresh);window.document.removeEventListener("visibilitychange",refresh);}});
}
