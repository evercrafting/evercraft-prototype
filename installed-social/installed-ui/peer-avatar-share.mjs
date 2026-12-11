import {dmWallpaperLimits} from './dm-wallpaper-messaging.mjs';
// The owner's explicit "Share with friends" control for the profile photo. Choosing or previewing a photo sends
// nothing; only the Share button sends one static JPEG, and Stop sharing sends an empty DELETE. The Worker binds
// both to the verified caller and re-normalizes the photo, so friends see only server-normalized bytes.
// Header-only size read (same as the wallpaper picker), so a photo is never decoded before its pixel count is checked.
function imageDimensions(bytes){
  const b=new Uint8Array(bytes), d=new DataView(bytes);
  const is=(offset,...numbers)=>numbers.every((n,i)=>b[offset+i]===n);
  const four=(offset,word)=>is(offset,...[...word].map(x=>x.charCodeAt(0)));
  if(b.length>=24&&is(0,137,80,78,71,13,10,26,10)&&four(12,'IHDR'))return [d.getUint32(16),d.getUint32(20)];
  if(b.length>=10&&(four(0,'GIF87a')||four(0,'GIF89a')))return [d.getUint16(6,true),d.getUint16(8,true)];
  if(b.length>=30&&four(0,'RIFF')&&four(8,'WEBP')){
    if(four(12,'VP8X')){
      const size=o=>1+b[o]+b[o+1]*256+b[o+2]*65536;
      return [size(24),size(27)];
    }
    if(four(12,'VP8L')&&b[20]===47){
      const n=d.getUint32(21,true);
      return [1+(n&16383),1+((n>>>14)&16383)];
    }
    if(four(12,'VP8 ')&&is(23,157,1,42))return [d.getUint16(26,true)&16383,d.getUint16(28,true)&16383];
  }
  if(is(0,255,216)){
    for(let i=2;i+4<=b.length;){
      if(b[i++]!==255)break;
      while(b[i]===255)i++;
      const m=b[i++];
      if(m===218||m===217||i+2>b.length)break;
      const len=d.getUint16(i);
      if(len<2||i+len>b.length)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)&&len>=8)
        return [d.getUint16(i+5),d.getUint16(i+3)];
      i+=len;
    }
  }
  return null;
}
const shareHeader='X-EverCraft-Share-Avatar';
const maxBytes=512*1024, edge=512;
const ref=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const failure=status=>Object.assign(Error('Could not change your shared profile photo.'),{status});
const closed=()=>new DOMException('Profile closed','AbortError');
const isPrivate=response=>/(?:^|,|\s)no-store(?:$|,|\s)/i.test(response.headers.get('Cache-Control')||'');

export function peerAvatarShareSession({enabled=false,request,signal}={}){
  if(enabled!==true||signal?.aborted)return null;
  if(typeof request!=='function')throw TypeError('Verified avatar broker required.');
  let writing=false;
  const live=()=>{if(signal?.aborted)throw closed();};
  async function write(method,blob,confirmed){
    if(confirmed!==true)throw TypeError('Confirm sharing first.');
    if(writing)throw TypeError('A change is already in progress.');
    if(method==='PUT'&&(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<16||blob.size>maxBytes))
      throw TypeError('Pick a supported photo.');
    live();writing=true;
    try{
      const response=await request({method,signal,headers:{[shareHeader]:'yes'},...(blob&&{body:blob})});
      live();
      if(!response?.ok)throw failure(response?.status||503);
      if(!isPrivate(response))throw failure(502);
      if(method==='DELETE'){if(response.status!==204)throw failure(502);return null;}
      if(response.status!==200||response.headers.get('Content-Type')?.split(';')[0]!=='application/json')throw failure(502);
      const answer=await response.json();live();
      if(answer?.kind!=='photo'||typeof answer.asset_ref!=='string'||!ref.test(answer.asset_ref))throw failure(502);
      return {kind:'photo',asset_ref:answer.asset_ref};
    }finally{writing=false;}
  }
  return {share:(blob,{confirmed}={})=>write('PUT',blob,confirmed),stop:({confirmed}={})=>write('DELETE',null,confirmed)};
}

