// Installed Social profile integration for the existing Community Decks client.
// This module has no broker URL, local library reads, publishing writes, or
// alternate account flow. The shared community bootstrap supplies the ports
// only after its protected capability is admitted. Server policy is decisive.
import {mountProfilePublicDecks,projectProfileDeckPreview} from './profile-public-decks.mjs';
import {createProfileCommunityDestinationClient} from './profile-community-destination-client.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const uid=value=>typeof value==='string'&&UUID.test(value)?value.toLowerCase():null;
const memberKey=context=>context?.state==='member'&&uid(context.subject)&&
  Number.isSafeInteger(context.generation)&&context.generation>=0
  ? JSON.stringify([uid(context.subject),context.generation]):null;
const admissionKey=receipt=>receipt?.status==='admitted'&&uid(receipt.generation)&&
  typeof receipt.policyVersion==='string'&&receipt.policyVersion.trim()?JSON.stringify([uid(receipt.generation),receipt.policyVersion]):null;
// social_profile.id and the publication projection creator.id both originate
// from public.profiles.id. Only use a fresh authenticated profile.read result;
// never map from a roster cache, name, handle, avatar or unverified creator.
const verifiedPublicProfile=(profile,peer)=>uid(profile?.id)===peer&&profile?.discoverable===true&&
  ['self','friend','none','incoming','outgoing'].includes(profile.relationship);

let installed=null;
const active=new Set();
const profileRoutes=new Set();
const demandObservers=new Set();
let demandQueued=false;
// The shared service owner may include this boolean in its existing route
// admission predicate. It exposes no peer/account identifier, creates no
// transport, and cannot grant authorization or start a publication read.
export function hasInstalledProfileCommunityDemand(){
  for(const route of profileRoutes)if(route.current())return true;
  return false;
}
export function observeInstalledProfileCommunityDemand(onChange){
  if(typeof onChange!=='function')throw TypeError('Missing profile demand observer');
  let previous;
  const notify=()=>{
    const next=hasInstalledProfileCommunityDemand();
    if(next===previous)return;
    previous=next;try{onChange(next);}catch{/* observer cannot break Social */}
  };
  demandObservers.add(notify);notify();
  return ()=>demandObservers.delete(notify);
}
function queueDemandChanged(){
  if(demandQueued||!demandObservers.size)return;
  demandQueued=true;
  // Coalesce a synchronous profile repaint (dispose/rebind). Actual shelf
  // teardown and the current-demand predicate remain synchronous.
  queueMicrotask(()=>{
    demandQueued=false;
    for(const notify of [...demandObservers])if(demandObservers.has(notify))notify();
  });
}

// This registration is an internal composition port, not an authorization
// switch. The same existing verified transport still performs every read.
export function connectInstalledProfileCommunity({enabled=false,client,currentContext,admission,openPublication,openCreator,renderArtwork,cardName,resolveCard}={}){
  if(enabled!==true||typeof currentContext!=='function'||typeof client?.admission!=='function'||
    typeof client.feed!=='function'||typeof client.detail!=='function'||
    typeof openPublication!=='function'||typeof openCreator!=='function')return null;
  installed?.dispose();
  const owner={client,currentContext,admission,openPublication,openCreator,renderArtwork,cardName,resolveCard,
    dispose(){if(installed!==owner)return;installed=null;for(const item of [...active])item.dispose();}};
  installed=owner;
  // Admission can finish after a player has already opened their profile.
  // Reconcile only exact still-current route intents; no profile navigation
  // or secondary application bootstrap is needed.
  for(const route of [...profileRoutes])route.reconcile();
  return Object.freeze({invalidate(){
    if(installed!==owner)return;
    for(const item of [...active])item.refresh();
    for(const route of [...profileRoutes])route.reconcile();
  },dispose:owner.dispose});
}

/**
 * The existing shared Community lifecycle calls this registration only with
 * its already-admitted client, current verified member and canonical receipt.
 * Reuse one common UI and the same exact public-print presentation ports.
 * This does not probe admissions, obtain credentials, construct a client or
 * initialize a second service. Profile route demand and actual profile reads
 * still belong to the existing modules above/below.
 */
