// Profile-only caller for the existing admitted Community feed/detail module.
// Reuses the Social dialog's native header, history and single scrollport.
// No alternate feed, service, credentials, publication action or private deck.
const marker='evercraftProfileDeckDestination';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
let serial=0;
export function createProfileCommunityNavigation({window,scrollport,headerBack,headerTitle,signal,isProfileCurrent}={}){
  if(!window?.document||!scrollport||!headerBack||!headerTitle||!signal||signal.aborted||typeof isProfileCurrent!=='function')return null;
  const doc=window.document,history=window.history;
  let active=null,disposed=false,pendingBack=null,restoreEpoch=0;
  function profileCurrent(){try{return !disposed&&!signal.aborted&&isProfileCurrent()===true;}catch{return false;}}
  const owns=entry=>window.location.hash===entry.hash&&history.state?.[marker]===entry.key;
  function clearMarker(){
    if(!history.state?.[marker])return;
    const state={...history.state};delete state[marker];
    history.replaceState(state,'',window.location.href);
  }
  // A browser forward/reload cannot resurrect an earlier peer or publication.
  if(profileCurrent()&&history.state?.[marker])clearMarker();
  function retire(entry,{revalidate=false,goBack=false,restore=false}={}){
    if(active!==entry)return;
    active=null;
    const restoration=++restoreEpoch;
    entry.scope.signal.removeEventListener('abort',entry.onAbort);
    entry.controller.abort();
    try{entry.view?.dispose();}catch{}
    entry.outlet.remove();
    if(entry.scope.container.isConnected){
      entry.scope.container.hidden=entry.wasHidden;
      if(entry.wasInert)entry.scope.container.setAttribute('inert','');
      else entry.scope.container.removeAttribute('inert');
    }
    if(headerBack.getAttribute('aria-label')==='Back to Profile')headerBack.setAttribute('aria-label',entry.backLabel);
    if(headerTitle.textContent===entry.title)headerTitle.textContent=entry.previousTitle;
    let refresh;
    if(revalidate&&entry.scope.isCurrent())try{refresh=entry.scope.returnToProfile();}catch{}
    if(goBack&&owns(entry)){
      if(profileCurrent()){
        pendingBack=entry.key;
        history.back();
      }else clearMarker();
    }else if(owns(entry))clearMarker();
    if(restore&&profileCurrent()){
      scrollport.scrollTop=entry.scroll;
      // The old row can be detached by the fresh authorized preview.
      // Restore by exact publication, never by an old DOM/data reference.
      Promise.resolve(refresh).catch(()=>{}).then(()=>{
        if(!profileCurrent()||active||restoration!==restoreEpoch||!entry.scope.container.isConnected)return;
        const target=entry.scope.publicationId
          ?entry.scope.container.querySelector('[data-ec-profile-publication="'+entry.scope.publicationId+'"]')
          :entry.scope.container.querySelector('[data-ec-profile-view-all]');
        (target||entry.scope.container.querySelector('#social-profile-name'))?.focus({preventScroll:true});
        scrollport.scrollTop=entry.scroll;
      });
    }
  }
  function back(){
    if(!active)return Boolean(pendingBack);
    retire(active,{revalidate:true,goBack:true,restore:true});
    return true;
  }
  function onPop(){
    pendingBack=null;
    if(active&&!owns(active))retire(active,{revalidate:true,restore:true});
    else if(!active&&profileCurrent()&&history.state?.[marker])clearMarker();
  }
  window.addEventListener('popstate',onPop);
  function dispose(){
    if(disposed)return;
    if(active)retire(active);
    disposed=true;pendingBack=null;restoreEpoch++;
    window.removeEventListener('popstate',onPop);
    signal.removeEventListener('abort',dispose);
  }
  signal.addEventListener('abort',dispose,{once:true});
  function open(scope,{mountCommon,currentContext,admission,cardName,resolveCard,renderArtwork,copyPublicDeck,sharePublication}={}){
    if(active||pendingBack||!profileCurrent()||!scope?.container?.isConnected||scope.signal?.aborted||
      typeof scope.isCurrent!=='function'||!scope.isCurrent()||!scope.client||typeof mountCommon!=='function'||
      typeof currentContext!=='function'||typeof admission!=='function')return false;
    const direct=scope.publicationId!==undefined;
    if(direct&&(!UUID.test(scope.publicationId||'')||!Number.isSafeInteger(scope.revision)||scope.revision<1))return false;
    try{
      const member=currentContext(),receipt=admission();
      if(member?.state!=='member'||!UUID.test(member.subject||'')||!Number.isSafeInteger(member.generation)||member.generation<0||
        receipt?.status!=='admitted'||!UUID.test(receipt.generation||'')||typeof receipt.policyVersion!=='string'||!receipt.policyVersion.trim())return false;
    }catch{return false;}
    restoreEpoch++;
    const outlet=doc.createElement('section');outlet.className='ec-profile-community-destination';
    outlet.setAttribute('aria-label',direct?'Public deck':'Player public decks');
    const root=doc.createElement('div');outlet.append(root);
    const entry={key:'profile-deck-'+(++serial),hash:window.location.hash,scope,outlet,controller:new AbortController(),view:null,
      scroll:scrollport.scrollTop,wasHidden:scope.container.hidden,wasInert:scope.container.hasAttribute('inert'),
      backLabel:headerBack.getAttribute('aria-label')||'Back',previousTitle:headerTitle.textContent,title:direct?'Public deck':'Public decks'};
    entry.onAbort=()=>retire(entry,{goBack:true,restore:profileCurrent()});
    active=entry;
    scope.signal.addEventListener('abort',entry.onAbort,{once:true});
    // The ordinary profile card stays in the document for its exact scoped
    // read/return lifetime, but it is neither visible nor keyboard-operable.
    scope.container.after(outlet);scope.container.hidden=true;scope.container.setAttribute('inert','');
    headerBack.setAttribute('aria-label','Back to Profile');headerTitle.textContent=entry.title;
    try{
      const view=mountCommon({enabled:true,root,client:scope.client,scrollport,accountEvents:window,
        currentContext:()=>scope.isCurrent()?currentContext():null,
        admission:()=>scope.isCurrent()?admission():null,
        cardName,resolveCard,renderArtwork,copyPublicDeck,sharePublication,
        signal:entry.controller.signal,
        ...(direct?{initialPublicationId:scope.publicationId,returnLabel:'Back to profile',
          returnToCaller:()=>{if(active===entry)back();}}:{})});
      if(!view||active!==entry){view?.dispose();if(active===entry)retire(entry,{revalidate:true,restore:true});return false;}
      entry.view=view;
      history.pushState({...history.state,[marker]:entry.key},'',entry.hash);
      scrollport.scrollTop=0;headerTitle.focus({preventScroll:true});
      return true;
    }catch{
      retire(entry,{revalidate:true,restore:true});
      return false;
    }
  }
  return Object.freeze({open,back,dispose,isOpen:()=>!!active});
}
