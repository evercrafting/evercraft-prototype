const categories=new Set(['bug','data','price','idea','other']);
const types=new Set(['image/png','image/jpeg','image/webp','image/gif']);
const limit=5, maxSize=4*1024*1024;
const acceptable=file=>types.has(file.type)&&file.size>=1&&file.size<=maxSize;
const formSelector='[data-installed-feedback]';
const attachments=new WeakMap();
const presented=new WeakSet();
function resizeDescription(field){
  if(globalThis.CSS?.supports('field-sizing','content'))return;
  field.style.height='auto';
  field.style.height=Math.min(260,field.scrollHeight+2)+'px';
}

export function bindFeedbackPresentation(root){
  if(presented.has(root))return;
  presented.add(root);
  let observer;
  const active=new Set();
  const document=root.ownerDocument||root;
  function clear(form){
    for(const {url} of attachments.get(form)||[])if(url)URL.revokeObjectURL(url);
    attachments.delete(form);
    active.delete(form);
    if(!active.size)observer?.disconnect();
  }
  function updatePreviews(form){
    const list=form.querySelector('.feedback-previews');
    const listRows=(attachments.get(form)||[]).map(({file,url},index)=>{
      const li=document.createElement('li');
      if(url){
        const img=document.createElement('img');
        img.src=url;
        img.alt='';
        img.addEventListener('error',()=>img.remove(),{once:true});
        li.append(img);
      }
      const name=document.createElement('span');
      name.textContent=file.name;
      const remove=document.createElement('button');
      remove.type='button';
      remove.className='btn feedback-remove';
      remove.dataset.feedbackRemove=index;
      remove.setAttribute('aria-label','Remove '+file.name);
      remove.textContent='Remove';
      li.append(name,remove);
      return li;
    });
    list.replaceChildren(...listRows);
    list.hidden=!listRows.length;
  }
  function refreshFiles(form){
    form.dispatchEvent(new Event('feedback:files-changed',{bubbles:true}));
  }
  root.addEventListener('input',event=>{
    const field=event.target;
    if(field.matches?.('.feedback-description'))resizeDescription(field);
    if(!field.matches?.('[data-feedback-search]'))return;
    const section=field.closest('.feedback-help');
    const terms=field.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let count=0;
    for(const topic of section.querySelectorAll('.feedback-topics>details')){
      const text=topic.textContent.toLowerCase();
      topic.hidden=!terms.every(term=>text.includes(term));
      if(!topic.hidden)count++;
    }
    section.querySelector('.feedback-no-results').hidden=count>0;
  });
  root.addEventListener('change',event=>{
    const picker=event.target;
    if(!picker.matches?.(formSelector+' input[type=file]'))return;
    const form=picker.closest(formSelector);
    const chosen=attachments.get(form)||[];
    const selected=Array.from(picker.files);
    picker.value='';
    if(!selected.length)return;
    let invalid=0,duplicate=0,overflow=0,added=0;
    for(const file of selected){
      if(!acceptable(file)){invalid++;continue;}
      if(chosen.some(item=>item.file.name===file.name&&item.file.size===file.size&&
        item.file.type===file.type&&item.file.lastModified===file.lastModified)){duplicate++;continue;}
      if(chosen.length===limit){overflow++;continue;}
      const still=file.type!=='image/gif'||!matchMedia('(prefers-reduced-motion: reduce)').matches;
      chosen.push({file,url:still?URL.createObjectURL(file):null});
      added++;
    }
    if(added){
      attachments.set(form,chosen);
      active.add(form);
      observer??=new MutationObserver(()=>{
        for(const tracked of active)if(!tracked.isConnected)clear(tracked);
      });
      observer.observe(document.body,{childList:true,subtree:true});
      updatePreviews(form);
      refreshFiles(form);
    }
    form.querySelector('.feedback-attachment-status').textContent=[
      chosen.length?chosen.length+(chosen.length===1?' screenshot attached.':' screenshots attached.'):'',
      invalid?'Use PNG, JPEG, WebP, or GIF images up to 4 MB each.':'',
      duplicate?'Already attached.':'',overflow?'You can attach up to five screenshots.':'',
    ].filter(Boolean).join(' ');
  });
  root.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-feedback-remove]');
    const form=button?.closest(formSelector);
    if(!form||button.disabled)return;
    const chosen=attachments.get(form);
    const index=Number(button.dataset.feedbackRemove);
    const item=chosen?.[index];
    if(!item)return;
    if(item.url)URL.revokeObjectURL(item.url);
    chosen.splice(index,1);
    if(!chosen.length)clear(form);
    updatePreviews(form);
    refreshFiles(form);
    form.querySelector('.feedback-attachment-status').textContent='Screenshot removed. '+chosen.length+' remaining.';
    (form.querySelectorAll('[data-feedback-remove]')[index]||form.querySelector('input[type=file]')).focus();
  });
  root.addEventListener('reset',event=>{
    const form=event.target;
    if(!form.matches?.(formSelector))return;
    clear(form);
    updatePreviews(form);
    form.querySelector('.feedback-attachment-status').textContent='';
    const report=form.querySelector('#diagnostic-report');
    if(report)report.hidden=true;
    queueMicrotask(()=>resizeDescription(form.querySelector('.feedback-description')));
  });
}