// Center-cropped square, at most 512 px, JPEG at most 512 KiB. GIFs are refused: animated avatars need the
// server's frame canonicalizer, which is not built, and a silent first-frame grab would surprise the owner.
export async function normalizeAvatarPhoto(file,{env=globalThis,signal}={}){
  const check=()=>{if(signal?.aborted)throw closed();};
  check();
  if(!(file instanceof env.Blob)||file.size<8||file.size>dmWallpaperLimits.input)throw TypeError('Choose a photo under 12 MB.');
  const bytes=await file.arrayBuffer();check();
  const head=new Uint8Array(bytes,0,6);
  if(String.fromCharCode(...head)==='GIF87a'||String.fromCharCode(...head)==='GIF89a')
    throw TypeError('Animated GIFs can’t be shared as your profile photo yet. Choose a still photo.');
  const size=imageDimensions(bytes);
  if(!size)throw TypeError('Choose a JPEG, PNG or WebP photo.');
  if(size.some(n=>n<1)||size[0]*size[1]>dmWallpaperLimits.pixels)throw TypeError('This photo is too large.');
  const source=env.URL.createObjectURL(file), image=new env.Image();
  try{
    await new Promise((resolve,reject)=>{
      const done=(fn,arg)=>{image.onload=image.onerror=null;signal?.removeEventListener('abort',stop);fn(arg);};
      const stop=()=>done(reject,closed());
      image.onload=()=>done(resolve);
      image.onerror=()=>done(reject,TypeError('This photo could not be read.'));
      signal?.addEventListener('abort',stop,{once:true});
      image.src=source;
    });
    check();
    const w=image.naturalWidth,h=image.naturalHeight,side=Math.min(w,h);
    if(side<1||w*h>dmWallpaperLimits.pixels)throw TypeError('This photo is too large.');
    const canvas=env.document.createElement('canvas');
    try{
      canvas.width=canvas.height=Math.min(edge,side);
      const ctx=canvas.getContext('2d',{alpha:false});
      if(!ctx)throw Error('Unable to prepare this photo.');
      ctx.fillStyle='#151a20';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,canvas.width,canvas.height);
      for(const quality of [.86,.72,.58]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        check();
        if(blob?.type==='image/jpeg'&&blob.size>=16&&blob.size<=maxBytes)return blob;
      }
      throw Error('This photo could not be prepared. Try another one.');
    }finally{canvas.width=canvas.height=0;}
  }finally{image.removeAttribute('src');env.URL.revokeObjectURL(source);}
}

