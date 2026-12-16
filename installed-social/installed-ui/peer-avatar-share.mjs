import {dmWallpaperLimits} from './dm-wallpaper-messaging.mjs';
// The owner's explicit "Share with friends" control for the profile picture. Choosing or previewing sends nothing;
// only the Share button sends one JPEG the phone prepared, or the picked GIF unchanged, and Stop sharing sends an empty
// DELETE. The Worker binds both to the verified caller, re-normalizes a photo, canonicalizes a GIF and renders its
// still itself, so friends see only server-produced bytes.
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
// Animated picture bounds, the same as the Worker's (it re-checks every one and decodes every frame itself).
export const avatarGifLimits=Object.freeze({bytes:512*1024,edge:512,frames:60,decodedPixels:512*512*32});
const gifTooLarge='This GIF is too large. Use one up to 512 × 512 px, 60 frames and 512 KB.';
// Block walk only (no decode): canvas size and frame count, or null when the framing is broken.
export function gifFacts(bytes){
  const b=new Uint8Array(bytes);
  if(b.length<14||!['GIF87a','GIF89a'].includes(String.fromCharCode(...b.subarray(0,6))))return null;
  const width=b[6]|b[7]<<8,height=b[8]|b[9]<<8,table=flags=>flags&128?3*(2<<(flags&7)):0;
  let i=13+table(b[10]),frames=0;
  const blocks=()=>{for(;;){if(i>=b.length)return false;const n=b[i++];if(!n)return true;i+=n;}};
  while(i<b.length){
    const tag=b[i++];
    if(tag===0x3b)return i===b.length&&frames>0&&width>0&&height>0?{width,height,frames}:null;
    if(tag===0x21){i++;if(!blocks())return null;continue;}
    if(tag!==0x2c||i+9>b.length)return null;
    i+=9+table(b[i+8])+1;
    if(!blocks())return null;
    frames++;
  }
  return null;
}
const motionReduced=env=>Boolean(env.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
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
    const gif=blob?.type==='image/gif';
    if(method==='PUT'&&(!(blob instanceof Blob)||!(blob.type==='image/jpeg'||gif)||blob.size<16||blob.size>(gif?avatarGifLimits.bytes:maxBytes)))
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
      const kind=gif?'uploaded_gif':'photo';
      if(answer?.kind!==kind||typeof answer.asset_ref!=='string'||!ref.test(answer.asset_ref))throw failure(502);
      return {kind,asset_ref:answer.asset_ref};
    }finally{writing=false;}
  }
  return {share:(blob,{confirmed}={})=>write('PUT',blob,confirmed),stop:({confirmed}={})=>write('DELETE',null,confirmed)};
}

// A GIF is checked against the animated bounds and returned unchanged (never re-encoded or cut to one frame).
async function admitAvatarGif(bytes,{env,signal,check}){
  const facts=gifFacts(bytes);
  if(!facts)throw TypeError('This GIF could not be read.');
  if(bytes.byteLength>avatarGifLimits.bytes||facts.width>avatarGifLimits.edge||facts.height>avatarGifLimits.edge||
     facts.frames>avatarGifLimits.frames||facts.frames*facts.width*facts.height>avatarGifLimits.decodedPixels)throw TypeError(gifTooLarge);
  const blob=new env.Blob([bytes],{type:'image/gif'}),source=env.URL.createObjectURL(blob),image=new env.Image();
  try{
    await new Promise((resolve,reject)=>{
      const done=(fn,arg)=>{image.onload=image.onerror=null;signal?.removeEventListener('abort',stop);fn(arg);};
      const stop=()=>done(reject,closed());
      image.onload=()=>done(resolve);
      image.onerror=()=>done(reject,TypeError('This GIF could not be read.'));
      signal?.addEventListener('abort',stop,{once:true});
      image.src=source;
    });
    check();
  }finally{image.removeAttribute('src');env.URL.revokeObjectURL(source);}
  return blob;
}

// Center-cropped square, at most 512 px, JPEG at most 512 KiB; or an animated GIF within avatarGifLimits, unchanged.
export async function normalizeAvatarPhoto(file,{env=globalThis,signal}={}){
  const check=()=>{if(signal?.aborted)throw closed();};
  check();
  if(!(file instanceof env.Blob)||file.size<8||file.size>dmWallpaperLimits.input)throw TypeError('Choose a photo under 12 MB.');
  const bytes=await file.arrayBuffer();check();
  const head=new Uint8Array(bytes,0,6);
  if(String.fromCharCode(...head)==='GIF87a'||String.fromCharCode(...head)==='GIF89a')
    return admitAvatarGif(bytes,{env,signal,check});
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

// Reduced Motion preview of a picked GIF: its first frame drawn once (shown on this phone only, never sent).
async function stillPreview(blob,env){
  const source=env.URL.createObjectURL(blob),image=new env.Image();
  try{
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=source;});
    const canvas=env.document.createElement('canvas');
    try{
      canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      canvas.getContext('2d').drawImage(image,0,0);
      return await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    }finally{canvas.width=canvas.height=0;}
  }finally{image.removeAttribute('src');env.URL.revokeObjectURL(source);}
}

