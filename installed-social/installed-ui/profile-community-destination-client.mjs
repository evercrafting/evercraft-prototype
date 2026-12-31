// Profile-only adapter around the admitted shared Community client.
// The common feed/detail/discussion UI keeps its existing transport and
// actions. This adapter fences that UI to the exact profile and, for a
// preview click, to the exact selected publication and revision. It never
// creates a client, obtains a credential or enables an unadmitted feature.
import {projectProfileDeckPreview} from './profile-public-decks.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const uid=value=>typeof value==='string'&&UUID.test(value)?value.toLowerCase():null;
const denied=()=>Object.assign(Error('Public deck is no longer available.'),{status:404,code:'not_found'});
const revoked=error=>[401,403,404].includes(error?.status);

export function createProfileCommunityDestinationClient({client,creatorId,publicationId,revision,
  signal,isCurrent,authorize,onAccessLost}={}){
  const creator=uid(creatorId),direct=publicationId!==undefined,publication=uid(publicationId);
  if(!creator||!client||typeof client.feed!=='function'||typeof client.detail!=='function'||
    !signal||signal.aborted||typeof isCurrent!=='function'||typeof authorize!=='function'||
    typeof onAccessLost!=='function'||(direct&&(!publication||!Number.isSafeInteger(revision)||revision<1)))return null;
  let retired=false,selected=null,selection=0,detailRun=0;
  const known=new Map();
  const current=()=>{try{return !retired&&!signal.aborted&&isCurrent()===true;}catch{return false;}};
  if(!current())return null;
  const lose=()=>{
    if(retired||signal.aborted)return;
    retired=true;selected=null;known.clear();
    onAccessLost();
  };
  function assertCurrent(request){
    if(request?.aborted||signal.aborted)throw new DOMException('Aborted','AbortError');
    if(!current()){lose();throw denied();}
  }
  async function authorized(request){
    assertCurrent(request);
    let granted;
    try{granted=await authorize(request||signal);}
    catch(error){assertCurrent(request);lose();throw error;}
    assertCurrent(request);
    if(granted!==true){lose();throw denied();}
  }
  async function invoke(fn,request){
    assertCurrent(request);
    try{
      const result=await fn();
      assertCurrent(request);
      return result;
    }catch(error){
      assertCurrent(request);
      if(revoked(error))lose();
      throw error;
    }
  }
  const reject=()=>{lose();throw denied();};
  async function feed(filters={},options={}){
    // Direct detail never starts a second feed. Browse retains the selected
    // creator across searches, sort, filters, pagination and return-to-feed.
    if(direct)return reject();
    if(filters.creatorId!==undefined&&uid(filters.creatorId)!==creator)return reject();
    selected=null;selection++;detailRun++;
    await authorized(options.signal);
    const result=await invoke(()=>client.feed({...filters,creatorId:creator},options),options.signal);
    try{projectProfileDeckPreview(result,creator);}
    catch{return reject();}
    for(const row of result.items){
      const id=uid(row.id);
      if(known.has(id)&&known.get(id)!==row.revision)return reject();
      known.set(id,row.revision);
    }
    return result;
  }
  async function detail(value,options={}){
    const id=uid(value),request=options.signal,run=++detailRun;
    if(!id||(direct?id!==publication:!known.has(id)))return reject();
    // A like-count refresh of the same verified publication does not
    // cancel concurrent comments or action receipts in that same view.
    if(selected!==id){selected=null;selection++;}
    const epoch=selection,expectedRevision=direct?revision:known.get(id);
    await authorized(request);
    const result=await invoke(()=>client.detail(id,options),request);
    if(epoch!==selection||run!==detailRun)throw new DOMException('Superseded','AbortError');
    if(uid(result?.id)!==id||uid(result?.creator?.id)!==creator||
      !Number.isSafeInteger(result?.revision)||result.revision<1||
      result.revision!==expectedRevision)return reject();
    selected=id;
    return result;
  }
  // The ordinary common UI may read comments or submit its already-approved
  // actions only for the publication actually reauthorized in this entry.
  // No owner-deck publishing, private library, or separate transport method.
  function publicationAction(name,value,args,request){
    const id=uid(value),epoch=selection;
    assertCurrent(request);
    if(!id||id!==selected)return Promise.reject(denied());
    return invoke(async()=>{
      await authorized(request);
      if(epoch!==selection||selected!==id)throw new DOMException('Superseded','AbortError');
      const result=await client[name](...args);
      if(epoch!==selection||selected!==id)throw new DOMException('Superseded','AbortError');
      return result;
    },request);
  }
  const ports={feed,detail};
  if(typeof client.comments==='function')ports.comments=(id,params={},options={})=>
    publicationAction('comments',id,[id,params,options],options.signal);
  for(const name of ['react','comment','editComment','deleteComment','report']){
    if(typeof client[name]==='function')ports[name]=(params,options={})=>
      publicationAction(name,params?.publicationId,[params,options],options.signal);
  }
  return Object.freeze(ports);
}
