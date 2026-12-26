// Candidate toolbar option only. Do not import until the private Worker is verified.
import {normalizeDmWallpaper} from './dm-wallpaper-messaging.mjs';
const max=512*1024;
// Match the private server's decoded JPEG area limit, not just its byte/edge limits.
const maxOutputPixels=1024*1024;
const pathFor=(peer,group)=>{
  const id=group??peer;
  if(Boolean(group)===Boolean(peer)||typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))throw TypeError('Verified conversation required.');
  return group?'/account/social/group-wallpaper/'+group:'/account/social/wallpaper/'+peer;
};
const error=status=>Object.assign(Error('Could not open the shared wallpaper.'),{status});
const revisionKey='X-Evercraft-Wallpaper-Revision';
const shareHeader='X-Evercraft-Share-Wallpaper';
const revision=response=>{
  const v=response.headers.get(revisionKey);
  if(!v||!/^(0|[1-9][0-9]{0,18})$/.test(v))throw error(502);
  return BigInt(v);
};
async function photo(response,signal){
  const b=response.body?.getReader();
  if(!b||response.headers.get('Content-Type')!=='image/jpeg')throw error(502);
  let n=0;const chunks=[];
  const abort=()=>b.cancel().catch(()=>{});
  signal?.addEventListener('abort',abort,{once:true});
  try{
    signal?.throwIfAborted();
    while(true){
      const p=await b.read();signal?.throwIfAborted();
      if(p.done)break;
      n+=p.value.byteLength;if(n>max)throw error(502);
      chunks.push(p.value);
    }
    if(n<16)throw error(502);
    return new Blob(chunks,{type:'image/jpeg'});
  }catch(e){await abort();throw e;}
  finally{signal?.removeEventListener('abort',abort);b.releaseLock();}
}
export function sharedWallpaperSession({enabled=false,peer,group,request,show,signal}={}){
  if(enabled!==true||signal?.aborted)return null;
  if(typeof request!=='function'||typeof show!=='function')throw TypeError('Verified wallpaper broker required.');
  const path=pathFor(peer,group), lifetime=new AbortController(), at=lifetime.signal;
  let sequence=0, applied=-1n, minimum=-1n, writing=false;
  const close=()=>{lifetime.abort();sequence++;show(null);signal?.removeEventListener('abort',close);};
  signal?.addEventListener('abort',close,{once:true});
  const call=async(method,init={})=>{
    at.throwIfAborted();
    const response=await request(path,{method,signal:at,cache:'no-store',credentials:'omit',redirect:'error',...init});
    at.throwIfAborted();
    if(!response?.ok)throw error(response?.status||503);
    if(!(/(?:^|,|\s)no-store(?:$|,|\s)/i).test(response.headers.get('Cache-Control')||''))throw error(502);
    return response;
  };
  async function refresh(){
    const order=++sequence;
    try{
      const probe=await call('HEAD');
      if(probe.status!==204)throw error(502);
      const observed=revision(probe);
      if(at.aborted||order!==sequence||observed===applied||observed<minimum)return;
      const r=await call('GET');
      if(r.status!==200&&r.status!==204)throw error(502);
      const v=revision(r);
      const next=r.status===204?null:await photo(r,at);
      if(at.aborted||order!==sequence||v<applied||v<minimum||v<observed)return;
      applied=v;show(next);
    }catch(e){
      if(at.aborted||order!==sequence)return;
      if(e.status===401||e.status===403||e.status===404){sequence++;applied=-1n;minimum=-1n;show(null);}
      throw e;
    }
  }
  async function change(method,blob,confirmed){
    if(confirmed!==true||writing)throw TypeError('Confirm the shared change first.');
    if(method==='PUT'&&(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<16||blob.size>max))throw TypeError('Pick a supported photo.');
    writing=true;sequence++;
    try{
      const response=await call(method,{headers:{[shareHeader]:'yes',...(blob&&{'Content-Type':'image/jpeg'})},...(blob&&{body:blob})});
      if(response.status!==204)throw error(502);
      const v=revision(response);if(v>minimum)minimum=v;
      await refresh();
    }catch(e){
      if(!at.aborted&&(e.status===401||e.status===403||e.status===404)){sequence++;applied=-1n;minimum=-1n;show(null);}
      throw e;
    }
    finally{writing=false;}
  }
  return {refresh,share:(blob,{confirmed}={})=>change('PUT',blob,confirmed),clear:({confirmed}={})=>change('DELETE',null,confirmed),close};
}

