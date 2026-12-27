import {decodeCanonicalVoice, inspectCanonicalVoice, PCM_MAX_BYTES, PCM_TYPE} from './voice-canonical.mjs';

const root='/account/social/voice';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const client=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const group=/^[1-9][0-9]{0,18}$/;
const groupTarget=value=>group.test(value)&&(value.length<19||value<='9223372036854775806');
const error=(status,message)=>Object.assign(new Error(message),{status});
const fail=status=>error(status,({
  400:'This voice message is no longer valid.',
  401:'Sign in to EverCraft again.',
  403:'This voice message is unavailable.',
  404:'This voice message is unavailable.',
  409:'This voice message changed. Record it again.',
  413:'Record a voice message under one minute.',
  415:'This voice message format is unavailable.',
  429:'Too many uploads. Wait a moment, then try again.',
})[status]||'Voice messages are unavailable. Try again.');

const hex=bytes=>Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
async function bounded(response,max,signal){
  const declared=response.headers.get('Content-Length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max))throw fail(502);
  if(!response.body)throw fail(502);
  const reader=response.body.getReader(),parts=[];let size=0;
  const cancel=()=>reader.cancel().catch(()=>{});
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    signal?.throwIfAborted();
    for(;;){
      const next=await reader.read();signal?.throwIfAborted();
      if(next.done)break;
      if(!(next.value instanceof Uint8Array)||(size+=next.value.length)>max)throw fail(502);
      parts.push(next.value);
    }
    if(!size||(declared!==null&&size!==Number(declared)))throw fail(502);
    const bytes=new Uint8Array(size);let offset=0;
    for(const part of parts){bytes.set(part,offset);offset+=part.length;}
    return bytes;
  }catch(reason){await cancel();throw reason;}
  finally{signal?.removeEventListener('abort',cancel);reader.releaseLock();}
}
async function invoke(request,path,options){
  options.signal?.throwIfAborted();
  let response;
  try{response=await request(path,{...options,cache:'no-store',credentials:'omit',redirect:'error'});}
  catch(reason){options.signal?.throwIfAborted();throw fail(reason?.status||503);}
  options.signal?.throwIfAborted();
  if(!response?.ok)throw fail(response?.status||503);
  return response;
}
async function json(response,max,signal){
  if(!/^application\/json\b/i.test(response.headers.get('Content-Type')||''))throw fail(502);
  try{return JSON.parse(new TextDecoder().decode(await bounded(response,max,signal)));}
  catch(reason){signal?.throwIfAborted();if(reason?.status)throw reason;throw fail(502);}
}

export function privateVoiceTransport({enabled=false,request,subtle=globalThis.crypto?.subtle}={}){
  if(enabled!==true)return null;
  if(typeof request!=='function'||typeof subtle?.digest!=='function')throw TypeError('Verified EverCraft voice requester required.');
  const validMessageTarget=(kind,target)=>typeof target==='string'&&(kind==='direct'?uuid.test(target):kind==='group'&&groupTarget(target));
  return Object.freeze({
    async send(kind,target,clientId,blob,{signal}={}){
      if(!['direct','group'].includes(kind)||typeof target!=='string'||!uuid.test(target)||!client.test(clientId)||!(blob instanceof Blob)||blob.type!==PCM_TYPE)throw fail(400);
      const bytes=new Uint8Array(await blob.arrayBuffer());signal?.throwIfAborted();
      if(!inspectCanonicalVoice(bytes))throw fail(415);
      const digest=hex(new Uint8Array(await subtle.digest('SHA-256',bytes)));signal?.throwIfAborted();
      const response=await invoke(request,`${root}/send/${kind}/${target}/${clientId}`,{
        method:'POST',body:new Blob([bytes],{type:PCM_TYPE}),signal,
        headers:{'Content-Type':PCM_TYPE,'X-Content-Sha256':digest},
      });
      const packet=await json(response,512,signal);
      if(!uuid.test(packet?.id)||typeof packet?.replay!=='boolean')throw fail(502);
      return Object.freeze({id:packet.id,replay:packet.replay});
    },
    async metadata(kind,thread,targets,{signal}={}){
      if(!['direct','group'].includes(kind)||!uuid.test(thread)||!Array.isArray(targets)||targets.length<1||targets.length>40||
        new Set(targets).size!==targets.length||targets.some(target=>!validMessageTarget(kind,target)))throw fail(400);
      const response=await invoke(request,root+'/metadata',{
        method:'POST',body:JSON.stringify({kind,thread,targets}),signal,headers:{'Content-Type':'application/json'},
      });
      const packet=await json(response,8192,signal);
      if(!Array.isArray(packet?.data)||packet.data.length>targets.length)throw fail(502);
      const requested=new Set(targets),seen=new Set();
      const data=packet.data.map(row=>{
        if(!row||!requested.has(row.target)||seen.has(row.target)||!uuid.test(row.id)||
          !Number.isInteger(row.durationMs)||row.durationMs<250||row.durationMs>60750)throw fail(502);
        seen.add(row.target);return Object.freeze({target:row.target,id:row.id,durationMs:row.durationMs});
      });
      return Object.freeze(data);
    },
    async read(id,{signal}={}){
      if(!uuid.test(id))throw fail(404);
      const response=await invoke(request,root+'/'+id,{method:'GET',signal});
      if(response.headers.get('Content-Type')!==PCM_TYPE||!/(?:^|,|\s)no-store(?:$|,|\s)/i.test(response.headers.get('Cache-Control')||''))throw fail(502);
      const bytes=await bounded(response,PCM_MAX_BYTES,signal);signal?.throwIfAborted();
      const voice=decodeCanonicalVoice(bytes);
      return Object.freeze({...voice,bytes});
    },
    async revoke(id,{signal}={}){
      if(!uuid.test(id))throw fail(404);
      const response=await invoke(request,root+'/'+id,{method:'DELETE',signal});
      if(response.status!==204)throw fail(502);
    },
  });
}
