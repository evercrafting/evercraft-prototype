/* Candidate group attachment wire contract; no production requester or flag.
   Reuse direct-media preparation and bounded response reads, never the direct
   message participant endpoint. Every operation is scoped to a single group. */
import {dmMediaMaxBytes,dmPhotoOutput,dmThumbMaxBytes,inspectDmMedia} from './dm-media-picker.mjs';
import {boundedPrivateBody} from './dm-media-transport.mjs';

const root='/account/social/group-media/';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const types=new Set(['image/jpeg','image/png','image/gif']);
const fail=(status,message='Group attachment unavailable. Try again.')=>Object.assign(new Error(message),{status});
const groupId=id=>typeof id==='string'&&uuid.test(id);
const sequence=seq=>Number.isSafeInteger(seq)&&seq>0;
const noStore=response=>(response.headers.get('Cache-Control')||'').split(',').some(value=>value.trim().toLowerCase()==='no-store');
const pixelLimit=25*1024*1024;
const keysAre=(obj,keys)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));

export function groupMediaPath(group,seq,thumb=false){
  if(!groupId(group)||seq!==undefined&&!sequence(seq)||thumb&&seq===undefined)
    throw fail(400,'Invalid group attachment reference.');
  return root+group+(seq===undefined?'':'/'+seq)+(thumb?'?rendition=thumb':'');
}

// Intended for the existing verified requester when the server's independent
// group capability is approved. Never allow absolute URLs, arbitrary query
// parameters, foreign direct-message paths, or writes disguised as reads.
export function isGroupMediaRequest(path,{method,body}={}){
  if(typeof path!=='string'||!path.startsWith(root))return false;
  const rest=path.slice(root.length);
  const upload=groupId(rest)&&method==='POST'&&body instanceof FormData;
  if(upload){
    const fields=[...body.keys()];
    if(fields.some(key=>!['clientId','caption','file','thumb'].includes(key))||new Set(fields).size!==fields.length)return false;
    const file=body.get('file'),caption=body.get('caption'),thumb=body.get('thumb');
    return groupId(body.get('clientId'))&&
      (caption===null||typeof caption==='string'&&caption.length<=2000)&&
      file instanceof Blob&&['image/jpeg','image/gif'].includes(file.type)&&file.size>0&&
      file.size<=(file.type==='image/jpeg'?dmPhotoOutput.bytes:dmMediaMaxBytes)&&
      (thumb===null||thumb instanceof Blob&&thumb.type==='image/jpeg'&&thumb.size>0&&thumb.size<=dmThumbMaxBytes);
  }
  if(body!==undefined||!['GET','DELETE'].includes(method))return false;
  const [reference,query,...extra]=rest.split('?');
  if(extra.length||query!==undefined&&(query!=='rendition=thumb'||method!=='GET'))return false;
  const [group,seq,...segments]=reference.split('/');
  return !segments.length&&groupId(group)&&/^[1-9][0-9]{0,15}$/.test(seq||'')&&sequence(Number(seq));
}

// Metadata must come from the access-checked group message response, never
// from a message body, URL, caption or arbitrary client-selected object key.
export function verifiedGroupMediaMetadata(group,value){
  if(!groupId(group)||!keysAre(value,['groupId','seq','type','width','height'])||
    value.groupId!==group||!sequence(value.seq)||!types.has(value.type)||
    !Number.isSafeInteger(value.width)||!Number.isSafeInteger(value.height)||
    value.width<1||value.height<1||value.width*value.height>pixelLimit)
    throw fail(502,'Invalid group attachment metadata.');
  return Object.freeze({groupId:group,seq:value.seq,type:value.type,width:value.width,height:value.height});
}

export async function groupMediaFormData(draft,caption=''){
  if(!draft||!groupId(draft.clientId)||typeof caption!=='string'||caption.length>2000||
    !(draft.file instanceof Blob)||!['image/jpeg','image/gif'].includes(draft.type)||
    draft.file.type!==draft.type||draft.file.size<1||
    draft.file.size>(draft.type==='image/jpeg'?dmPhotoOutput.bytes:dmMediaMaxBytes))
    throw fail(400,'Choose a supported prepared photo or GIF.');
  const validType=await inspectDmMedia(draft.file).catch(()=>null);
  if(validType!==draft.type)throw fail(415,'Choose a supported prepared photo or GIF.');
  const form=new FormData();
  form.set('clientId',draft.clientId);
  if(caption.trim())form.set('caption',caption.trim());
  form.set('file',draft.file.slice(0,draft.file.size,draft.type),'attachment.'+(draft.type==='image/gif'?'gif':'jpg'));
  if(draft.thumb instanceof Blob&&draft.thumb.type==='image/jpeg'&&draft.thumb.size>0&&draft.thumb.size<=dmThumbMaxBytes&&
    await inspectDmMedia(draft.thumb).catch(()=>null)==='image/jpeg')
    form.set('thumb',draft.thumb,'preview.jpg');
  return form;
}

