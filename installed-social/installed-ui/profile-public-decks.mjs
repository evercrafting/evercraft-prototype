/*
 * Profile preview for the existing Community Decks publication service.
 * Do not mount in the installed shell until the service owner proves public
 * creator identity mapping, authorization/revocation and exact feed/detail.
 * No local deck reads, alternate login, storage, network fallback or writes.
 */
import {prepareProfileCommanderPresentation} from './profile-public-artwork.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const id=value=>typeof value==='string'&&uuid.test(value);
const sameId=(a,b)=>id(a)&&id(b)&&a.toLowerCase()===b.toLowerCase();
const title=value=>typeof value==='string'&&value.length<=160&&value.trim().length>0&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const previewLimit=3;
const activeMounts=new WeakMap();
const state=(status,items=[],hasMore=false)=>Object.freeze({status,items:Object.freeze(items),hasMore});

// The existing client checks schema and scope. Independently reject an entire
// response if it is not the exact creator-filtered page requested; never
// silently filter cross-creator results or derive a public-deck total.
export function projectProfileDeckPreview(page,creatorId){
  if(!id(creatorId)||!record(page)||!Array.isArray(page.items)||page.items.length>50||
    !(page.next===null||id(page.next))||(!page.items.length&&page.next!==null))throw Error('Unverified public deck page');
  const seen=new Set(),items=[];
  for(const deck of page.items){
    if(!record(deck)||!id(deck.id)||seen.has(deck.id.toLowerCase())||
      !record(deck.creator)||!sameId(deck.creator.id,creatorId)||deck.format!=='commander'||
      !Number.isSafeInteger(deck.revision)||deck.revision<1||!title(deck.title)||
      !Array.isArray(deck.commanders)||deck.commanders.length<1||deck.commanders.length>2)throw Error('Unverified public deck page');
    seen.add(deck.id.toLowerCase());
    const commanders=deck.commanders.map(card=>{
      if(!record(card)||!id(card.printingId)||!id(card.oracleId)||card.quantity!==1||
        !['nonfoil','foil','etched'].includes(card.finish))throw Error('Unverified commander printing');
      return Object.freeze({printingId:card.printingId,oracleId:card.oracleId,finish:card.finish});
    });
    if(new Set(commanders.map(c=>c.oracleId.toLowerCase())).size!==commanders.length)throw Error('Unverified commander configuration');
    if(items.length<previewLimit)items.push(Object.freeze({id:deck.id,revision:deck.revision,title:deck.title,commanders:Object.freeze(commanders)}));
  }
  return state(items.length?'ready':'empty',items,page.items.length>previewLimit||page.next!==null);
}

// Scope and signal are provided only by the existing admitted service and
// verified profile lifecycle. A client-side flag is not authorization.
export function createProfileDeckPreviewReader({enabled=false,client,creatorId,signal,isCurrent,onState}={}){
  if(enabled!==true||!client||typeof client.feed!=='function'||!id(creatorId)||
    !signal||signal.aborted||typeof signal.addEventListener!=='function'||typeof isCurrent!=='function'||typeof onState!=='function')return null;
  let disposed=false,epoch=0,request=null,view=state('hidden');
  const current=()=>{try{return !disposed&&!signal.aborted&&isCurrent()===true;}catch{return false;}};
  if(!current())return null;
  function publish(next){view=next;onState(next);}
  function dispose(){
    if(disposed)return;
    disposed=true;epoch++;request?.abort();request=null;
    signal.removeEventListener('abort',dispose);publish(state('hidden'));
  }
  signal.addEventListener('abort',dispose,{once:true});
  async function refresh(){
    if(!current()){dispose();return;}
    request?.abort();
    const active=new AbortController(),run=++epoch;
    request=active;publish(state('loading'));
    const accepts=()=>current()&&epoch===run&&!active.signal.aborted;
    try{
      const page=await client.feed({creatorId,sort:'newest'},{signal:active.signal});
      if(accepts())publish(projectProfileDeckPreview(page,creatorId));
      else if(!current())dispose();
    }catch{
      if(accepts())publish(state('unavailable'));
      else if(!current())dispose();
    }finally{if(request===active)request=null;}
  }
  function publicDeck(id,revision){
    if(!current()){dispose();return null;}
    return view.status==='ready'?view.items.find(item=>sameId(item.id,id)&&(revision===undefined||item.revision===revision))?.id??null:null;
  }
  function canBrowse(){
    if(!current()){dispose();return false;}
    return view.status==='ready'&&view.hasMore;
  }
  return Object.freeze({refresh,dispose,publicDeck,canBrowse});
}

