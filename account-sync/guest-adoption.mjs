// Explicit, account-scoped COPY of selected device decks, never an automatic
// sign-in upload. Original device data is read-only. A reviewed source must
// still be byte-equivalent in canonical content when consent is confirmed.
import {contentFromNativeDeck,validateCanonicalContent} from './canonical-codec.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const placeholder='00000000-0000-4000-8000-000000000000';
const validSource=x=>typeof x==='string'&&x.length>0&&x.length<=200&&!Object.hasOwn(Object.prototype,x);
const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(value)))),v=>v.toString(16).padStart(2,'0')).join('');
const targetId=async(subject,fingerprint)=>{
  const h=await hash(['evercraft-guest-copy-v1',subject,fingerprint]);
  return h.slice(0,8)+'-'+h.slice(8,12)+'-8'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
};
function available(){return Error('Guest deck copy requires a verified account and renewed confirmation');}
// Report only fixed, device-local failure categories. Never surface raw
// catalog errors, private history, card contents, or authentication details.
function reviewReason(error){
  const message=typeof error?.message==='string'?error.message:'';
  if(/Resolve (?:the )?imported card entries/.test(message))return 'unresolved-import';
  if(/Publication requires exactly 100/.test(message))return 'publication-count';
  if(/Sample decks cannot/.test(message))return 'sample';
  if(/changed during review|no longer available/.test(message))return 'changed';
  if(/Exact card identity|printing|card identity/i.test(message))return 'printing';
  if(/exceeds complete transfer size|oversized account deck/.test(message))return 'size';
  if(/Unknown device deck field|Invalid native history|Unsupported|Unverified cover|Invalid Commander|Invalid protected card/.test(message))return 'saved-data';
  return 'unverified';
}

