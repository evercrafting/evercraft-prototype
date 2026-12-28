// Compose the admitted direct discussion with the existing selected-publication
// shelf. The caller owns route data, scrollport, auth, receipt and artwork.
// No independent route, backend probe, scroll container or account state.
import {mountCommunityDecks} from './community-decks-ui.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function connectCommunityDiscussionOutlet({enabled=false,shelf,scrollport,client,
  currentContext,admission,accountEvents,isCurrent,onInvalidate,returnLabel='Back to Commander Discovery',
  cardName,resolveCard,renderArtwork,copyPublicDeck,sharePublication,signIn}={}){
  if(enabled!==true)return null;
  if(!shelf?.ownerDocument||!scrollport||!client||typeof currentContext!=='function'||
     typeof admission!=='function'||typeof isCurrent!=='function'||typeof onInvalidate!=='function')
    throw TypeError('Missing admitted discussion outlet ports');
  const doc=shelf.ownerDocument;
  let entry=null,disposed=false;
  function authority(){
    try{
      const a=admission(),s=currentContext();
      if(a?.status!=='admitted'||!UUID.test(a.generation||'')||!s||
         !Number.isSafeInteger(s.generation)||s.generation<0||
         !(s.state==='guest'&&s.subject===null||s.state==='member'&&UUID.test(s.subject||'')))return null;
      return JSON.stringify([a.generation,a.policyVersion??null,s.state,s.subject,s.generation]);
    }catch{return null;}
  }
  const current=()=>!disposed&&shelf.isConnected&&isCurrent()===true;
  const actionKey=id=>'discussion:'+id;
  const findTrigger=id=>[...shelf.querySelectorAll('[data-community-action]')]
    .find(node=>node.dataset.communityAction===actionKey(id)&&!node.disabled);
  function retire(previous,{restore=false,clear=false}={}){
    if(entry===previous)entry=null;
    previous.controller.abort();
    previous.view?.dispose();
    previous.outlet.remove();
    if(clear)shelf.replaceChildren(); // no stale selected publication, even before caller revalidates
    shelf.removeAttribute('data-ec-community-shelf-suspended');
    if(previous.wasInert)shelf.setAttribute('inert','');else shelf.removeAttribute('inert');
    if(restore&&current()){
      scrollport.scrollTop=previous.scroll;
      const focus=previous.trigger?.isConnected?previous.trigger:findTrigger(previous.id);
      focus?.focus({preventScroll:true});
      scrollport.scrollTop=previous.scroll;
    }
  }
  function returnFrom(previous,result){
    if(entry!==previous)return;
    const normal=result.reason==='back'&&current()&&authority()===previous.scope;
    if(normal){retire(previous,{restore:true});return;}
    retire(previous,{clear:true});
    if(current())onInvalidate({publicationId:previous.id,reason:result.reason==='access-lost'?'access-lost':'scope-changed'});
  }
  function open(id){
    if(!UUID.test(id||'')||!current())return false;
    const scope=authority(),trigger=findTrigger(id);
    if(!scope||!trigger)return false;
    if(entry){
      if(entry.id===id&&entry.scope===scope)return true;
      // A stale hidden caller must never become the source of a new entry.
      return false;
    }
    const outlet=doc.createElement('section');outlet.className='ec-community-discussion-outlet';
    outlet.setAttribute('data-ec-community-discussion-outlet','');
    const previous={id,scope,trigger,outlet,scroll:scrollport.scrollTop,
      wasInert:shelf.hasAttribute('inert'),controller:new AbortController(),view:null};
    entry=previous;
    shelf.after(outlet);
    shelf.setAttribute('data-ec-community-shelf-suspended','');
    shelf.setAttribute('inert','');
    try{
      previous.view=mountCommunityDecks({enabled:true,root:outlet,client,currentContext,
        admission,accountEvents,cardName,resolveCard,renderArtwork,copyPublicDeck,sharePublication,signIn,
        initialPublicationId:id,returnLabel,signal:previous.controller.signal,scrollport,
        returnToCaller:result=>returnFrom(previous,result)});
      if(!previous.view){retire(previous);return false;}
      // Use the existing scrollport, keeping the same fixed headers/dock and
      // avoiding a second nested scroll owner. Focus only the real Back action.
      const viewportTop=scrollport===doc.scrollingElement?0:scrollport.getBoundingClientRect().top;
      scrollport.scrollTop+=outlet.getBoundingClientRect().top-viewportTop-12;
      outlet.querySelector('button')?.focus({preventScroll:true});
      return true;
    }catch(error){retire(previous);throw error;}
  }
  function invalidate(){
    if(!entry)return;
    if(!current()){retire(entry,{clear:true});return;}
    if(authority()!==entry.scope){
      // Direct view's return port clears the caller before its revalidation.
      entry.view?.invalidate();
      // If scope changed between mount and storing a view, fail closed.
      if(entry&&authority()!==entry.scope)returnFrom(entry,{reason:'scope-changed'});
    }
  }
  function close(){
    // A caller-owned filter/route transition closes without navigating back.
    if(entry)retire(entry,{clear:!current()||authority()!==entry.scope});
  }
  // The existing account shell may admit these exact mounted controls, not
  // arbitrary controls on the route. The bound scope must still be current.
  function allows(node){
    return !!(entry&&current()&&authority()===entry.scope&&entry.outlet.contains(node)&&
      node.matches?.('button.ec-community-action,textarea,select,label,summary'));
  }
  return Object.freeze({open,invalidate,close,allows,isOpen:()=>!!entry,dispose(){
    if(disposed)return;
    disposed=true;
    if(entry)retire(entry,{clear:true});
  }});
}
