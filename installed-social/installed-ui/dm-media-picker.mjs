/* Do not mount in production until the private installed media capability is verified. */
export const dmMediaMaxBytes=4*1024*1024;
export const dmMediaAccept='image/jpeg,image/png,image/gif';
const png=[137,80,78,71,13,10,26,10];
function match(bytes,values){return values.every((v,i)=>bytes[i]===v);}
export async function inspectDmMedia(file){
  if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>dmMediaMaxBytes)
    throw new TypeError('Pick a photo or GIF under 4 MB.');
  const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
  const type=match(bytes,png)?'image/png':
    match(bytes,[255,216,255])?'image/jpeg':
    (match(bytes,[71,73,70,56,55,97])||match(bytes,[71,73,70,56,57,97]))?'image/gif':'';
  if(!type||(file.type&&file.type!=='application/octet-stream'&&file.type.toLowerCase()!==type))
    throw new TypeError('Pick a JPEG, PNG, or GIF.');
  return type;
}
export function dmMediaDraft({objectUrls=URL,makeId=()=>crypto.randomUUID()}={}){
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
      release();
      const view=(!animate&&type==='image/gif')?null:objectUrls.createObjectURL(file);
      current=Object.freeze({file,type,clientId:makeId(),url:view});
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
  return form;
}
export function mountDmMediaPicker(form,{signal,onChange=()=>{},allow=false}={}){
  if(!allow||signal?.aborted)return null;
  const document=form.ownerDocument;
  const state=dmMediaDraft();
  const group=document.createElement('div');group.className='social-dm-attachment';
  const input=document.createElement('input');input.type='file';input.accept=dmMediaAccept;input.hidden=true;
  const add=document.createElement('button');add.type='button';add.textContent='Add photo or GIF';
  const preview=document.createElement('div');preview.hidden=true;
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
  add.addEventListener('click',()=>input.click(),{signal});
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