// Mount into a dedicated host beneath existing player profile actions. Reuse
// the approved artwork renderer and published-deck/creator navigation ports.
// Never expose a private or stale cached deck on a peer profile.
export function mountProfilePublicDecks({host,enabled=false,client,creatorId,signal,isCurrent,
  openPublication,openCreator,renderArtwork,cardName,resolveCard,onRetry}={}){
  if(!host?.ownerDocument)return null;
  // A dedicated host may be reused before the previous route's abort event.
  // Dispose the prior owner now, and fence all late renders by mount identity.
  activeMounts.get(host)?.dispose();
  host.classList.add('ec-profile-public-decks-host');
  host.replaceChildren();host.hidden=true;
  if(typeof openPublication!=='function'||typeof openCreator!=='function')return null;
  const doc=host.ownerDocument;
  const el=(tag,className,text)=>{
    const item=doc.createElement(tag);
    if(className)item.className=className;
    if(text!==undefined)item.textContent=text;
    return item;
  };
  const button=(className,text,click)=>{
    const item=el('button',className,text);item.type='button';item.addEventListener('click',click);return item;
  };
  let reader,artworkLifetime,renderEpoch=0;
  const slot={dispose:()=>reader?.dispose()};
  activeMounts.set(host,slot);
  function render(view){
    if(activeMounts.get(host)!==slot)return;
    const paint=++renderEpoch;
    const stillPainted=()=>activeMounts.get(host)===slot&&renderEpoch===paint;
    artworkLifetime?.abort();artworkLifetime=null;
    host.replaceChildren();
    host.hidden=view.status==='hidden';
    if(host.hidden){activeMounts.delete(host);return;}
    const section=el('section','ec-profile-public-decks');
    section.setAttribute('aria-label','Public decks');
    const header=el('header','ec-profile-public-decks-head');
    header.append(el('h3',null,'Public decks'));
    if(view.hasMore){
      const all=button('btn ec-profile-public-decks-all','View all',()=>{
        if(stillPainted()&&reader.canBrowse())openCreator(creatorId);
      });
      all.setAttribute('data-ec-profile-view-all','');header.append(all);
    }
    section.append(header);
    host.append(section);
    if(view.status==='ready'){
      artworkLifetime=new AbortController();
      const artworkSignal=artworkLifetime.signal;
      const list=el('ul','ec-profile-public-decks-list');
      section.append(list);
      for(const item of view.items){
        if(artworkSignal.aborted||activeMounts.get(host)!==slot)break;
        const row=el('li'),entry=button('btn ec-profile-public-deck','',()=>{
          if(!stillPainted()||artworkSignal.aborted)return;
          const publicationId=reader.publicDeck(item.id,item.revision);
          if(publicationId)openPublication(publicationId,item.revision);
        });
        entry.setAttribute('data-ec-profile-publication',item.id);
        let art;
        if(typeof renderArtwork==='function'&&typeof resolveCard==='function'){
          art=el('span','ec-profile-public-deck-art');
          art.setAttribute('aria-hidden','true');entry.append(art);
        }
        const copy=el('span','ec-profile-public-deck-copy');
        copy.append(el('strong','ec-profile-public-deck-title',item.title));
        let commanderNames;
        let names=[];
        if(typeof cardName==='function'){
          try{names=item.commanders.map(c=>cardName(c.printingId,c.oracleId)).filter(n=>typeof n==='string'&&n.trim());}catch{}
        }
        if(names.length===item.commanders.length||typeof resolveCard==='function'){
          commanderNames=el('small','ec-profile-public-deck-commander');
          if(names.length===item.commanders.length)commanderNames.textContent=names.join(' · ');
          else commanderNames.setAttribute('aria-hidden','true');
          copy.append(commanderNames);
        }
        entry.append(copy);
        const arrow=el('span','ec-profile-public-deck-arrow','›');
        arrow.setAttribute('aria-hidden','true');entry.append(arrow);
        row.append(entry);list.append(row);
        // Exact names and the complete decoded artwork occupy reserved
        // geometry. A replaced paint never receives a late printing result.
        if(typeof resolveCard==='function'&&!artworkSignal.aborted)void prepareProfileCommanderPresentation({
          refs:item.commanders,resolveCard,renderArtwork,frame:art,signal:artworkSignal,
          isCurrent:()=>stillPainted()&&isCurrent()===true,
          onNames:verified=>{if(commanderNames){commanderNames.textContent=verified.join(' · ');commanderNames.removeAttribute('aria-hidden');}}
        });
      }
    }else{
      const message=el('p','ec-profile-public-decks-status',view.status==='loading'?'Checking public decks…':
        view.status==='empty'?'No public decks yet.':'Public decks are unavailable.');
      message.setAttribute('role','status');section.append(message);
      if(view.status==='unavailable')section.append(button('btn ec-profile-public-decks-retry','Retry',()=>{if(stillPainted())void (typeof onRetry==='function'?onRetry():reader.refresh());}));
    }
  }
  reader=createProfileDeckPreviewReader({enabled,client,creatorId,signal,isCurrent,onState:render});
  if(!reader){if(activeMounts.get(host)===slot)activeMounts.delete(host);return null;}
  const ready=reader.refresh();
  return Object.freeze({refresh:reader.refresh,dispose:reader.dispose,ready});
}
