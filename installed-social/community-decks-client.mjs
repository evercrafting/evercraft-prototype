// Commander Discovery transport: no independent login, credentials, storage,
// fake feed or independent publication authority. Only mount against an admitted service.
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const HASH=/^[a-f0-9]{64}$/;
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const TAG=/^[a-z0-9][a-z0-9-]{0,63}$/;
const id=x=>typeof x==='string'&&UUID.test(x);
const revision=x=>typeof x==='string'&&HASH.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const text=(x,n,min=0)=>typeof x==='string'&&x.length<=n&&x.trim().length>=min&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(x);
const time=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const exact=(v,required,optional=[])=>object(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
const GUEST=new Set(['admission','feed','detail','comments']);
const analysisReasons=new Set(['canonical-revision-required','deck-incomplete','analysis-not-current','deck-unverified','session-unverified','publication-state-unverified','publication-moderated','public-intent-absent','profile-not-public','construction-not-current','publication-not-confirmed']);
const visibilities=['public','friends','private'];
const visibilityVersion=x=>integer(x)&&x<2147483647;
const safeErrors=new Set(['invalid_request','not_found','not_allowed','profile_not_public','confirmation_required','invalid_text','invalid_parent','incomplete_deck','stale_or_unsupported','stale_publication','invalid_card','sign_in_required','try_again_later','unavailable']);
const error=(status,code='unavailable')=>Object.assign(Error('Community deck request unavailable'),{status,code});
const need=ok=>{if(!ok)throw error(502);};
function creator(x){need(object(x)&&id(x.id)&&text(x.name,80,1));const out={id:x.id,name:x.name};if(x.username!=null){need(typeof x.username==='string'&&/^[a-z0-9_]{3,24}$/.test(x.username));out.username=x.username;}return out;}
function card(x){need(object(x)&&id(x.printingId)&&id(x.oracleId)&&Number.isInteger(x.quantity)&&x.quantity>=1&&x.quantity<=100&&['nonfoil','foil','etched'].includes(x.finish));return {printingId:x.printingId,oracleId:x.oracleId,quantity:x.quantity,finish:x.finish};}
function deck(x,member,detail){
  need(object(x)&&id(x.id)&&integer(x.revision)&&x.revision>0&&x.format==='commander'&&text(x.title,160,1)&&text(x.description,4000)&&time(x.updatedAt)&&time(x.publishedAt)&&Array.isArray(x.commanders)&&x.commanders.length>=1&&x.commanders.length<=2&&Array.isArray(x.colorIdentity)&&x.colorIdentity.length<=5&&new Set(x.colorIdentity).size===x.colorIdentity.length&&x.colorIdentity.every(c=>['W','U','B','R','G'].includes(c)));
  const out={id:x.id,revision:x.revision,format:x.format,creator:creator(x.creator),title:x.title,description:x.description,commanders:x.commanders.map(card),colorIdentity:[...x.colorIdentity],analysis:null,updatedAt:x.updatedAt,publishedAt:x.publishedAt};
  if(x.analysis!=null){
    const a=x.analysis;need(object(a)&&text(a.policyVersion,128,1)&&(a.bracket===null||integer(a.bracket)&&a.bracket>=1&&a.bracket<=5)&&Array.isArray(a.strategyIds)&&a.strategyIds.length<=24&&a.strategyIds.every(t=>typeof t==='string'&&TAG.test(t)));
    out.analysis={policyVersion:a.policyVersion,bracket:a.bracket,strategyIds:[...a.strategyIds]};
    if(a.score!=null){need(Number.isFinite(a.score)&&a.score>0&&a.score<=100&&a.scoreSource==='saved-analysis'&&text(a.scoreModel,64,1)&&typeof a.scoreEngine==='string'&&/^[a-f0-9]{40}$/.test(a.scoreEngine));Object.assign(out.analysis,{score:a.score,scoreSource:a.scoreSource,scoreModel:a.scoreModel,scoreEngine:a.scoreEngine});}
  }
  if(x.trendingThisWeek!=null){need(typeof x.trendingThisWeek==='boolean');out.trendingThisWeek=x.trendingThisWeek;}
  if(x.budget!=null){need(exact(x.budget,['cents','asOf'])&&integer(x.budget.cents)&&x.budget.cents>0&&/^\d{4}-\d{2}-\d{2}$/.test(x.budget.asOf)&&time(x.budget.asOf));out.budget={...x.budget};}
  if(detail){need(Array.isArray(x.cards)&&x.cards.length<=99);out.cards=x.cards.map(card);}
  if(x.counts!=null){need(integer(x.counts.likes)&&integer(x.counts.comments));out.counts={likes:x.counts.likes,comments:x.counts.comments};}
  if(member&&x.viewer!=null){need(typeof x.viewer.liked==='boolean'&&typeof x.viewer.saved==='boolean');out.viewer={liked:x.viewer.liked,saved:x.viewer.saved};}
  return out;
}
function comment(x,member){
  need(object(x)&&id(x.id)&&(x.parentId===null||id(x.parentId))&&text(x.text,2000,1)&&time(x.createdAt)&&integer(x.deckRevision)&&x.deckRevision>0&&typeof x.isCreator==='boolean');
  const out={id:x.id,parentId:x.parentId,creator:creator(x.creator),text:x.text,createdAt:x.createdAt,deckRevision:x.deckRevision,isCreator:x.isCreator};
  for(const k of ['likeCount','replyCount'])if(x[k]!=null){need(integer(x[k]));out[k]=x[k];}
  if(member&&x.liked!=null){need(typeof x.liked==='boolean');out.liked=x.liked;}
  return out;
}
function page(x,map){need(object(x)&&Array.isArray(x.items)&&x.items.length<=50&&(x.next===null||id(x.next)));return {items:x.items.map(map),next:x.next};}
function analyzedResult(x){
  need(object(x));
  if(['published','already-published'].includes(x.status)){need(exact(x,['status']));return {status:x.status};}
  need(exact(x,['status','reason'])&&['not-published','not-completed','retry-required'].includes(x.status)&&analysisReasons.has(x.reason));
  return {status:x.status,reason:x.reason};
}
function result(action,x,member){
  switch(action){
    case 'analyzeComplete':need(member);return analyzedResult(x);
    case 'visibilityState':
      need(member&&exact(x,['revision','visibility','version','active'],['legacySharing'])&&revision(x.revision)&&visibilityVersion(x.version)&&
        (x.visibility==='unknown'?x.version===0:visibilities.includes(x.visibility)&&x.version>0)&&typeof x.active==='boolean'&&
        (!Object.hasOwn(x,'legacySharing')||x.visibility==='unknown'&&['none','shared'].includes(x.legacySharing)));
      // An active but moderated legacy publication is not currently visible,
      // yet can be restored. Keep unset copy neutral instead of claiming Private.
      if(x.active&&x.legacySharing==='none'){
        const {legacySharing,...state}=x;return state;
      }
      return {...x};
    case 'setVisibility':
      need(member&&exact(x,['version','visibility','currentVersion','currentVisibility','publication'])&&visibilityVersion(x.version)&&x.version>0&&
        visibilities.includes(x.visibility)&&visibilityVersion(x.currentVersion)&&x.currentVersion>=x.version&&visibilities.includes(x.currentVisibility)&&
        (x.currentVersion!==x.version||x.currentVisibility===x.visibility));
      return {...x,publication:analyzedResult(x.publication)};
    case 'admission':{
      need(exact(x,['status','generation','policyVersion'],['capabilities'])&&x.status==='admitted'&&id(x.generation)&&text(x.policyVersion,128,1));
      const out={status:x.status,generation:x.generation,policyVersion:x.policyVersion};
      if(Object.hasOwn(x,'capabilities')){
        const c=x.capabilities;
        need(member&&exact(c,['analyzedPublication','disclosedCreation'])&&c.analyzedPublication===true&&typeof c.disclosedCreation==='boolean');
        out.capabilities={analyzedPublication:true,disclosedCreation:c.disclosedCreation};
      }
      return out;
    }
    case 'feed':return page(x,d=>deck(d,member,false));
    case 'detail':return deck(x,member,true);
    // Private friends projection is separate from public publication IDs,
    // feed, and guest details. Do not retain extra fields from this endpoint.
    case 'friendsList':{
      need(member&&exact(x,['creatorId','items','next'])&&id(x.creatorId)&&Array.isArray(x.items)&&x.items.length<=20&&
        (x.next===null||id(x.next)&&x.items.length===20&&x.next===x.items.at(-1)?.deckId));
      const items=x.items.map((d,i)=>{
        need(exact(d,['deckId','title','cardCount','commanders'])&&id(d.deckId)&&text(d.title,160,1)&&integer(d.cardCount)&&d.cardCount<=10000&&
          Array.isArray(d.commanders)&&d.commanders.length<=2&&(!i||x.items[i-1].deckId.toLowerCase()<d.deckId.toLowerCase()));
        return {deckId:d.deckId,title:d.title,cardCount:d.cardCount,commanders:d.commanders.map(c=>{need(exact(c,['printingId','oracleId','quantity','finish']));return card(c);})};
      });
      return {creatorId:x.creatorId,items,next:x.next};
    }
    case 'friendsDetail':
      need(member&&exact(x,['deckId','title','visibility','cards'])&&id(x.deckId)&&
        text(x.title,160,1)&&x.visibility==='friends'&&Array.isArray(x.cards)&&x.cards.length<=100);
      return {deckId:x.deckId,title:x.title,visibility:'friends',cards:x.cards.map(c=>{
        need(exact(c,['printingId','oracleId','quantity','finish','commander'])&&typeof c.commander==='boolean');
        return {...card(c),commander:c.commander};
      })};
    case 'comments':return page(x,c=>comment(c,member));
    case 'ownerState':need(member&&exact(x,['revision','version','active','publicationId'])&&revision(x.revision)&&integer(x.version)&&typeof x.active==='boolean'&&(x.publicationId===null||id(x.publicationId))&&((x.version===0)===(x.publicationId===null))&&(!x.active||x.version>0));return {...x};
    case 'publish':case 'withdraw':need(exact(x,['publicationId','version'])&&id(x.publicationId)&&integer(x.version)&&x.version>0);return {...x};
    case 'comment':case 'editComment':case 'deleteComment':need(exact(x,['commentId'])&&id(x.commentId));return {...x};
    case 'react':need(exact(x,['enabled'])&&typeof x.enabled==='boolean');return {...x};
    case 'report':need(exact(x,['reportId'])&&id(x.reportId));return {...x};
    default:throw error(400,'invalid_request');
  }
}
const fields={
  admission:[[],[]],
  feed:[[],['query','commanderId','creatorId','colors','strategy','bracket','sort','cursor','budgetMaxCents','colorMode']],
  detail:[['publicationId'],[]],friendsDetail:[['deckId'],[]],friendsList:[['creatorId'],['cursor']],comments:[['publicationId'],['parentId','sort','cursor']],
  ownerState:[['deckId'],[]],
  analyzeComplete:[['deckId','confirmedRevision'],[]],
  visibilityState:[['deckId'],[]],
  setVisibility:[['deckId','expectedVersion','visibility','requestId'],[]],
  publish:[['deckId','confirmedRevision','expectedVersion','requestId','visibility'],['description']],
  withdraw:[['publicationId','expectedVersion','requestId'],[]],
  comment:[['publicationId','requestId','text'],['parentId']],
  editComment:[['publicationId','commentId','requestId','text'],[]],
  deleteComment:[['publicationId','commentId','requestId'],[]],
  react:[['publicationId','kind','enabled'],['commentId']],
  report:[['publicationId','reason','requestId'],['commentId','details']]
};
function validate(action,p){
  if(!Object.hasOwn(fields,action)||!exact(p,...fields[action]))return false;
  for(const k of ['publicationId','commanderId','creatorId','parentId','deckId','commentId','requestId','cursor'])if(Object.hasOwn(p,k)&&!id(p[k]))return false;
  if(Object.hasOwn(p,'query')&&!text(p.query,160))return false;
  if(Object.hasOwn(p,'colors')&&(!Array.isArray(p.colors)||p.colors.length>5||new Set(p.colors).size!==p.colors.length||!p.colors.every(c=>['W','U','B','R','G'].includes(c))))return false;
  if(Object.hasOwn(p,'colorMode')&&!['contains','exact'].includes(p.colorMode))return false;
  if(Object.hasOwn(p,'budgetMaxCents')&&(!integer(p.budgetMaxCents)||p.budgetMaxCents<1||p.budgetMaxCents>100000000))return false;
  if(Object.hasOwn(p,'strategy')&&!(typeof p.strategy==='string'&&TAG.test(p.strategy)))return false;
  if(Object.hasOwn(p,'bracket')&&!(integer(p.bracket)&&p.bracket>=1&&p.bracket<=5))return false;
  if(Object.hasOwn(p,'sort')&&!(action==='feed'?['newest','top','weekly','saved']:['newest','top']).includes(p.sort))return false;
  if(Object.hasOwn(p,'text')&&!text(p.text,2000,1)||Object.hasOwn(p,'description')&&!text(p.description,4000)||Object.hasOwn(p,'details')&&!text(p.details,1000))return false;
  if(action==='publish'&&(!revision(p.confirmedRevision)||!integer(p.expectedVersion)||p.visibility!=='public'))return false;
  if(action==='analyzeComplete'&&!revision(p.confirmedRevision))return false;
  if(action==='setVisibility'&&(!visibilityVersion(p.expectedVersion)||!visibilities.includes(p.visibility)))return false;
  if(action==='withdraw'&&(!integer(p.expectedVersion)||p.expectedVersion===0))return false;
  if(action==='react'&&(!['like','save','comment-like'].includes(p.kind)||typeof p.enabled!=='boolean'||(p.kind==='comment-like')!==Object.hasOwn(p,'commentId')))return false;
  if(action==='report'&&!['spam','harassment','inappropriate','other'].includes(p.reason))return false;
  return true;
}
async function boundedJSON(response){
  const reader=response.body?.getReader();if(!reader)throw error(502);
  const decoder=new TextDecoder('utf-8',{fatal:true});let raw='',bytes=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2*1024*1024){await reader.cancel();throw error(502);}raw+=decoder.decode(value,{stream:true});}return JSON.parse(raw+decoder.decode());}
  catch{throw error(502);}finally{reader.releaseLock();}
}
const validScope=s=>object(s)&&integer(s.generation)&&(s.state==='guest'&&s.subject===null||s.state==='member'&&id(s.subject));
const same=(a,b)=>validScope(a)&&validScope(b)&&a.generation===b.generation&&a.subject===b.subject&&a.state===b.state;