export function connectProfileCommunityFromSharedLifecycle({enabled=false,client,currentContext,admission,
  mountCommon,cardName,resolveCard,renderArtwork,copyPublicDeck,sharePublication}={}){
  if(enabled!==true||typeof currentContext!=='function'||typeof admission!=='function'||
    typeof mountCommon!=='function'||typeof cardName!=='function'||typeof resolveCard!=='function'||
    typeof renderArtwork!=='function'||typeof client?.admission!=='function'||typeof client.feed!=='function'||
    typeof client.detail!=='function')return null;
  let initialMember,initialAdmission,retired=false;
  try{initialMember=memberKey(currentContext());initialAdmission=admissionKey(admission());}catch{return null;}
  if(!initialMember||!initialAdmission)return null;
  function authority(){
    if(retired)return null;
    try{
      const context=currentContext(),receipt=admission();
      return memberKey(context)===initialMember&&admissionKey(receipt)===initialAdmission?{context,receipt}:null;
    }catch{return null;}
  }
  const verifiedContext=()=>authority()?.context??null;
  const verifiedReceipt=()=>authority()?.receipt??null;
  const presentation=Object.freeze({mountCommon,currentContext:verifiedContext,admission:verifiedReceipt,
    cardName,resolveCard,renderArtwork,copyPublicDeck,sharePublication});
  function openScope(creator,scope,publication){
    if(!authority()||!uid(creator)||uid(scope?.creatorId)!==uid(creator)||!scope?.isCurrent?.()||
      !scope.client||scope.client===client||typeof scope.navigation?.open!=='function')return false;
    if(publication!==undefined){
      if(!uid(publication)||uid(scope.publicationId)!==uid(publication)||
        !Number.isSafeInteger(scope.revision)||scope.revision<1)return false;
    }else if(scope.publicationId!==undefined)return false;
    const opened=scope.navigation.open(scope,presentation);
    if(!opened&&scope.isCurrent())void scope.returnToProfile();
    return opened;
  }
  const installedConnection=connectInstalledProfileCommunity({enabled:true,client,currentContext:verifiedContext,
    admission:verifiedReceipt,cardName,resolveCard,renderArtwork,
    openPublication:(publication,scope)=>openScope(scope?.creatorId,scope,publication),
    openCreator:(creator,scope)=>openScope(creator,scope)});
  if(!installedConnection)return null;
  function dispose(){if(retired)return;retired=true;installedConnection.dispose();}
  return Object.freeze({dispose,invalidate(){
    // The lifecycle replaces a changed member/receipt rather than silently
    // borrowing its previous authorized profile or destination scope.
    if(!authority()){dispose();return false;}
    installedConnection.invalidate();return true;
  }});
}