export function mountSharedWallpaper({menu,canvas,peer,group,request,signal,enabled=false,refreshMs=4000}={}){
  if(enabled!==true||signal?.aborted)return null;
  const doc=menu.ownerDocument, env=doc.defaultView, life=new AbortController(), at=life.signal;
  let previewUrl, appliedUrl, selection, generation=0;
  const release=key=>{if(key)env.URL.revokeObjectURL(key);};
  const session=sharedWallpaperSession({enabled,peer,group,request,signal:at,show:blob=>{
    release(appliedUrl);appliedUrl=blob?env.URL.createObjectURL(blob):undefined;
    if(appliedUrl)canvas.style.setProperty('--dm-shared-wallpaper','url("'+appliedUrl+'")');
    else canvas.style.removeProperty('--dm-shared-wallpaper');
  }});
  const node=(tag,parent,caption='')=>{const e=doc.createElement(tag);e.textContent=caption;parent.append(e);return e;};
  // A group gets its own wording so nobody mistakes a group-wide change for a 1:1 one.
  const copy=group?{pick:'Choose photo for this group',share:'Share with this group',clear:'Clear shared wallpaper',shared:'Shared with this group.',preview:'Only you see this preview until you share it with the group.'}
    :{pick:'Choose photo for this chat',share:'Set for everyone',clear:'Clear shared background',shared:'Shared with this chat.',preview:'Only you see this preview until you set it for everyone.'};
  const section=node('section',menu);node('p',section,'Shared wallpaper');
  const pick=node('button',section,copy.pick);pick.type='button';
  const input=node('input',section);input.type='file';input.accept='image/jpeg,image/png,image/webp,image/gif';input.hidden=true;
  const image=node('img',section);image.alt='Shared wallpaper preview';image.hidden=true;
  const share=node('button',section,copy.share);share.type='button';share.disabled=true;
  const clear=node('button',section,copy.clear);clear.type='button';
  const state=node('p',section);state.setAttribute('role','status');
  const reset=()=>{selection=null;release(previewUrl);previewUrl=undefined;image.removeAttribute('src');image.hidden=true;share.disabled=true;};
  let pending=false;
  const refresh=async()=>{
    if(at.aborted||pending)return;
    pending=true;
    try{await session.refresh();}finally{pending=false;}
  };
  const foreground=()=>{
    if(doc.visibilityState!=='hidden'&&env.navigator.onLine!==false)void refresh().catch(()=>{});
  };
  const timer=env.setInterval(foreground,Math.max(3000,refreshMs));
  doc.addEventListener('visibilitychange',foreground,{signal:at});
  const close=()=>{life.abort();env.clearInterval(timer);reset();section.remove();signal?.removeEventListener('abort',close);};
  signal?.addEventListener('abort',close,{once:true});
  pick.addEventListener('click',()=>{if(!env.EvercraftAttachmentSource?.(pick,input))input.click();},{signal:at});
  input.addEventListener('change',async()=>{
    const f=input.files?.[0];input.value='';if(!f)return;
    const seq=++generation;reset();state.textContent='Preparing photo…';
    try{
      const blob=await normalizeDmWallpaper(f,{env,signal:at,maxOutputBytes:max,maxOutputPixels});
      if(at.aborted||seq!==generation)return;
      selection=blob;previewUrl=env.URL.createObjectURL(blob);image.src=previewUrl;image.hidden=false;share.disabled=false;
      state.textContent=copy.preview;
    }catch(e){if(!at.aborted&&seq===generation)state.textContent=e.message;}
  },{signal:at});
  const run=async(fn,copy)=>{
    pick.disabled=share.disabled=clear.disabled=true;
    try{await fn();if(!at.aborted){reset();state.textContent=copy;}}
    catch{if(!at.aborted)state.textContent='Could not change the shared wallpaper.';}
    finally{if(!at.aborted){pick.disabled=clear.disabled=false;share.disabled=!selection;}}
  };
  share.addEventListener('click',()=>{if(selection)void run(()=>session.share(selection,{confirmed:true}),copy.shared);},{signal:at});
  clear.addEventListener('click',()=>void run(()=>session.clear({confirmed:true}),'Shared wallpaper cleared.'),{signal:at});
  foreground();
  return {refresh,close};
}