export function privateGroupMediaTransport({enabled=false,request}={}){
  if(enabled!==true)return null;
  if(typeof request!=='function')throw TypeError('A verified group attachment requester is required.');
  async function invoke(path,options){
    options.signal?.throwIfAborted();
    if(!isGroupMediaRequest(path,options))throw fail(400);
    let response;
    try{response=await request(path,{...options,cache:'no-store',credentials:'omit',redirect:'error'});}
    catch(reason){options.signal?.throwIfAborted();throw fail(reason?.status||503);}
    if(options.signal?.aborted){await response?.body?.cancel().catch(()=>{});options.signal.throwIfAborted();}
    if(!response?.ok){await response?.body?.cancel().catch(()=>{});throw fail(response?.status||503);}
    if(!noStore(response)){await response.body?.cancel().catch(()=>{});throw fail(502);}
    return response;
  }
  async function bounded(response,max,signal){
    try{return await boundedPrivateBody(response,max,signal);}
    catch(reason){await response.body?.cancel().catch(()=>{});throw reason;}
  }
  return Object.freeze({
    async send(group,draft,caption,{signal}={}){
      const path=groupMediaPath(group);
      signal?.throwIfAborted();
      const body=await groupMediaFormData(draft,caption);
      // The caller must retain the same prepared draft/clientId for any
      // explicit retry. There is no fallback to the text or direct-media lane.
      const response=await invoke(path,{method:'POST',body,signal});
      if(!/^application\/json\b/i.test(response.headers.get('Content-Type')||'')){
        await response.body?.cancel().catch(()=>{});throw fail(502);
      }
      let value;
      try{value=JSON.parse(await new Blob(await bounded(response,2048,signal)).text());}
      catch(reason){signal?.throwIfAborted();throw fail(reason?.status===401?401:502);}
      signal?.throwIfAborted();
      if(!keysAre(value,['groupId','seq'])||value.groupId!==group||!sequence(value.seq))throw fail(502);
      return value.seq;
    },
    async readThumb(group,metadata,{signal}={}){
      const item=verifiedGroupMediaMetadata(group,metadata);
      const response=await invoke(groupMediaPath(group,item.seq,true),{method:'GET',signal});
      if(response.headers.get('Content-Type')!=='image/jpeg'){
        await response.body?.cancel().catch(()=>{});throw fail(502);
      }
      const blob=new Blob(await bounded(response,32*1024,signal),{type:'image/jpeg'});
      signal?.throwIfAborted();
      if(await inspectDmMedia(blob).catch(()=>null)!=='image/jpeg')throw fail(502);
      signal?.throwIfAborted();return blob;
    },
    async read(group,metadata,{signal,reducedMotion=false}={}){
      const item=verifiedGroupMediaMetadata(group,metadata);
      const response=await invoke(groupMediaPath(group,item.seq),{method:'GET',signal});
      if(response.headers.get('Content-Type')!==item.type){
        await response.body?.cancel().catch(()=>{});throw fail(502);
      }
      if(reducedMotion&&item.type==='image/gif'){
        await response.body?.cancel().catch(()=>{});signal?.throwIfAborted();
        return {type:item.type,blob:null,animated:true};
      }
      const blob=new Blob(await bounded(response,dmMediaMaxBytes,signal),{type:item.type});
      signal?.throwIfAborted();
      if(await inspectDmMedia(blob).catch(()=>null)!==item.type)throw fail(502);
      signal?.throwIfAborted();
      return {type:item.type,blob,animated:item.type==='image/gif'};
    },
    async revoke(group,metadata,{signal}={}){
      const item=verifiedGroupMediaMetadata(group,metadata);
      // Authorship, active membership, report freeze, and storage cleanup
      // remain mandatory server decisions; this only binds the target.
      const response=await invoke(groupMediaPath(group,item.seq),{method:'DELETE',signal});
      if(response.status!==204){await response.body?.cancel().catch(()=>{});throw fail(502);}
    },
  });
}
