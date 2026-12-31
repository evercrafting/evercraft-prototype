// Account-scoped adapter for the existing installed account broker. It owns
// no credentials, renewal keys, storage, or session lifecycle. The caller
// supplies the existing pages-client verifiedSession/current-device ports
// and a live app-account subject/generation fence.
import {validPreferences,validPreferenceReceipt} from './preference-contract.mjs';
import {validProfile,profileRevision,validProfileReceipt} from './profile-contract.mjs';
const id=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const token=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
const revision=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a,b)=>a&&b&&a.subject===b.subject&&a.generation===b.generation;
const requestError=(status)=>Object.assign(Error('Account sync unavailable; the local change is retained'),{status});
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const inventoryVersion=v=>Number.isSafeInteger(v)&&v>=0;
const inventoryErrors=new Set(['binder-not-found','binder-exists','collection-group-conflict','transfer-overdraw','annotation-overdraw',
  'annotation-no-change','quantity-out-of-range','collection-not-empty','invalid-collection-snapshot','unverified-printing','inventory-capacity']);
function inventoryError(status,answer){
  const code=exact(answer,['code'])&&typeof answer.code==='string'?answer.code:null;
  const safe=status===422&&inventoryErrors.has(code)||status===409&&code==='operation-conflict'||
    status===503&&['catalog-unavailable','recovery-unavailable'].includes(code);
  return Object.assign(requestError(status),{code:safe?code:'collection-unavailable'});
}
async function boundedInventoryJSON(response){
  const reader=response.body?.getReader();if(!reader)throw requestError(502);
  const decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0,raw='';
  try{
    for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;
      if(bytes>4096){await reader.cancel();throw requestError(502);}
      raw+=decoder.decode(part.value,{stream:true});
    }
    return JSON.parse(raw+decoder.decode());
  }catch{throw requestError(502);}finally{reader.releaseLock();}
}
function inventoryCommandShape(c){
  if(!c||typeof c!=='object'||Array.isArray(c))return false;
  const group=Object.hasOwn(c,'group'),base=['printing','finish','binder','quantity'];
  switch(c.type){
    case 'create-binder':case 'rename-binder':return exact(c,['type','binder','name']);
    case 'delete-binder':return exact(c,['type','binder']);
    case 'put':return exact(c,['type',...base,...group?['group','condition','note']:[]]);
    case 'transfer':return exact(c,['type','printing','finish','quantity','from','to',...group?['group']:[]]);
    case 'annotate':return exact(c,['type',...base,'targetGroup','condition','note',...group?['group']:[]]);
    case 'restore-history':return exact(c,['type','targetVersion'])&&inventoryVersion(c.targetVersion);
    case 'restore-file':{
      const s=c.snapshot;
      if(!exact(c,['type','snapshot'])||!exact(s,['format','schema','binders','cards'])||s.format!=='evercraft-collection'||
        ![1,2].includes(s.schema)||!Array.isArray(s.binders)||s.binders.length>1000||!Array.isArray(s.cards)||s.cards.length>10000)return false;
      return s.binders.every(b=>exact(b,['id','name']))&&s.cards.every(r=>exact(r,s.schema===1?base:[...base,'group','condition','note']));
    }
    default:return false;
  }
}
export function createVerifiedDeckTransport({enabled=false,brokerURL,appOrigin,verifiedSession,sameSession,currentScope,transport=fetch}){
  const api=new URL(brokerURL);
  if(api.protocol!=='https:'||api.href!==api.origin+'/'||api.origin===appOrigin||
     new URL(appOrigin).origin!==appOrigin||!appOrigin.startsWith('https://'))throw Error('Unexpected account sync origin');
  async function dispatch({session,mutation,isCurrent,signal},makeBody,{inventory=false,preparation=false}={}){
    const fence=()=>enabled===true&&!signal?.aborted&&typeof isCurrent==='function'&&isCurrent()&&same(session,currentScope());
    if(!fence()||!id(session.subject)||!Number.isSafeInteger(session.generation)||session.generation<0||
      !preparation&&(!id(mutation?.id)||!(inventory?inventoryVersion(mutation.baseRevision):mutation.baseRevision===null||revision(mutation.baseRevision))))throw requestError(401);
    // No new sign-in path and no access to localStorage. Existing session
    // validation/renewal must finish before capturing the headers.
    const active=await verifiedSession();
    if(!fence()||!sameSession(active)||!token(active?.access)||!token(active?.device))throw requestError(401);
    const body=JSON.stringify(makeBody());
    // Final fence immediately before dispatch. The broker independently
    // verifies the actual device grant subject against the request subject.
    if(!fence()||!sameSession(active))throw requestError(401);
    if(inventory&&new TextEncoder().encode(body).length>(mutation.bulk?32*1024*1024+4096:128*1024))throw requestError(413);
    if(preparation&&new TextEncoder().encode(body).length>1024)throw requestError(413);
    const response=await transport(new URL(preparation?'/account/inventory/prepare':inventory?'/account/inventory/mutate':'/account/decks/mutate',api),{
      method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Authorization':'Bearer '+active.access,'X-EverCraft-Device':active.device,'Content-Type':'application/json'},body,...signal&&{signal}
    });
    if(!fence()||!sameSession(active))throw requestError(401);
    if(!response.ok){
      if(inventory||preparation){
        let answer=null;try{answer=await boundedInventoryJSON(response);}catch{}
        if(!fence()||!sameSession(active))throw requestError(401);
        throw inventoryError(response.status,answer);
      }
      void response.body?.cancel();throw requestError(response.status);
    }
    const result=await (inventory||preparation?boundedInventoryJSON(response):response.json());
    if(!fence()||!sameSession(active))throw requestError(401);
    return {result,verified:()=>fence()&&sameSession(active)};
  }
  async function send(input){
    const {deckId,mutation}=input,session={...input.session};
    if(!id(deckId))throw requestError(401);
    // Capture immutable metadata before awaiting renewal, just as the
    // outbox captures its intent. No changes by a caller mid-flight.
    const intent=structuredClone(mutation?.intent),idempotency=mutation?.id,baseRevision=mutation?.baseRevision;
    if(Object.hasOwn(intent??{},"creationVisibility"))throw requestError(400);
    if(mutation?.creationVisibility!==undefined){
      const creation=structuredClone(mutation.creationVisibility);
      if(baseRevision!==null||intent?.kind!=='save'||!Array.isArray(intent.snapshot?.versions)||intent.snapshot.versions.length!==0||
        !creation||Object.keys(creation).length!==2||!['public','friends','private'].includes(creation.visibility)||
        creation.disclosure!=='public-after-analysis-v1')throw requestError(400);
      intent.creationVisibility=creation;
    }
    const {result,verified}=await dispatch({...input,session,mutation:{id:idempotency,baseRevision}},()=>({subject:session.subject,deckId,mutationId:idempotency,baseRevision,intent}));
    if(!verified())throw requestError(401);
    if(!result||Object.keys(result).length!==5||result.subject!==session.subject||result.deckId!==deckId||
      result.mutationId!==idempotency||!revision(result.revision)||!['applied','conflict'].includes(result.status)||
      result.status==='applied'&&result.revision===baseRevision)throw requestError(502);
    // No implicit retries, logout or queue deletion. The durable outbox
    // owns retry/acknowledgement and keeps identical mutation IDs.
    return result;
  }
  // Separate strict envelope, same verified transport. It cannot be
  // mistaken for a deck or enter the deck outbox by reserving a fake ID.
  send.preferences=async input=>{
    const {mutation}=input,session={...input.session};
    const immutable=structuredClone(mutation);
    if(!validPreferences(immutable?.preferences))throw requestError(400);
    const {result,verified}=await dispatch({...input,session,mutation:immutable},()=>({subject:session.subject,mutationId:immutable.id,baseRevision:immutable.baseRevision,preferences:immutable.preferences}));
    if(!verified())throw requestError(401);
    if(!validPreferenceReceipt(result,session.subject,immutable))throw requestError(502);
    return result;
  };
  send.profile=async input=>{
    const {mutation}=input,session={...input.session};
    const immutable=structuredClone(mutation);
    if(!immutable||Object.keys(immutable).length!==3||!profileRevision(immutable.baseRevision)||!validProfile(immutable.profile,true))throw requestError(400);
    const {result,verified}=await dispatch({...input,session,mutation:immutable},()=>({subject:session.subject,mutationId:immutable.id,baseRevision:immutable.baseRevision,profile:immutable.profile}));
    if(!verified())throw requestError(401);
    if(!validProfileReceipt(result,session.subject,immutable))throw requestError(502);
    return result;
  };
  // Dedicated physical inventory envelope, no fake deck ID or outbox
  // acknowledgement. The Collections connection owns its reviewed command,
  // operation ID and version and must retain them on every ambiguous result.
  send.inventory=async input=>{
    const session={...input.session},operation=input.operation,version=input.version;
    const command=structuredClone(input.command);
    if(!id(operation)||!inventoryVersion(version)||!inventoryCommandShape(command))throw requestError(400);
    const {result,verified}=await dispatch({...input,session,mutation:{id:operation,baseRevision:version,bulk:command.type==='restore-file'}},
      ()=>({subject:session.subject,operation,version,command}),{inventory:true});
    if(!verified())throw requestError(401);
    if(!exact(result,['subject','operation','status','version','replayed'])||result.subject!==session.subject||
      result.operation!==operation||!inventoryVersion(result.version)||typeof result.replayed!=='boolean'||
      !(result.status==='applied'?result.version===version+1:result.status==='conflict'&&result.version!==version))throw requestError(502);
    return result;
  };
  // One exact public printing preparation. This receipt is not a mutation
  // or an outbox acknowledgement. Caller policy may retry the original
  // immutable operation only after successful preparation; no auto-replay.
  send.prepareInventory=async input=>{
    const session={...input.session},printing=input.printing,finish=input.finish;
    if(!id(printing)||!['nonfoil','foil','etched'].includes(finish))throw requestError(400);
    const {result,verified}=await dispatch({...input,session},()=>({subject:session.subject,printing,finish}),{preparation:true});
    if(!verified())throw requestError(401);
    if(!exact(result,['subject','printing','finish','status'])||result.subject!==session.subject||
      result.printing!==printing||result.finish!==finish||result.status!=='ready')throw requestError(502);
    return result;
  };
  return send;
}