// Publication is an independent, explicitly elected decklist copy. It is
// not a backup: arbitrary historical fields, private notes, preferences, old
// sharing grants and covers never enter the new copy. Original bytes stay put.
function publicationDraft(deck){
  if(deck.kind==='sample'||deck.kind==='showcase')throw Error('Sample decks cannot be published');
  if(deck.unresolved!=null&&(!Array.isArray(deck.unresolved)||deck.unresolved.length))
    throw Error('Resolve the imported card entries before copying this deck');
  const {id,name,cards,cmd,pr}=deck;
  return structuredClone({id,name,cards,cmd,...(pr===undefined?{}:{pr})});
}
export function createGuestAdoption({currentScope,readGuestDeck,resolveCard,prepareDeck:prepareCatalog,enqueueGuestCopy,verifyGuestCopies,newId=()=>crypto.randomUUID()}){
  let plan=null,epoch=0,committing=false,reviewController=null;
  function capture(){
    const s=currentScope();
    if(!uuid(s?.subject)||!Number.isSafeInteger(s.generation)||s.generation<0)throw available();
    return {...s};
  }
  function fence(scope,version){if(!same(scope,currentScope())||version!==epoch)throw available();}
  async function prepareDeck(scope,version,sourceId,signal,purpose){
    const source=await readGuestDeck(sourceId);fence(scope,version);
    if(!source?.deck||source.deck.id!==sourceId||typeof source.pinned!=='boolean')throw Error('The selected device deck is no longer available');
    // A nonempty unresolved import is not a lossless transfer. Retain the
    // original and require resolution first rather than dropping unknown data.
    if(source.deck.unresolved!=null&&(!Array.isArray(source.deck.unresolved)||source.deck.unresolved.length))
      throw Error('Resolve the imported card entries before copying this deck');
    // Existing codec owns all deck content. Sharing/token/owner state is never
    // copied from a guest deck; canonical new decks are private. Recent-opened,
    // transient scanner state and manual-backup fingerprint stay device-local.
    const publishing=purpose==='publication';
    const draft=publishing?publicationDraft(source.deck):structuredClone(source.deck);
    const resolver=prepareCatalog?await prepareCatalog(draft,source,{signal}):resolveCard;fence(scope,version);
    if(prepareCatalog){
      const latest=await readGuestDeck(sourceId);fence(scope,version);
      if(!latest||(!publishing&&latest.pinned!==source.pinned)||stable(publishing?publicationDraft(latest.deck):latest.deck)!==stable(draft))throw Error('Device deck changed during review; review it again');
    }
    const content=contentFromNativeDeck({deckId:placeholder,deck:draft,resolveCard:resolver,pinned:publishing?false:source.pinned});
    if(publishing){
      const commanders=content.cards.filter(c=>c.commander);
      if(content.cards.reduce((n,c)=>n+c.qty,0)!==100||commanders.length<1||commanders.length>2||commanders.some(c=>c.qty!==1))
        throw Error('Publication requires exactly 100 cards including one or two commanders');
      if(content.cards.some(c=>!uuid(c.printing_id)||!['nonfoil','foil','etched'].includes(c.finish)))throw Error('Exact card identity or printing unavailable');
    }
    const fingerprint=await hash([publishing?'evercraft-guest-publication-decklist-v1':'evercraft-guest-content-v1',sourceId,{...content,cards:[...content.cards].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)}]);
    const deckId=await targetId(scope.subject,fingerprint);fence(scope,version);
    const payload=validateCanonicalContent({...content,cards:content.cards.map(c=>({...c,deck_id:deckId})),
      versions:content.versions.map(v=>({...v,deck_id:deckId}))},deckId);
    return {sourceId,deckId,fingerprint,payload};
  }
  async function prepare(sourceIds,{onProgress=()=>{},purpose='backup'}={}){
    if(!['backup','publication'].includes(purpose)||committing)throw available();
    const scope=capture(),version=++epoch;plan=null;
    reviewController?.abort();
    const controller=reviewController=new AbortController();
    if(!Array.isArray(sourceIds)||!sourceIds.length||sourceIds.length>500||new Set(sourceIds).size!==sourceIds.length||!sourceIds.every(validSource))throw available();
    const decks=[],failures=[];
    let firstError=null;
    for(const [index,sourceId] of sourceIds.entries()){
      fence(scope,version);onProgress({index:index+1,total:sourceIds.length});
      try{decks.push(await prepareDeck(scope,version,sourceId,controller.signal,purpose));}
      catch(error){
        // Never expose a previous account's local review after withdrawal.
        fence(scope,version);
        firstError??=error;
        failures.push({sourceId,reason:reviewReason(error)});
        if(failures.length>=10)break;
      }
    }
    fence(scope,version);
    // All selected decks still require a complete preflight. The owner may
    // explicitly change the selection, but no partial plan can be confirmed.
    if(failures.length){
      // Preserve the existing single-deck error contract for internal
      // callers; the installed UI always displays a fixed safe category.
      const error=Error(failures.length===1&&firstError instanceof Error?firstError.message:'Could not verify every selected deck');
      error.deckFailures=failures;
      error.unchecked=sourceIds.length-decks.length-failures.length;
      throw error;
    }
    const confirmationId=newId();if(!uuid(confirmationId))throw available();
    plan={scope,version,confirmationId,decks,purpose};
    return {confirmationId,decks:decks.map(({sourceId,payload})=>({sourceId,name:payload.name,cards:payload.cards.reduce((n,c)=>n+c.qty,0)}))};
  }
  async function confirm({confirmationId,choice,activate=false}={}){
    if(committing||!plan||confirmationId!==plan.confirmationId||
       (plan.purpose==='publication'?(activate||choice!=='copy-decklist-privately'):
         choice!=='copy-privately'||activate&&typeof verifyGuestCopies!=='function'))throw available();
    const selected=plan,{scope,version}=selected;fence(scope,version);
    committing=true;
    try{
      // Preflight every selected source before the first durable write.
      // A changed local deck needs a new preview and explicit confirmation.
      for(const reviewed of selected.decks){
        const current=await prepareDeck(scope,version,reviewed.sourceId,reviewController?.signal,selected.purpose);
        if(current.fingerprint!==reviewed.fingerprint)throw Error('Device deck changed since review; review it again');
      }
      const results=[];
      for(const reviewed of selected.decks){
        fence(scope,version);
        try{
          const result=await enqueueGuestCopy(reviewed.deckId,reviewed.fingerprint,reviewed.payload);
          fence(scope,version);
          const row=result.record;
          const state=!result.existing?'queued':row.remoteTombstone||row.lastApplied?.intent?.kind==='delete'?'deleted':
            row.conflict?'conflict':row.pending?'already-queued':row.lastApplied?'copied-awaiting-read':
            row.cachedSnapshot?'already-copied':'unavailable';
          results.push({sourceId:reviewed.sourceId,deckId:reviewed.deckId,state});
        }catch(error){
          fence(scope,version);
          results.push({sourceId:reviewed.sourceId,deckId:reviewed.deckId,state:'unavailable'});
        }
      }
      fence(scope,version);
      const verified=activate&&results.every(row=>['queued','already-queued','copied-awaiting-read','already-copied'].includes(row.state))&&await verifyGuestCopies(selected.decks);
      fence(scope,version);
      if(results.every(x=>x.state!=='unavailable')){plan=null;++epoch;}
      return activate?{results,verified:verified===true}:{results};
    }finally{committing=false;}
  }
  function cancel(){plan=null;++epoch;reviewController?.abort();reviewController=null;}
  return {prepare,confirm,cancel};
}

