/* Do not mount in production until the private installed media capability is verified. */
import {normalizeDmWallpaper} from './dm-wallpaper-messaging.mjs';
export const dmMediaMaxBytes=4*1024*1024;
// Photos (JPEG/PNG) are resized on the phone to what the private server accepts: a JPEG of at most 1280 px on the
// long edge, 1 MP and 512 KB. A camera photo (12 MP, several MB) would otherwise be refused, and the smaller upload is
// much faster on mobile data. GIFs are sent as they are (still capped at 4 MiB) so they keep their animation.
export const dmPhotoInputMaxBytes=12*1024*1024, dmPhotoOutput=Object.freeze({bytes:512*1024,pixels:1024*1024});
export const prepareDmPhoto=(file,{env=globalThis,signal}={})=>normalizeDmWallpaper(file,{env,signal,maxOutputBytes:dmPhotoOutput.bytes,maxOutputPixels:dmPhotoOutput.pixels});
export const dmMediaAccept='image/jpeg,image/png,image/gif';
const png=[137,80,78,71,13,10,26,10];
function match(bytes,values){return values.every((v,i)=>bytes[i]===v);}
export async function inspectDmMedia(file){
  if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>dmPhotoInputMaxBytes)
    throw new TypeError('Pick a photo under 12 MB or a GIF under 4 MB.');
  const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
  const type=match(bytes,png)?'image/png':
    match(bytes,[255,216,255])?'image/jpeg':
    (match(bytes,[71,73,70,56,55,97])||match(bytes,[71,73,70,56,57,97]))?'image/gif':'';
  if(!type||(file.type&&file.type!=='application/octet-stream'&&file.type.toLowerCase()!==type))
    throw new TypeError('Pick a JPEG, PNG, or GIF.');
  if(type==='image/gif'&&file.size>dmMediaMaxBytes)throw new TypeError('Pick a GIF under 4 MB.');
  return type;
}
export const dmThumbEdge=240, dmThumbMaxBytes=20*1024;
// Natural size and a small JPEG preview, made on the phone so the receiver can show something at once.
// Best effort: any failure just means no preview or unknown size, never a failed send.
export async function measureDmMedia(file,{env=globalThis}={}){
  try{
    if(typeof env.createImageBitmap!=='function')return null;
    const bitmap=await env.createImageBitmap(file);
    const width=bitmap.width,height=bitmap.height;
    let thumb=null;
    try{
      const scale=Math.min(1,dmThumbEdge/Math.max(width,height));
      const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
      const canvas=env.OffscreenCanvas?new env.OffscreenCanvas(w,h):Object.assign(env.document.createElement('canvas'),{width:w,height:h});
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);
      for(const quality of [0.6,0.45,0.3]){
        const blob=canvas.convertToBlob?await canvas.convertToBlob({type:'image/jpeg',quality}):await new Promise(r=>canvas.toBlob(r,'image/jpeg',quality));
        if(blob&&blob.type==='image/jpeg'&&blob.size<=dmThumbMaxBytes){thumb=blob;break;}
      }
    }catch{/* no preview */}
    bitmap.close?.();
    return Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0?{width,height,thumb}:null;
  }catch{return null;}
}
export function dmMediaDraft({objectUrls=URL,makeId=()=>crypto.randomUUID(),measure=measureDmMedia,prepare=prepareDmPhoto}={}){
  let version=0,current=null;
  const release=()=>{if(current?.url)objectUrls.revokeObjectURL(current.url);current=null;};
  return {
    get current(){return current;},
    async choose(file,{animate=true}={}){
      if(!file)return current;
      const request=++version;
      let type;
      try{type=await inspectDmMedia(file);}catch(error){if(request!==version)return current;throw error;}
      if(request!==version)return current;
      if(type!=='image/gif'){
        let photo;
        try{photo=await prepare(file);}catch(error){if(request!==version)return current;throw new TypeError(error instanceof TypeError?error.message:'This photo could not be prepared. Try another one.');}
        if(request!==version)return current;
        if(!(photo instanceof Blob)||photo.type!=='image/jpeg'||photo.size<=0||photo.size>dmPhotoOutput.bytes)throw new TypeError('This photo could not be prepared. Try another one.');
        file=photo;type='image/jpeg';
      }
      release();
      const view=(!animate&&type==='image/gif')?null:objectUrls.createObjectURL(file);
      const info=await measure(file).catch(()=>null);
      if(request!==version){if(view)objectUrls.revokeObjectURL(view);return current;}
      current=Object.freeze({file,type,clientId:makeId(),url:view,width:info?.width??null,height:info?.height??null,thumb:info?.thumb??null});
      return current;
    },
    clear(){version++;release();}
  };
}
export function dmMediaFormData(peer,draft,caption=''){
  const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  if(!uuid.test(peer||'')||!uuid.test(draft?.clientId||'')||!draft.file||caption.length>2000)
    throw new TypeError('This attachment cannot be sent.');
  const form=new FormData();
  form.set('peer',peer);
  form.set('clientId',draft.clientId);
  if(caption.trim())form.set('caption',caption.trim());
  // The server owns normalization. Local preview does not certify uploaded bytes.
  const ext={'image/jpeg':'jpg','image/png':'png','image/gif':'gif'}[draft.type];
  if(!ext)throw new TypeError('This attachment cannot be sent.');
  // Match validated bytes to the server MIME and never send a phone filename.
  form.set('file',draft.file.slice(0,draft.file.size,draft.type),'attachment.'+ext);
  // Optional small preview; the server re-encodes it and drops it if it is not acceptable.
  if(draft.thumb instanceof Blob&&draft.thumb.type==='image/jpeg'&&draft.thumb.size>0&&draft.thumb.size<=dmThumbMaxBytes)
    form.set('thumb',draft.thumb,'preview.jpg');
  return form;
}
export function mountDmMediaPicker(form,{signal,onChange=()=>{},allow=false}={}){
  if(!allow||signal?.aborted)return null;
  const document=form.ownerDocument;
  const state=dmMediaDraft();
  const group=document.createElement('div');group.className='social-dm-attachment';
  const input=document.createElement('input');input.type='file';input.accept=dmMediaAccept;input.hidden=true;
  const add=document.createElement('button');add.type='button';add.className='social-dm-attach';add.setAttribute('aria-label','Add photo or GIF');add.title='Add photo or GIF';
  add.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m20.5 15.5-4.6-4.4-7.4 8.4"/></svg>';
  const preview=document.createElement('div');preview.className='social-dm-draft';preview.hidden=true;
  const status=document.createElement('p');status.setAttribute('role','status');
  const remove=document.createElement('button');remove.type='button';remove.textContent='Remove attachment';
  const render=()=>{
    preview.replaceChildren();
    preview.hidden=!state.current;
    if(state.current?.url){
      const img=document.createElement('img');img.alt='Attachment preview';img.src=state.current.url;
      preview.append(img);
    }
    if(!preview.hidden)preview.append(remove);
    onChange(state.current);
  };
  add.addEventListener('click',()=>{if(!document.defaultView.EvercraftAttachmentSource?.(add,input))input.click();},{signal});
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];input.value='';
    if(!file)return;
    try{
      await state.choose(file,{animate:!document.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches});
      if(signal?.aborted)return;
      status.textContent=state.current?.type==='image/gif'?'GIF ready to send.':'Photo ready to send.';
      render();
    }catch(error){if(!signal?.aborted)status.textContent=error.message;}
  },{signal});
  const clear=()=>{state.clear();status.textContent='';render();};
  remove.addEventListener('click',()=>{clear();add.focus();},{signal});
  signal?.addEventListener('abort',()=>{state.clear();group.remove();},{once:true});
  group.append(add,input,preview,status);form.prepend(group);
  return {current:()=>state.current,clear};
}