// Called only by the actual confirmed Social profile route, with its own
// request and account-generation fence. No host is inserted when disabled.
export function attachInstalledProfileDecks({container,profile,readProfile,signal,isCurrent,window,navigation}={}){
  const owner=installed,peer=uid(profile?.id);
  if(!owner||!peer||!verifiedPublicProfile(profile,peer)||!container?.ownerDocument||
    !window||!signal||signal.aborted||typeof readProfile!=='function'||typeof isCurrent!=='function')return null;
  let initialMember;
  try{
    const context=owner.currentContext();initialMember=memberKey(context);
    if(!initialMember||isCurrent()!==true||(profile.relationship==='self')!==(peer===uid(context.subject)))return null;
  }catch{return null;}
  const host=container.ownerDocument.createElement('div');
  host.hidden=true;container.insertBefore(host,container.querySelector('.social-profile-safety'));
  let disposed=false,epoch=0,controller=null,mounted=null,navigating=false,destinationSerial=0,destinationController=null;
  const current=()=>{try{return !disposed&&installed===owner&&!signal.aborted&&container.isConnected&&
    isCurrent()===true&&memberKey(owner.currentContext())===initialMember;}catch{return false;}};
  const retire=()=>{epoch++;destinationSerial++;destinationController?.abort();destinationController=null;controller?.abort();controller=null;mounted?.dispose();mounted=null;
    navigating=false;host.hidden=true;host.replaceChildren();};
  const visible=()=>current()&&!window.document.hidden;
  function dispose(){
    if(disposed)return;disposed=true;retire();host.remove();active.delete(binding);
    signal.removeEventListener('abort',dispose);
    for(const event of events)window.removeEventListener(event,refresh);
    window.document.removeEventListener('visibilitychange',refresh);
  }
  const checked=(ticket,run)=>visible()&&controller===ticket&&!ticket.signal.aborted&&epoch===run;
  async function authorize(ticket,run,expectedAdmission,requestSignal){
    const check=()=>checked(ticket,run)&&!requestSignal?.aborted;
    if(!check())return null;
    const separate=requestSignal&&requestSignal!==ticket.signal;
    // Both callers may retire the request. Use a small local controller so
    // older supported WebKit does not require AbortSignal.any().
    const joined=separate?new AbortController():null;
    const abort=()=>joined?.abort();
    if(joined){
      ticket.signal.addEventListener('abort',abort,{once:true});
      requestSignal.addEventListener('abort',abort,{once:true});
      if(ticket.signal.aborted||requestSignal.aborted)abort();
    }
    const signal=joined?.signal||ticket.signal;
    try{
      const person=await readProfile(peer,{signal});
      if(!check()||!verifiedPublicProfile(person,peer)||
        (person.relationship==='self')!==(peer===uid(owner.currentContext()?.subject)))return null;
      const receipt=await owner.client.admission({signal});
      const key=admissionKey(receipt);
      const shared=typeof owner.admission==='function'?admissionKey(owner.admission()):key;
      return check()&&key&&key===shared&&(!expectedAdmission||key===expectedAdmission)?key:null;
    }finally{
      if(joined){ticket.signal.removeEventListener('abort',abort);requestSignal.removeEventListener('abort',abort);}
    }
  }
  // Transfer only a fenced caller lifetime and exact creator-scoped ports
  // to the existing common UI. No new client or navigation implementation.
  function destinationScope(kind,value,revision,ticket,run,admitted){
    const serial=++destinationSerial;
    destinationController?.abort();
    const destination=destinationController=new AbortController();
    const isCurrent=()=>checked(ticket,run)&&destinationSerial===serial&&!destination.signal.aborted;
    const returnToProfile=()=>isCurrent()?refresh():Promise.resolve();
    const client=createProfileCommunityDestinationClient({client:owner.client,creatorId:peer,
      ...(kind==='deck'?{publicationId:value,revision}:{}),signal:destination.signal,isCurrent,
      authorize:async request=>Boolean(await authorize(ticket,run,admitted,request)),
      onAccessLost:returnToProfile});
    if(!client)return null;
    return Object.freeze({creatorId:peer,...(kind==='deck'?{publicationId:value,revision}:{}),
      client,container,host,navigation,signal:destination.signal,isCurrent,returnToProfile});
  }
  async function navigate(kind,value,ticket,run,admitted,revision){
    if(navigating||!checked(ticket,run))return;
    navigating=true;
    try{
      if(!await authorize(ticket,run,admitted)){if(checked(ticket,run))void refresh();return;}
      if(kind==='deck'){
        const publicationId=uid(value);
        if(!publicationId||!Number.isSafeInteger(revision)||revision<1)return;
        const detail=await owner.client.detail(value,{signal:ticket.signal});
        if(!checked(ticket,run))return;
        if(uid(detail?.id)!==publicationId||uid(detail?.creator?.id)!==peer||detail?.revision!==revision){void refresh();return;}
        // The common detail destination reauthorizes again on entry.
        const scope=destinationScope(kind,value,revision,ticket,run,admitted);
        if(scope)await owner.openPublication(value,scope);
      }else{
        if(uid(value)!==peer)return;
        const page=await owner.client.feed({creatorId:peer,sort:'newest'},{signal:ticket.signal});
        if(!checked(ticket,run))return;
        const preview=projectProfileDeckPreview(page,peer);
        if(!preview.hasMore){void refresh();return;}
        const scope=destinationScope(kind,value,revision,ticket,run,admitted);
        if(scope)await owner.openCreator(peer,scope);
      }
    }catch{if(checked(ticket,run))void refresh();}
    finally{if(checked(ticket,run))navigating=false;}
  }
  async function refresh(){
    // Clear synchronously, including when focus returns, on visibility or
    // account changes. No cached rows survive a failed reauthorization.
    retire();
    if(!current()){dispose();return;}
    if(!visible())return;
    const ticket=new AbortController(),run=epoch;controller=ticket;
    try{
      const admitted=await authorize(ticket,run);
      if(!admitted||!checked(ticket,run))return;
      mounted=mountProfilePublicDecks({host,enabled:true,client:owner.client,creatorId:peer,
        signal:ticket.signal,isCurrent:()=>checked(ticket,run),
        openPublication:(value,revision)=>void navigate('deck',value,ticket,run,admitted,revision),
        openCreator:value=>void navigate('creator',value,ticket,run,admitted),
        renderArtwork:owner.renderArtwork,cardName:owner.cardName,resolveCard:owner.resolveCard,onRetry:refresh});
      await mounted?.ready;
    }catch{/* closed/unavailable stays hidden; no fallback or private reads */}
  }
  const binding=Object.freeze({refresh,dispose,isActive:current});
  const events=['evercraft:account-changed','evercraft:social-action-saved','focus','pageshow','online'];
  active.add(binding);
  signal.addEventListener('abort',dispose,{once:true});
  for(const event of events)window.addEventListener(event,refresh);
  window.document.addEventListener('visibilitychange',refresh);
  void refresh();
  return binding;
}