// readOwn({signal}) -> the caller's own grant ({kind,asset_ref}) or null; ownPhoto(asset,{signal}) -> Blob.
// localPhoto() -> the photo already on this device's profile (Blob) or null.
export function mountPeerAvatarShare({container,request,readOwn,ownPhoto,localPhoto,signal,enabled=false}={}){
  if(enabled!==true||!container||signal?.aborted)return null;
  const doc=container.ownerDocument, env=doc.defaultView, life=new AbortController(), at=life.signal;
  const session=peerAvatarShareSession({enabled,request,signal:at});
  const urls=new Set();
  const url=blob=>{const u=env.URL.createObjectURL(blob);urls.add(u);return u;};
  const drop=u=>{if(u&&urls.delete(u))env.URL.revokeObjectURL(u);};
  const node=(tag,parent,text,attributes={})=>{const e=doc.createElement(tag);if(text)e.textContent=text;
    for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);parent.append(e);return e;};
  const section=node('section',container,'',{class:'profile-avatar-share','aria-labelledby':'profile-avatar-share-title'});
  node('h3',section,'Profile photo for friends',{id:'profile-avatar-share-title'});
  const sharedState=node('p',section,'Checking what friends see…',{class:'mut'});
  const current=node('img',section,'',{alt:'Photo your friends see',class:'profile-avatar-share-current',hidden:''});
  const preview=node('img',section,'',{alt:'Profile photo preview',class:'profile-avatar-share-preview',hidden:''});
  const tools=node('div',section,'',{class:'prow'});
  const button=(label,cls)=>{const b=node('button',tools,label,{type:'button',class:'btn sm '+cls});return b;};
  const useLocal=typeof localPhoto==='function'?button('Use my profile photo','grow'):null;
  const choose=button('Choose photo','grow');
  const input=node('input',section,'',{type:'file',accept:'image/jpeg,image/png,image/webp',hidden:'','aria-label':'Choose a photo to share with friends'});
  const confirm=button('Share with friends','pri grow');confirm.disabled=true;
  const stop=button('Stop sharing','grow');stop.hidden=true;
  const status=node('p',section,'',{role:'status',class:'mut'});
  let selection=null, generation=0, busy=false, shared=false;
  const setControls=()=>{
    for(const b of [useLocal,choose].filter(Boolean))b.disabled=busy;
    confirm.disabled=busy||!selection;stop.disabled=busy;stop.hidden=!shared;
  };
  const clearPreview=()=>{selection=null;drop(preview.getAttribute('src'));preview.removeAttribute('src');preview.hidden=true;setControls();};
  const showShared=async()=>{
    const seq=++generation;
    try{
      const grant=typeof readOwn==='function'?await readOwn({signal:at}):null;
      if(at.aborted||seq!==generation)return;
      shared=grant?.kind==='photo'&&ref.test(grant.asset_ref||'');
      drop(current.getAttribute('src'));current.removeAttribute('src');current.hidden=true;
      sharedState.textContent=shared?'Shared with friends.':'Not shared. Friends see your initials.';
      if(shared&&typeof ownPhoto==='function'){
        const blob=await ownPhoto(grant.asset_ref,{signal:at});
        if(at.aborted||seq!==generation)return;
        if(blob instanceof env.Blob&&blob.type==='image/jpeg'&&blob.size>0&&blob.size<=maxBytes){current.src=url(blob);current.hidden=false;}
      }
    }catch{
      if(!at.aborted&&seq===generation)sharedState.textContent='Couldn’t check what friends see.';
    }finally{if(!at.aborted)setControls();}
  };
  const select=async source=>{
    const seq=++generation;clearPreview();status.textContent='Preparing photo…';
    try{
      const file=await source();
      if(at.aborted||seq!==generation)return;
      if(!file){status.textContent='Set a profile photo first, or choose one.';return;}
      const blob=await normalizeAvatarPhoto(file,{env,signal:at});
      if(at.aborted||seq!==generation)return;
      selection=blob;preview.src=url(blob);preview.hidden=false;
      status.textContent='Only you see this preview until you share it with friends.';
    }catch(error){
      if(!at.aborted&&seq===generation)status.textContent=error instanceof TypeError?error.message:'This photo could not be prepared. Try another one.';
    }finally{if(!at.aborted)setControls();}
  };
  const run=async(change,done)=>{
    busy=true;setControls();status.textContent='Saving…';
    try{await change();if(at.aborted)return;clearPreview();status.textContent=done;await showShared();}
    catch(error){
      if(at.aborted)return;
      status.textContent=error.status===429?'Too many changes. Try again in a minute.'
        :error.status===401?'Sign in again to change your shared photo.':'Couldn’t change your shared photo. Try again.';
    }finally{if(!at.aborted){busy=false;setControls();}}
  };
  useLocal?.addEventListener('click',()=>void select(async()=>{const b=await localPhoto();return b instanceof env.Blob?b:null;}),{signal:at});
  choose.addEventListener('click',()=>input.click(),{signal:at});
  input.addEventListener('change',()=>{const f=input.files?.[0];input.value='';if(f)void select(async()=>f);},{signal:at});
  confirm.addEventListener('click',()=>{const blob=selection;if(blob)void run(()=>session.share(blob,{confirmed:true}),'Shared with friends. Only your friends can see it.');},{signal:at});
  stop.addEventListener('click',()=>void run(()=>session.stop({confirmed:true}),'Stopped sharing. Friends see your initials.'),{signal:at});
  const close=()=>{life.abort();generation++;for(const u of [...urls])drop(u);section.remove();signal?.removeEventListener('abort',close);};
  signal?.addEventListener('abort',close,{once:true});
  setControls();void showShared();
  return {refresh:showShared,close};
}