/** @param {{client: {submitFeedback(form: FormData): Promise<string>}, category: string, description: string, files?: File[], submissionId?: string, context?: {viewport?: {width: number, height: number}}}} input */
export async function sendInstalledFeedback({client,category,description,files=[],context={},submissionId=crypto.randomUUID()}){
  const body=description.trim();
  if(!categories.has(category)) throw new Error('Choose a category.');
  if(!body||body.length>4000) throw new Error('Enter a description of up to 4,000 characters.');
  if(files.length>limit||files.some(f=>!acceptable(f)))
    throw new Error('Choose up to five PNG, JPEG, WebP, or GIF screenshots, up to 4 MB each.');
  const form=new FormData();
  form.set('submissionId',submissionId);
  form.set('category',category);
  form.set('description',body);
  form.set('context',JSON.stringify({route:'/help',viewport:context.viewport}));
  for(const file of files)form.append('shots',file);
  return client.submitFeedback(form);
}

export function bindInstalledFeedback(root,client){
  bindFeedbackPresentation(root);
  let pending=false;
  const submissions=new WeakMap();
  // The file picker fires input before duplicate/invalid selections have been
  // filtered. Only a real payload change should start a new submission ID.
  const revision=event=>{
    const form=event.target.closest?.(formSelector);
    if(form&&(event.type!=='input'||event.target.matches('select,.feedback-description'))){
      submissions.delete(form);
      const status=form.querySelector('[data-feedback-submit-status]');
      window.EvercraftSuccessNotice?.dismiss(form.querySelector('[data-feedback-success]'));
      status.textContent='';
      delete status.dataset.state;
    }
  };
  root.addEventListener('input',revision);
  root.addEventListener('change',event=>{if(event.target.matches?.('select'))revision(event)});
  root.addEventListener('feedback:files-changed',revision);
  root.addEventListener('submit',async event=>{
    const form=event.target;
    if(!form.matches?.(formSelector))return;
    event.preventDefault();
    if(pending)return;
    const button=form.querySelector('button[type="submit"]'), status=form.querySelector('[data-feedback-submit-status]');
    const success=form.querySelector('[data-feedback-success]');
    window.EvercraftSuccessNotice?.dismiss(success);
    const description=form.querySelector('.feedback-description');
    const fields=Array.from(form.querySelectorAll('select,textarea,input,button')).filter(field=>!field.disabled);
    pending=true;
    fields.forEach(field=>field.disabled=true);
    form.setAttribute('aria-busy','true');
    status.textContent='Sending…';
    status.dataset.state='sending';
    const submissionId=submissions.get(form)||crypto.randomUUID();
    submissions.set(form,submissionId);
    try{
      await sendInstalledFeedback({
        client,submissionId,category:form.querySelector('select').value,description:description.value,
        files:(attachments.get(form)||[]).map(item=>item.file),
        context:{viewport:{width:window.innerWidth,height:window.innerHeight}},
      });
      form.reset();
      submissions.delete(form);
      status.textContent='';
      delete status.dataset.state;
      if(form.isConnected&&!window.EvercraftSuccessNotice?.feedbackSubmitted(success)){
        status.textContent='Feedback submitted.';
        status.dataset.state='saved';
      }
    }catch(error){
      status.textContent=error.message||'Couldn’t send feedback. Your draft is still here.';
      status.dataset.state='error';
    }finally{
      pending=false;
      form.removeAttribute('aria-busy');
      fields.forEach(field=>field.disabled=false);
      if(button.isConnected&&document.activeElement===document.body)button.focus();
    }
  });
}