// currentContext is the existing account lifecycle's explicit guest/member
// decision and monotonic generation (unknown/pending must not claim guest).
// verifiedSession and sameSession are the existing account client's own ports.
export function createCommunityDeckClient({enabled=false,brokerURL,appOrigin,currentContext,verifiedSession,sameSession,transport=fetch,newId=()=>crypto.randomUUID()}){
  const api=new URL(brokerURL),app=new URL(appOrigin);
  if(api.protocol!=='https:'||api.href!==api.origin+'/'||app.href!==app.origin+'/'||app.protocol!=='https:'||api.origin===app.origin)throw TypeError('Unexpected community service origin');
  const handles=new WeakMap();
  const visibilityHandles=new WeakMap();
  const scope=()=>{const s=currentContext?.();if(enabled!==true)throw error(503);if(!validScope(s))throw error(401,'sign_in_required');return {...s};};
  const fence=(s,signal)=>{if(enabled!==true||signal?.aborted||!same(s,currentContext?.()))throw error(401,'sign_in_required');};
  async function call(action,p,signal,s=scope(),beforeDispatch){
    if(!validate(action,p))throw error(400,'invalid_request');
    const body=JSON.stringify({action:'communityDecks.'+action,...structuredClone(p)});
    if(new TextEncoder().encode(body).length>12288)throw error(413,'invalid_request');
    fence(s,signal);const member=s.state==='member';
    if(!member&&(!GUEST.has(action)||action==='feed'&&p.sort==='saved'))throw error(401,'sign_in_required');
    let active=null,headers={'Content-Type':'application/json'};
    if(member){
      if(typeof verifiedSession!=='function'||typeof sameSession!=='function')throw error(503);
      active=await verifiedSession();fence(s,signal);
      if(!sameSession(active)||!TOKEN.test(active?.access??'')||!TOKEN.test(active?.device??''))throw error(401,'sign_in_required');
      headers={...headers,Authorization:'Bearer '+active.access,'X-EverCraft-Device':active.device};
    }
    const check=()=>{fence(s,signal);if(member&&!sameSession(active))throw error(401,'sign_in_required');};
    check();
    // The automatic publication caller can fence the exact durable delivery
    // after verifiedSession (which may renew asynchronously), not just before
    // constructing this client. It is local-only, never part of the POST body.
    if(beforeDispatch!==undefined){
      if(action!=='analyzeComplete'||typeof beforeDispatch!=='function')throw error(400,'invalid_request');
      if(await beforeDispatch()!==true)throw error(409,'stale_publication');
      check();
    }
    const response=await transport(new URL('/account/community/decks',api),{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers,body,...signal&&{signal}});
    check();const payload=await boundedJSON(response);check();
    if(!response.ok){const code=exact(payload,['error'])&&safeErrors.has(payload.error)?payload.error:'unavailable';throw error(response.status,code);}
    need(response.status===200&&exact(payload,['data']));const value=result(action,payload.data,member);
    if(action==='detail')need(value.id===p.publicationId);
    if(action==='friendsDetail')need(value.deckId===p.deckId);
    if(action==='friendsList')need(value.creatorId===p.creatorId&&(!p.cursor||value.items.every(d=>d.deckId.toLowerCase()>p.cursor.toLowerCase())));
    if(action==='comments')need(value.items.every(c=>c.parentId===(p.parentId??null)));
    if(action==='editComment'||action==='deleteComment')need(value.commentId===p.commentId);
    if(action==='react')need(value.enabled===p.enabled);
    check();return value;
  }
  async function preparePublication(deckId,{signal}={}){
    const s=scope();const state=await call('ownerState',{deckId},signal,s);fence(s,signal);
    const handle=Object.freeze({deckId,revision:state.revision,version:state.version,active:state.active,publicationId:state.publicationId});
    handles.set(handle,{scope:s,state,selection:deckId,pending:null,finished:false});return handle;
  }
  async function confirm(handle,kind,options){
    const entry=handles.get(handle),signal=options?.signal;
    if(!entry||options?.confirmed!==true||entry.finished)throw error(400,'confirmation_required');
    fence(entry.scope,signal);
    if(kind==='withdraw'&&(!entry.state.active||!entry.state.publicationId))throw error(400,'confirmation_required');
    const description=kind==='publish'?(options.description??''):'';
    if(!text(description,4000))throw error(400,'invalid_request');
    if(!entry.pending){
      const requestId=newId();if(!id(requestId))throw error(503);
      const params=kind==='publish'?{deckId:entry.selection,confirmedRevision:entry.state.revision,expectedVersion:entry.state.version,requestId,visibility:'public',description}:{publicationId:entry.state.publicationId,expectedVersion:entry.state.version,requestId};
      entry.pending=Object.freeze({kind,description,params:Object.freeze(params)});
    }
    if(entry.pending.kind!==kind||entry.pending.description!==description)throw error(409,'stale_publication');
    if(entry.running)throw error(409,'stale_publication');
    entry.running=true;
    try{
      const value=await call(kind,entry.pending.params,signal,entry.scope);fence(entry.scope,signal);
      need(value.version===entry.state.version+1&&(!entry.state.publicationId||value.publicationId===entry.state.publicationId));
      entry.finished=true;return value;
    }catch(e){if(e.status===409)entry.finished=true;throw e;}finally{entry.running=false;}
  }
  async function prepareVisibility(deckId,{signal,reusable=false}={}){
    const s=scope(),state=await call('visibilityState',{deckId},signal,s);fence(s,signal);
    const handle=Object.freeze({deckId,...state});visibilityHandles.set(handle,{scope:s,state,deckId,reusable:reusable===true});
    return handle;
  }
  async function confirmVisibility(handle,{visibility,signal}={}){
    const entry=visibilityHandles.get(handle);
    if(!entry||!visibilities.includes(visibility))throw error(400,'confirmation_required');
    fence(entry.scope,signal);
    // The shared sheet stays open after a confirmed change. A new explicit
    // choice starts from that confirmed version; the server still checks CAS.
    if(entry.finished&&entry.reusable&&entry.completed&&!entry.running&&entry.params.visibility!==visibility){
      const previous=entry.completed;
      if(previous.currentVersion!==previous.version)throw error(409,'stale_publication');
      entry.state={...entry.state,version:previous.version};
      entry.params=null;entry.completed=null;entry.finished=false;
    }
    if(entry.finished)throw error(400,'confirmation_required');
    if(!entry.params){
      const requestId=newId();if(!id(requestId))throw error(503);
      entry.params=Object.freeze({deckId:entry.deckId,expectedVersion:entry.state.version,visibility,requestId});
    }
    // A lost-response retry must replay the same explicit choice, never
    // silently select another mode or overwrite a later version.
    if(entry.running||entry.params.visibility!==visibility)throw error(409,'stale_publication');
    entry.running=true;
    try{
      const value=await call('setVisibility',entry.params,signal,entry.scope);fence(entry.scope,signal);
      need(value.version===entry.state.version+1&&value.visibility===visibility);
      entry.finished=true;entry.completed=value;return value;
    }catch(e){if(e.status===409)entry.finished=true;throw e;}finally{entry.running=false;}
  }
  return Object.freeze({
    admission:({signal}={})=>call('admission',{},signal),
    feed:(params={},options={})=>call('feed',params,options.signal),
    detail:(publicationId,{signal}={})=>call('detail',{publicationId},signal),
    // Server verifies the accepted friendship and current visibility on
    // every read. This is never a fallback from failed public detail.
    friendsDetail:(deckId,{signal}={})=>call('friendsDetail',{deckId},signal),
    friendsList:(creatorId,{cursor,signal}={})=>call('friendsList',{creatorId,...cursor!==undefined&&{cursor}},signal),
    comments:(publicationId,params={},options={})=>call('comments',{...params,publicationId},options.signal),
    preparePublication,
    // An exact canonical readback only; the server still owns authorization,
    // current legality, analysis completion, visibility and publication CAS.
    analyzeComplete:(deckId,confirmedRevision,{signal,beforeDispatch}={})=>call('analyzeComplete',{deckId,confirmedRevision},signal,undefined,beforeDispatch),
    prepareVisibility,confirmVisibility,
    confirmPublication:(handle,options)=>confirm(handle,'publish',options),
    confirmWithdrawal:(handle,options)=>confirm(handle,'withdraw',options),
    comment:(params,{signal}={})=>call('comment',params,signal),
    editComment:(params,{signal}={})=>call('editComment',params,signal),
    deleteComment:(params,{signal}={})=>call('deleteComment',params,signal),
    react:(params,{signal}={})=>call('react',params,signal),
    report:(params,{signal}={})=>call('report',params,signal)
  });
}
