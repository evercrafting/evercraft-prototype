/* Kept unmounted until the exact private Worker and two-account QA pass. */
import {dmMediaFormData,dmMediaMaxBytes} from './dm-media-picker.mjs';

const endpoint='/account/social/media';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const supported=new Set(['image/jpeg','image/png','image/gif']);
const error=(status,message)=>Object.assign(new Error(message),{status});
const fail=status=>error(status,({401:'Sign in to EverCraft again.',403:'This attachment is unavailable.',404:'This attachment is unavailable.',409:'Remove and re-add this attachment before trying again.',413:'Pick a photo or GIF under 4 MB.',415:'Pick a supported JPEG, PNG, or GIF.',429:'Too many uploads. Wait a moment, then try again.'})[status]||'Attachment unavailable. Try again.');

export async function boundedPrivateBody(response,max,signal){
  const declared=response.headers.get('Content-Length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max)) throw fail(502);
  if(!response.body)throw fail(502);
  const reader=response.body.getReader(),chunks=[];
  let size=0;
  const abort=()=>reader.cancel().catch(()=>{});
  signal?.addEventListener('abort',abort,{once:true});
  try{
    signal?.throwIfAborted();
    while(true){
      const next=await reader.read();
      signal?.throwIfAborted();
      if(next.done)break;
      size+=next.value.byteLength;
      if(size>max)throw fail(502);
      chunks.push(next.value);
    }
    if(!size||(declared!==null&&size!==Number(declared)))throw fail(502);
    return chunks;
  }catch(reason){await abort();throw reason;}
  finally{signal?.removeEventListener('abort',abort);reader.releaseLock();}
}

export function privateDmMediaTransport({enabled=false,request}={}){
  if(enabled!==true)return null;
  if(typeof request!=='function')throw TypeError('Verified EverCraft media requester required.');
  // The requester must fix the broker HTTPS origin, use the current verified
  // session, and reject identity changes before returning a response.
  async function invoke(path,options){
    options.signal?.throwIfAborted();
    let response;
    try{response=await request(path,{...options,cache:'no-store',credentials:'omit',redirect:'error'});}
    catch(reason){options.signal?.throwIfAborted();throw fail(reason?.status||503);}
    options.signal?.throwIfAborted();
    if(!response?.ok)throw fail(response?.status||503);
    return response;
  }
  return {
    async send(peer,draft,caption,{signal}={}){
      const body=dmMediaFormData(peer,draft,caption);
      // No text fallback and no automatic write retry. The caller may retry
      // the same immutable attachment/caption with the same client ID.
      const response=await invoke(endpoint,{method:'POST',body,signal});
      if(!/^application\/json\b/i.test(response.headers.get('Content-Type')||''))throw fail(502);
      let packet;
      try{packet=JSON.parse(await new Blob(await boundedPrivateBody(response,2048,signal)).text());}
      catch(reason){signal?.throwIfAborted();throw fail(502);}
      signal?.throwIfAborted();
      if(typeof packet?.messageId!=='string'||!uuid.test(packet.messageId))throw fail(502);
      return packet.messageId;
    },
    async revoke(messageId,{signal}={}){
      if(typeof messageId!=='string'||!uuid.test(messageId))throw fail(404);
      const response=await invoke(endpoint+'/'+messageId,{method:'DELETE',signal});
      if(response.status!==204)throw fail(502);
    },
    // Small private preview (JPEG, a few KB) behind the same authorization as the full image.
    async readThumb(messageId,{signal}={}){
      if(typeof messageId!=='string'||!uuid.test(messageId))throw fail(404);
      const response=await invoke(endpoint+'/'+messageId+'?rendition=thumb',{method:'GET',signal});
      if(response.headers.get('Content-Type')!=='image/jpeg'||!(/(?:^|,|\s)no-store(?:$|,|\s)/i).test(response.headers.get('Cache-Control')||''))throw fail(502);
      const parts=await boundedPrivateBody(response,32*1024,signal);
      signal?.throwIfAborted();
      return new Blob(parts,{type:'image/jpeg'});
    },
    async read(messageId,{signal,reducedMotion=false}={}){
      if(typeof messageId!=='string'||!uuid.test(messageId))throw fail(404);
      const response=await invoke(endpoint+'/'+messageId,{method:'GET',signal});
      const type=response.headers.get('Content-Type');
      if(!supported.has(type)||!(/(?:^|,|\s)no-store(?:$|,|\s)/i).test(response.headers.get('Cache-Control')||''))throw fail(502);
      if(reducedMotion&&type==='image/gif'){await response.body?.cancel().catch(()=>{});signal?.throwIfAborted();return {type,blob:null,animated:true};}
      const parts=await boundedPrivateBody(response,dmMediaMaxBytes,signal);
      signal?.throwIfAborted();
      return {type,blob:new Blob(parts,{type}),animated:type==='image/gif'};
    },
  };
}
