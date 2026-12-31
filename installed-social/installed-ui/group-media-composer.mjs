// Account-memory drafts reuse the existing image preparation. A thread view
// owns every object URL; leaving it retains only the prepared Blob/client ID.
import {dmMediaAccept,dmMediaDraft} from './dm-media-picker.mjs';

export function mountGroupMediaComposer(form,{signal,getDraft,saveDraft,onChange=()=>{},canChoose=()=>true}){
  if(signal.aborted)return null;
  const doc=form.ownerDocument,env=doc.defaultView;
  const preparation=dmMediaDraft({env,objectUrls:{createObjectURL:()=>null,revokeObjectURL:()=>{}}});
  const wrap=doc.createElement('div');wrap.className='social-dm-attachment';
  const add=doc.createElement('button');add.type='button';add.className='social-dm-attach';add.setAttribute('aria-label','Add photo or GIF');
  add.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m20.5 15.5-4.6-4.4-7.4 8.4"/></svg>';
  const input=doc.createElement('input');input.type='file';input.accept=dmMediaAccept;input.hidden=true;
  const preview=doc.createElement('div');preview.className='social-dm-draft';
  const remove=doc.createElement('button');remove.type='button';remove.textContent='Remove attachment';
  const status=doc.createElement('p');status.setAttribute('role','status');
  const motion=env.matchMedia('(prefers-reduced-motion: reduce)');
  let url=null,version=0,preparing=false;
  const free=()=>{if(url){env.URL.revokeObjectURL(url);url=null;}};
  function render(){
    free();preview.replaceChildren();const data=getDraft();
    preview.hidden=!data;if(data){
      const blob=motion.matches&&data.type==='image/gif'?data.thumb:data.file;
      if(blob){const image=doc.createElement('img');image.alt='Attachment preview';url=env.URL.createObjectURL(blob);image.src=url;preview.append(image);}
      else {const label=doc.createElement('span');label.textContent='GIF';preview.append(label);}
      preview.append(remove);
    }
    add.disabled=preparing;onChange();
  }
  add.addEventListener('click',()=>{if(!canChoose()){status.textContent='Finish or cancel the voice message first.';return;}if(!env.EvercraftAttachmentSource?.(add,input))input.click();},{signal});
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];input.value='';if(!file)return;
    if(!canChoose()){status.textContent='Finish or cancel the voice message first.';return;}
    const own=++version;preparing=true;add.disabled=true;status.textContent='Preparing attachment…';onChange();
    try{
      const data=await preparation.choose(file,{animate:false});
      if(signal.aborted||own!==version||!data)return;
      saveDraft(data);status.textContent='';
    }catch(error){if(!signal.aborted&&own===version)status.textContent=error.message;}
    finally{if(!signal.aborted&&own===version){preparing=false;render();}}
  },{signal});
  function clear(){
    version++;preparing=false;preparation.clear();saveDraft(null);status.textContent='';render();
  }
  remove.addEventListener('click',()=>{clear();add.focus();},{signal});
  motion.addEventListener('change',render);
  signal.addEventListener('abort',()=>{version++;preparation.clear();free();motion.removeEventListener('change',render);wrap.remove();},{once:true});
  wrap.append(add,input,preview,status);form.prepend(wrap);render();
  return {current:getDraft,clear,busy:()=>preparing};
}

export function mountLocalGroupMedia(parent,draft,{signal}){
  const doc=parent.ownerDocument,env=doc.defaultView;
  const wrap=doc.createElement('div');wrap.className='social-dm-media group-media-preview';wrap.dataset.state='uploading';
  if(draft.width>0&&draft.height>0){wrap.style.aspectRatio=draft.width+' / '+draft.height;wrap.style.width='min(68vw,18rem,'+(20*draft.width/draft.height)+'rem)';}
  else wrap.dataset.unsized='true';
  if(draft.type==='image/gif')wrap.dataset.kind='gif';
  const motion=env.matchMedia('(prefers-reduced-motion: reduce)');
  let url=null,closed=false;
  function paint(){
    if(closed)return;
    if(url)env.URL.revokeObjectURL(url);url=null;wrap.replaceChildren();
    const blob=motion.matches&&draft.type==='image/gif'?draft.thumb:draft.file;
    if(blob){const img=doc.createElement('img');img.className='social-dm-image';img.alt='Group attachment sending';img.draggable=false;url=env.URL.createObjectURL(blob);img.src=url;wrap.append(img);}
    else{const label=doc.createElement('span');label.className='social-dm-media-label';label.textContent='GIF';wrap.append(label);}
  }
  function dispose(){
    if(closed)return;closed=true;
    if(url)env.URL.revokeObjectURL(url);url=null;
    motion.removeEventListener('change',paint);signal.removeEventListener('abort',dispose);wrap.remove();
  }
  signal.addEventListener('abort',dispose,{once:true});motion.addEventListener('change',paint);
  parent.insertBefore(wrap,parent.querySelector(':scope > p'));paint();return {dispose};
}
