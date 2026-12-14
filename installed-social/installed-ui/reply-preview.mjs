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

// Only the contact that began a vertical pan can dismiss the keyboard.
// An interrupted gesture cannot become a hold or reply after app switching.
export function bindReplyContacts(scroll,field,sliding,interrupt,signal){
  let pan;
  const clearPan=()=>{pan=null;};
  const stop=event=>{
    clearPan();
    interrupt(event);
  };
  window.addEventListener('blur',stop,{signal});
  window.addEventListener('pagehide',stop,{signal});
  document.addEventListener('visibilitychange',event=>{if(document.hidden)stop(event);},{signal});
  field.addEventListener('blur',clearPan,{signal});
  scroll.addEventListener('touchstart',e=>{
    const first=e.touches[0];
    pan=e.touches.length===1&&document.activeElement===field
      ?{id:first.identifier,x:first.clientX,y:first.clientY}:null;
  },{passive:true,signal});
  for(const type of ['touchend','touchcancel'])scroll.addEventListener(type,clearPan,{passive:true,signal});
  scroll.addEventListener('touchmove',e=>{
    if(!pan)return;
    const point=e.touches[0];
    if(e.touches.length!==1||point.identifier!==pan.id||sliding()||document.activeElement!==field)return clearPan();
    const dy=Math.abs(point.clientY-pan.y);
    if(dy>12&&dy>Math.abs(point.clientX-pan.x)){
      clearPan();
      field.blur();
    }
  },{passive:true,signal});
  return clearPan;
}

// A keyboard resize can arrive between pointerdown and pointerup. The
// observer knows whether the reader was already following new messages.
// Rebase an active swipe so our scroll isn't mistaken for a vertical pan.
export function followReplyEdge(scroll,drag,cancel){
  scroll.scrollTop=scroll.scrollHeight;
  if(!drag)return;
  const top=scroll.scrollTop;
  if(!drag.sliding&&Math.abs(top-drag.top)>5)cancel();
  else drag.top=top;
}

// Touching a returning message should not stop its motion. Only transfer
// the live displacement once a new horizontal gesture has won the contact.
export function takeReplyReturn({button,dir},returns){
  const motion=returns.get(button);
  if(!motion)return 0;
  const shift=new DOMMatrix(getComputedStyle(button).transform).e;
  motion.cancel();
  returns.delete(button);
  return Math.max(0,shift*dir);
}

// Keep the inherited offset inside the same 84px limit. Only fresh travel
// counts toward activation, even when two short swipes overlap.
export function trackReply(drag,dx){
  const travel=dx<=56?Math.max(0,dx):56+28*(1-Math.exp(-(dx-56)/28));
  const carry=drag.carry;
  const offset=dx<0?Math.max(0,carry+dx):travel+carry*(1-travel/84);
  if(offset===drag.distance)return;
  drag.distance=offset;
  drag.button.style.transform='translate3d('+offset*drag.dir+'px,0,0)';
  return travel;
}