/**
 * Keep only the existing authenticated route intent while the shared client
 * is disconnected. No DOM, feed, admission request or local deck read occurs
 * until the service owner's connection arrives. Dispose on profile repaint
 * or route/account teardown; a changed member scope cannot reuse old intent.
 */
export function bindInstalledProfileDecks(options={}){
  const {container,profile,signal,isCurrent}=options;
  const peer=uid(profile?.id);
  if(!peer||!verifiedPublicProfile(profile,peer)||!container?.ownerDocument||
    !signal||signal.aborted||typeof isCurrent!=='function'||!options.window||
    typeof options.readProfile!=='function')return null;
  let disposed=false,attached=null,attachedOwner=null,boundMember=null;
  function routeCurrent(){
    try{return !disposed&&!signal.aborted&&container.isConnected&&isCurrent()===true;}catch{return false;}
  }
  if(!routeCurrent())return null;
  function detach(){attached?.dispose();attached=null;attachedOwner=null;}
  function dispose(){
    if(disposed)return;
    disposed=true;detach();profileRoutes.delete(route);
    signal.removeEventListener('abort',dispose);queueDemandChanged();
  }
  function reconcile(){
    if(!routeCurrent()){dispose();return;}
    const owner=installed;
    let key=null;
    try{if(owner)key=memberKey(owner.currentContext());}catch{}
    if(!owner||!key){detach();return;}
    // Once this exact route has been attached, a different account/verified
    // generation must obtain a fresh profile route, not revive old rows.
    if(boundMember&&boundMember!==key){dispose();return;}
    boundMember=key;
    if(attachedOwner===owner&&attached?.isActive())return;
    detach();
    attachedOwner=owner;
    attached=attachInstalledProfileDecks(options);
  }
  const route=Object.freeze({reconcile,dispose,current:routeCurrent});
  profileRoutes.add(route);
  signal.addEventListener('abort',dispose,{once:true});
  reconcile();queueDemandChanged();
  return Object.freeze({dispose});
}