// readOwn({signal}) -> the caller's own grant ({kind,asset_ref}) or null;
// ownPhoto(asset,{signal,still}) -> Blob (still: the server's JPEG still of an animated picture).
// Only a photo the owner picks here can be shared: the device-local profile photo is never read or sent.
export function mountPeerAvatarShare({container,request,readOwn,ownPhoto,signal,enabled=false,compact=false,picker,pickerButton}={}){
  if(enabled!==true||!container||signal?.aborted)return null;
  const doc=container.ownerDocument, env=doc.defaultView, life=new AbortController(), at=life.signal;
  const session=peerAvatarShareSession({enabled,request,signal:at});
  const urls=new Set();
  const url=blob=>{const u=env.URL.createObjectURL(blob);urls.add(u);return u;};
  const drop=u=>{if(u&&urls.delete(u))env.URL.revokeObjectURL(u);};
  const node=(tag,parent,text,attributes={})=>{const e=doc.createElement(tag);if(text)e.textContent=text;
    for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);parent.append(e);return e;};
  const section=node('section',container,'',{class:'profile-avatar-share',...(compact?{'aria-label':'Friend visibility'}:{'aria-labelledby':'profile-avatar-share-title'})});
  if(!compact)node('h3',section,'Profile photo for friends',{id:'profile-avatar-share-title'});
  const sharedState=node('p',section,'Checking what friends see…',{class:'mut'});
  const current=node('img',section,'',{alt:'Photo your friends see',class:'profile-avatar-share-current',hidden:''});
  const preview=node('img',section,'',{alt:'Profile photo preview',class:'profile-avatar-share-preview',hidden:''});
  const tools=node('div',section,'',{class:'prow'});
  const button=(label,cls)=>{const b=node('button',tools,label,{type:'button',class:'btn sm '+cls});return b;};
  const choose=compact?pickerButton:button('Choose photo or GIF','grow');
  const input=compact?picker:node('input',section,'',{type:'file',accept:'image/jpeg,image/png,image/webp,image/gif',hidden:'','aria-label':'Choose a photo or GIF to share with friends'});
  const confirm=button('Share with friends','pri grow');confirm.disabled=true;
  const stop=button('Stop sharing','grow');stop.hidden=true;
  const status=node('p',section,'',{role:'status',class:'mut'});
  let selection=null, generation=0, readGeneration=0, busy=false, shared=false;
  const setControls=()=>{
    if(choose)choose.disabled=busy;
    confirm.disabled=busy||!selection;confirm.hidden=compact&&!selection;stop.disabled=busy;stop.hidden=!shared;
  };
  const clearPreview=()=>{selection=null;drop(preview.getAttribute('src'));preview.removeAttribute('src');preview.hidden=true;setControls();};
  const showShared=async()=>{
    const seq=++readGeneration;
    try{
      const grant=typeof readOwn==='function'?await readOwn({signal:at}):null;
      if(at.aborted||seq!==readGeneration)return;
      shared=(grant?.kind==='photo'||grant?.kind==='uploaded_gif')&&ref.test(grant.asset_ref||'');
      drop(current.getAttribute('src'));current.removeAttribute('src');current.hidden=true;
      sharedState.textContent=shared?'Shared with friends.':'Not shared. Friends see your initials.';
      if(shared&&typeof ownPhoto==='function'){
        const animated=grant.kind==='uploaded_gif',still=animated&&motionReduced(env);
        const blob=await ownPhoto(grant.asset_ref,{signal:at,still});
        if(at.aborted||seq!==readGeneration)return;
        const type=animated&&!still?'image/gif':'image/jpeg',limit=still?128*1024:maxBytes;
        if(blob instanceof env.Blob&&blob.type===type&&blob.size>0&&blob.size<=limit){current.src=url(blob);current.hidden=false;}
      }
    }catch{
      if(!at.aborted&&seq===readGeneration)sharedState.textContent='Couldn’t check what friends see.';
    }finally{if(!at.aborted)setControls();}
  };
  const select=async source=>{
    const seq=++generation;clearPreview();status.textContent='Preparing photo…';
    try{
      const file=await source();
      if(at.aborted||seq!==generation)return;
      const blob=await normalizeAvatarPhoto(file,{env,signal:at});
      if(at.aborted||seq!==generation)return;
      const shown=blob.type==='image/gif'&&motionReduced(env)?await stillPreview(blob,env):blob;
      if(at.aborted||seq!==generation)return;
      if(!(shown instanceof env.Blob))throw TypeError('This GIF could not be read.');
      selection=blob;preview.src=url(shown);preview.hidden=false;
      status.textContent=compact&&blob.type==='image/gif'?'This uploaded GIF can be shared with friends. It won’t replace your photo on this device.':'Only you see this preview until you share it with friends.';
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
  if(!compact)choose.addEventListener('click',()=>input.click(),{signal:at});
  const accept=input?.getAttribute('accept');
  if(compact&&input)input.accept=[accept,'image/gif'].filter(Boolean).join(',');
  input?.addEventListener('change',event=>{
    const f=input.files?.[0];
    if(!compact)input.value='';
    if(f&&!busy){
      if(compact)event.evercraftFriendAvatarPreview=true;
      void select(async()=>f);
    }
  },{signal:at,capture:compact});
  confirm.addEventListener('click',()=>{const blob=selection;if(blob&&!busy)void run(()=>session.share(blob,{confirmed:true}),'Shared with friends. Only your friends can see it.');},{signal:at});
  stop.addEventListener('click',()=>{if(!busy)void run(()=>session.stop({confirmed:true}),'Stopped sharing. Friends see your initials.');},{signal:at});
  const close=()=>{life.abort();generation++;
    if(compact&&input){if(accept===null)input.removeAttribute('accept');else input.setAttribute('accept',accept);}for(const u of [...urls])drop(u);section.remove();signal?.removeEventListener('abort',close);};
  signal?.addEventListener('abort',close,{once:true});
  setControls();void showShared();
  return {refresh:showShared,close};
}
