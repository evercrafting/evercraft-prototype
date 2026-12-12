import {emojiPicker,reactions,emojiSize} from './emoji-touch.mjs';
import {reactionsReleased} from './reaction-release.mjs';
// A reply transports only a reference. Resolve it against this viewer's current
// thread, never a copied excerpt that could outlive deletion or a block.
const reference=/^↪ \[(\d{1,16}|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\](?:\n|$)/i;
export const plainBody=body=>(body||'').replace(reference,'');
const preview=item=>plainBody(item.body).replace(/\s+/g,' ').slice(0,94)||'Attachment';

function add(parent,tag,text,cls){
  const el=document.createElement(tag);
  el.textContent=text;
  if(cls)el.className=cls;
  parent.append(el);
  return el;
}
function action(parent,text,click,cls){
  const b=add(parent,'button',text,cls);
  b.type='button';
  b.onclick=click;
  return b;
}

async function chatKey(viewer,group,thread){
  const bytes=new TextEncoder().encode(JSON.stringify([viewer,group,thread]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return 'ec:chat:'+Array.from(new Uint8Array(digest)).join('.');
}

export async function groupNickname(viewer,thread){
  try{
    const key=await chatKey(viewer,true,thread);
    return localStorage.getItem(key+':nickname')?.slice(0,80);
  }catch{return null;}
}

export function chatTools({heading,name,scroll,signal,group=false,reactionRequest}){
  const host=heading.closest('#staging-friends')||heading.parentNode;
  const sheet=add(host,'dialog','','chat-sheet');
  sheet.setAttribute('aria-label','Conversation details');
  const top=add(sheet,'header','');
  add(top,'strong',name);
  action(top,'Done',()=>sheet.close());
  const pins=add(sheet,'section','','chat-pins');
  const settings=add(sheet,'section','','chat-settings');
  const menu=add(host,'dialog','','chat-sheet chat-actions');
  menu.setAttribute('aria-label','Message actions');
  const picker=emojiPicker(host,signal);
  const votes=reactions({host,signal,picker,group,scroll,menu,request:reactionsReleased?reactionRequest:null});
  const open=()=>{drawPins();sheet.showModal();sheet.scrollTop=0;};
  heading.setAttribute('aria-label',name);
  const toggle=action(heading,'',open,'chat-title');
  toggle.setAttribute('aria-label','Conversation details for '+name);
  while(heading.firstChild!==toggle)toggle.append(heading.firstChild);
  if(!toggle.childNodes.length)add(toggle,'span',name);
  const count=action(heading,'',open,'chat-pin-count');
  count.hidden=true;
  let records=new Map(),saved=[],key,input,bar,prefix='',target;
  let dock;
  const previousThread=host.dataset.thread;
  if(group)host.dataset.thread='true';
  function dispose(){
    picker.dispose();votes.dispose();dock?.remove();
    if(group)host.dataset.thread=previousThread;
    cancel();detach();resizeMenu.disconnect();viewer.remove();
    selected?.classList.remove("chat-selected");menu.remove();sheet.remove();heading.removeAttribute('aria-label');}
  signal.addEventListener('abort',dispose,{once:true});

  // Personal pins store identifiers only. Namespace them and the optional nickname by account and chat.
  async function identify(viewer,thread,onName,names){
    if(!viewer||!thread||signal.aborted)return;
    try{
      votes.identify(viewer,thread,names);
      const recent=await chatKey(viewer,false,'emoji-recents');
      if(signal.aborted)return;
      picker.account(recent);
      const namespace=await chatKey(viewer,group,thread);
      if(signal.aborted)return;
      key=namespace;
      const list=JSON.parse(localStorage.getItem(key)||'[]');
      if(Array.isArray(list))saved=[...new Set([...saved,...list.filter(id=>typeof id==='string')])].slice(0,30);
      if(group){
        const label=add(settings,'label','Group nickname · this device');
        const field=add(label,'input','');
        field.maxLength=80;field.placeholder=name;
        field.value=localStorage.getItem(key+':nickname')||'';
        onName(field.value||name);
        action(settings,'Save nickname',()=>{
          const value=field.value.trim();
          try{
            if(value)localStorage.setItem(key+':nickname',value);
            else localStorage.removeItem(key+':nickname');
            onName(value||name);sheet.close();
          }catch{field.setCustomValidity('Device storage unavailable');field.reportValidity();}
        });
      }
    }catch{key=undefined;}
    drawPins();
  }
  function jump(id){
    if(sheet.open)sheet.close();
    const el=records.get(id)?.row;
    if(!el?.isConnected)return;
    el.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      el.animate([{background:'#ffffff40'},{background:'transparent'}],{duration:1100});
  }
  function flip(id){
    saved=saved.includes(id)?saved.filter(x=>x!==id):[id,...saved].slice(0,30);
    try{if(key)localStorage.setItem(key,JSON.stringify(saved));}catch{key=undefined;}
    drawPins();
  }
  function drawPins(){
    count.hidden=!saved.length;
    count.textContent='◆ '+saved.length;
    count.setAttribute('aria-label','Pinned messages, '+saved.length);
    pins.replaceChildren();
    add(pins,'h3','Pinned messages · '+saved.length);
    add(pins,'small',key?'Only on this device':'This conversation session only');
    if(!saved.length)add(pins,'p','Touch and hold a message to reply or pin it here.');
    for(const id of saved){
      const item=records.get(id);
      const line=add(pins,'div','');
      action(line,item?item.author+' · '+preview(item):'Message not loaded or unavailable',()=>jump(id)).disabled=!item;
      action(line,'Unpin',()=>flip(id));
    }
    for(const [id,item] of records)item.row.classList.toggle('chat-pinned',saved.includes(id));
  }
  function reset(){
    target=null;prefix='';input.maxLength=2000;bar.hidden=true;bar.replaceChildren();
  }
  // The viewer borrows the thread's current private blob, including thumbnail upgrades.
  const viewer=add(host,'dialog','','chat-viewer');
  viewer.setAttribute('aria-label','Full screen attachment');
  const image=add(viewer,'img','');
  image.alt='Full size attachment';
  const close=action(viewer,'×',dismissViewer);
  close.setAttribute('aria-label','Close attachment');
  let source;
  const changes=new MutationObserver(sync);
  function sync(){
    if(!source?.isConnected||!scroll.contains(source)||!source.src){viewer.close();return;}
    if(image.src!==source.src)image.src=source.src;
  }
  function detach(){
    changes.disconnect();source=null;image.removeAttribute('src');
  }
  viewer.onclose=()=>{if(!viewer.open)detach();};
  viewer.onclick=e=>{if(e.target===viewer||e.target===image)dismissViewer();};
  let leaving=false;
  viewer.oncancel=e=>{e.preventDefault();dismissViewer();};
  function dismissViewer(){
    if(leaving||!viewer.open)return;
    if(!source?.isConnected||reduce.matches){viewer.close();return;}
    leaving=true;
    image.getAnimations().forEach(a=>a.cancel());
    const exit=image.animate(frames(source).reverse(),{duration:165,easing:'ease-in',fill:'forwards'});
    exit.finished.catch(()=>{}).finally(()=>{
      leaving=false;
      if(viewer.open)viewer.close();
      exit.cancel();
    });
  }
  function frames(img){
    const thumb=img.getBoundingClientRect(),full=image.getBoundingClientRect();
    const x=thumb.left+thumb.width/2-full.left-full.width/2;
    const y=thumb.top+thumb.height/2-full.top-full.height/2;
    const scale=Math.max(thumb.width/full.width,thumb.height/full.height);
    return [{transform:'translate('+x+'px,'+y+'px) scale('+scale+')'},{transform:'none'}];
  }
  viewer.ontouchstart=e=>e.stopPropagation();
  function expand(img){
    if(!img||viewer.open||menu.open||signal.aborted)return;
    source=img;
    changes.observe(scroll,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
    sync();viewer.showModal();
    if(!reduce.matches)image.animate(frames(img),motion);
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const motion={duration:215,easing:'cubic-bezier(.18,.82,.2,1)'};
  let timer,drag,selected,suppress;
  function cancel(){
    clearTimeout(timer);
    const active=drag;
    drag=null;
    if(!active?.sliding)return;
    const {button}=active;
    const transform=button.style.transform;
    button.style.removeProperty('transform');
    delete button.dataset.swipe;
    delete button.dataset.ready;
    if(button.isConnected&&!reduce.matches)button.animate([{transform},{transform:'none'}],motion);
    suppress={button,until:performance.now()+420};
  }
  scroll.addEventListener('click',e=>{
    if(e.detail&&suppress?.button.contains(e.target)&&performance.now()<suppress.until){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },{capture:true,signal});
  scroll.addEventListener('pointerdown',e=>{
    suppress=null;
    if(!e.isPrimary)cancel();
  },{capture:true,signal});
  // Suppress iOS selection on the message surface only. Inputs and other
  // conversation text keep native selection and clipboard controls.
  for(const type of ['selectstart','dragstart'])scroll.addEventListener(type,e=>{
    if(e.target.closest?.('[data-actions]'))e.preventDefault();
  },{signal});
  menu.onclose=()=>{
    if(menu.open)return;
    selected?.classList.remove('chat-selected');
    selected=null;
  };
  scroll.addEventListener('scroll',()=>{
    if(drag&&Math.abs(scroll.scrollTop-drag.top)>5)cancel();
  },{passive:true,signal});
  scroll.addEventListener('click',e=>{
    if(!e.target.closest('button'))expand(e.target.closest('.social-dm-media')?.querySelector('img'));
  },{signal});
  menu.onpointerdown=e=>{
    if(e.target!==menu)return;
    const r=menu.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)menu.close();
  };
  function position(){
    if(!menu.open)return;
    const box=records.get(menu.dataset.message)?.trigger.getBoundingClientRect();
    if(!box)return;
    const v=window.visualViewport;
    const top=(v?.offsetTop||0)+12,left=(v?.offsetLeft||0)+12;
    const bottom=top+(v?.height||innerHeight)-24,right=left+(v?.width||innerWidth)-24;
    const h=menu.offsetHeight,w=menu.offsetWidth;
    const below=box.bottom+7+h<=bottom||box.top-7-h<top&&box.top-top<bottom-box.bottom;
    menu.style.top=Math.max(top,Math.min(bottom-h,below?box.bottom+7:box.top-h-7))+'px';
    menu.style.left=Math.max(left,Math.min(right-w,box.left+box.width/2>innerWidth/2?box.right-w:box.left))+'px';
    menu.style.transformOrigin=(box.left+box.width/2>innerWidth/2?'right ':'left ')+(below?'top':'bottom');
  }
  const resizeMenu=new ResizeObserver(position);
  resizeMenu.observe(menu);
  window.visualViewport?.addEventListener('resize',position,{signal});
  window.visualViewport?.addEventListener('scroll',position,{signal});
  function gestures(button,id,item){
    button.dataset.actions='true';button.tabIndex=0;
    button.setAttribute('aria-label',item.author+' · '+preview(item)+'. Hold for message actions');
    button.setAttribute('role','button');
    button.setAttribute('aria-haspopup','dialog');
    button.onkeydown=e=>{
      if(e.target!==button||!['Enter',' ','ContextMenu'].includes(e.key))return;
      e.preventDefault();
      const img=button.querySelector('.social-dm-media img');
      if(img&&e.key==='Enter')expand(img);else options(id);
    };
    button.oncontextmenu=e=>{
      if(e.target.closest('button'))return;
      e.preventDefault();
      if(drag?.sliding||menu.open)return;
      cancel();options(id);
    };
    button.onpointerdown=e=>{
      cancel();
      if(!e.isPrimary||e.button!==0||e.target.closest('button'))return;
      const mine=item.row.dataset.sender==='self'||item.row.dataset.mine==='true';
      drag={button,top:scroll.scrollTop,pointer:e.pointerId,x:e.clientX,y:e.clientY,dir:mine?-1:1};
      e.target.setPointerCapture(e.pointerId);
      timer=setTimeout(()=>{
        cancel();
        if(button.isConnected&&!viewer.open)options(id);
      },390);
    };
    button.onpointermove=e=>{
      if(drag?.pointer!==e.pointerId||drag.button!==button)return;
      const dx=(e.clientX-drag.x)*drag.dir,dy=Math.abs(e.clientY-drag.y);
      if(!drag.sliding){
        if(Math.max(Math.abs(dx),dy)<8)return;
        if(dx<dy*1.35)return cancel();
        clearTimeout(timer);
        drag.sliding=true;
        button.dataset.swipe=drag.dir===1?'right':'left';
      }
      const distance=Math.max(0,Math.min(dx,54)+Math.min(22,Math.max(dx-54,0)*.24));
      drag.ready=distance>=52;
      if(button.dataset.ready!==String(drag.ready))button.dataset.ready=String(drag.ready);
      button.style.transform='translate3d('+distance*drag.dir+'px,0,0)';
    };
    button.onpointerup=e=>{
      if(drag?.pointer!==e.pointerId||drag.button!==button)return;
      const commit=drag.ready&&button.isConnected&&records.get(id)?.trigger===button;
      cancel();
      if(commit)reply(id);
    };
    button.onpointercancel=button.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)cancel();};
  }
  function reply(id){
    const item=records.get(id);
    if(!item||!input||signal.aborted)return;
    if(menu.open)menu.close();
    target=id;prefix='↪ ['+id+']\n';
    input.maxLength=2000-prefix.length;
    bar.hidden=false;bar.replaceChildren();
    const label=add(bar,'span','');
    add(label,'strong','Replying to '+(item.author==='You'?'yourself':item.author));
    add(label,'span',preview(item));
    const clear=action(bar,'×',()=>{reset();input.focus({preventScroll:true});});
    clear.setAttribute('aria-label','Cancel reply');
    if(!reduce.matches){
      const direction=item.row.dataset.mine==='true'||item.row.dataset.sender==='self'?1:-1;
      bar.animate([{opacity:0,transform:'translate('+direction*12+'px,6px)'},{opacity:1,transform:'none'}],motion);
    }
    input.focus({preventScroll:true});
  }
  function options(id){
    const item=records.get(id);
    if(!item||!input||menu.open||signal.aborted)return;
    selected?.classList.remove('chat-selected');
    selected=item.trigger;
    selected.classList.add('chat-selected');
    menu.replaceChildren();
    action(menu,'Reply',()=>reply(id));
    action(menu,saved.includes(id)?'Unpin':'Pin for me',()=>{flip(id);menu.close();});
    if(plainBody(item.body)&&navigator.clipboard?.writeText){
      const copy=action(menu,'Copy',async()=>{
        if(records.get(id)?.trigger!==item.trigger)return;
        try{
          await navigator.clipboard.writeText(plainBody(item.body));
          if(menu.contains(copy))menu.close();
        }catch{copy.textContent='Copy failed · Retry';}
      },'chat-copy');
    }
    if(item.media?.revoke)action(menu,'Delete attachment',()=>{
      menu.close();
      if(records.get(id)?.trigger===item.trigger)void item.media.revoke?.();
    },'chat-delete');
    if(item.row.moderation){
      item.row.moderation.open=false;
      menu.append(item.row.moderation);
    }
    votes.options(id);
    menu.dataset.message=id;
    menu.showModal();position();
  }
  function update(entries){
    records=new Map(entries.map(item=>[String(item.id),item]));
    if(menu.open&&records.get(menu.dataset.message)?.trigger!==selected)menu.close();
    if(target&&!records.has(target))reset();
    for(const [id,item] of records){
      const button=item.trigger;
      if(!button.dataset.actions)gestures(button,id,item);
      item.row.classList.toggle('chat-pinned',saved.includes(id));
    }
    votes.update(records);
    if(sheet.open)drawPins();
  }
  function quote(parent,body,entries){
    const id=body?.match(reference)?.[1];
    if(!id)return;
    const original=entries.find(item=>String(item.id??item.seq)===id);
    const b=action(parent,original?'↪ '+preview(original):'↪ Earlier message unavailable',()=>jump(id),'chat-quote');
    b.disabled=!original;
  }
  function composer(field,form,send){
    send.classList.add('social-send-icon');
    send.setAttribute('aria-label','Send');
    send.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3.7 4.2a.7.7 0 0 1 .95-.69l16.56 7.85a.7.7 0 0 1 0 1.28L4.65 20.49a.7.7 0 0 1-.95-.69l.78-6.27L13.2 12l-8.72-1.53-.78-6.27Z"/></svg>';
    input=field;picker.attach(field,send);
    // The keyboard resizes the shell. Only the middle row scrolls.
    dock=add(host.querySelector('.social-shell'),'div','','chat-dock');
    dock.append(form);
    bar=add(dock,'div','','chat-reply');bar.hidden=true;
    dock.prepend(bar);
    bar.setAttribute('role','status');
    field.autocomplete='off';
    field.enterKeyHint='enter';
    // Avoid blurring and reopening the software keyboard between touch and click.
    for(const el of [bar,send])el.addEventListener('mousedown',e=>{
      if(document.activeElement===field&&e.cancelable)e.preventDefault();
    },{signal});
    let x,y;
    scroll.addEventListener('touchstart',e=>{x=e.touches[0]?.clientX;y=e.touches[0]?.clientY;},{passive:true,signal});
    scroll.addEventListener('touchmove',e=>{
      const dy=Math.abs(e.touches[0]?.clientY-y);
      if(e.touches.length===1&&!drag?.sliding&&document.activeElement===input&&dy>12&&dy>Math.abs(e.touches[0].clientX-x))input.blur();
    },{passive:true,signal});
    let bottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<36;
    scroll.addEventListener('scroll',()=>{bottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<36;},{passive:true,signal});
    const resize=new ResizeObserver(()=>{
      if(bottom&&!drag&&!signal.aborted)scroll.scrollTop=scroll.scrollHeight;
    });
    resize.observe(scroll);resize.observe(form);
    signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  }
  function size(el,body){
    const value=emojiSize(plainBody(body));
    if(value)el.dataset.emoji=value;
  }
  return {settings,toggle,dispose,size,refreshReactions:votes.refresh,closeMenu:()=>menu.close(),identify,update,quote,composer,reset,encode:value=>prefix+value.trim()};
}
