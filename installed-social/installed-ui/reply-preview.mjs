// Keep the same source and cancel controls for the lifetime of a composer.
// Store only the visible text here. The conversation resolves the current id.
export function mountReply(dock,field,onSource,onCancel,signal){
  const slot=document.createElement('div');
  slot.className='reply-slot';
  const bar=document.createElement('div');
  bar.className='chat-reply';
  bar.hidden=true;
  const icon=document.createElement('i');
  icon.setAttribute('aria-hidden','true');
  const source=document.createElement('button');
  source.type='button';
  source.className='reply-source';
  const name=document.createElement('strong');
  const text=document.createElement('span');
  text.setAttribute('aria-live','polite');
  source.append(name,text);
  source.addEventListener('click',onSource,{signal});
  const cancel=document.createElement('button');
  cancel.type='button';
  cancel.textContent='×';
  cancel.setAttribute('aria-label','Cancel reply');
  cancel.addEventListener('click',event=>{
    onCancel();
    // Touch must not summon a dismissed keyboard. Return keyboard and
    // assistive activation to the draft when the focused button disappears.
    if(event.detail===0&&document.activeElement!==field)field.focus({preventScroll:true});
  },{signal});
  bar.append(icon,source,cancel);
  slot.append(bar);
  dock.prepend(slot);
  function clear(){
    name.textContent=text.textContent='';
    source.removeAttribute('aria-label');
    bar.hidden=true;
    bar.inert=false;
  }
  function show(author,excerpt){
    name.textContent='Replying to '+author;
    text.textContent=excerpt;
    source.setAttribute('aria-label',name.textContent+'. '+excerpt+'. Show original message');
    bar.hidden=false;
  }
  return {slot,bar,source,show,clear};
}
