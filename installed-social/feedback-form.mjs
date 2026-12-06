const categories=new Set(['bug','data','price','idea','other']);
const types=new Set(['image/png','image/jpeg','image/webp','image/gif']);
/** @param {{client: {submitFeedback(form: FormData): Promise<string>}, category: string, description: string, files?: File[], submissionId?: string, context?: {viewport?: {width: number, height: number}}}} input */
export async function sendInstalledFeedback({client,category,description,files=[],context={},submissionId=crypto.randomUUID()}){
  const body=description.trim();
  if(!categories.has(category)) throw new Error('Choose a category.');
  if(!body||body.length>4000) throw new Error('Enter a description of up to 4,000 characters.');
  if(files.length>5||files.some(f=>!types.has(f.type)||f.size<1||f.size>4*1024*1024))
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
  let pending=false;
  const submissions=new WeakMap();
  root.addEventListener('input',event=>{
    const form=event.target.closest?.('[data-installed-feedback]');
    if(form)submissions.delete(form);
  });
  root.addEventListener('submit',async event=>{
    const form=event.target;
    if(!form.matches?.('[data-installed-feedback]'))return;
    event.preventDefault();
    if(pending)return;
    const button=form.querySelector('button[type="submit"]'), status=form.querySelector('[role="status"]');
    const description=form.querySelector('textarea'), files=form.querySelector('input[type=file]');
    const fields=Array.from(form.querySelectorAll('select,textarea,input,button'));
    pending=true;
    fields.forEach(field=>field.disabled=true);
    status.textContent='Sending…';
    const submissionId=submissions.get(form)||crypto.randomUUID();
    submissions.set(form,submissionId);
    try{
      await sendInstalledFeedback({
        client,submissionId,category:form.querySelector('select').value,description:description.value,files:Array.from(files.files),
        context:{viewport:{width:window.innerWidth,height:window.innerHeight}},
      });
      form.reset();
      submissions.delete(form);
      status.textContent='Feedback submitted.';
    }catch(error){
      status.textContent=error.message||'Couldn’t send feedback. Your draft is still here.';
    }finally{
      pending=false;
      fields.forEach(field=>field.disabled=false);
      if(button.isConnected&&document.activeElement===document.body)button.focus();
    }
  });
}
