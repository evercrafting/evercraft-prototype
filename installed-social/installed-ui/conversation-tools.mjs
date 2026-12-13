import {mountReply,bindReplyContacts,followReplyEdge} from './reply-preview.mjs';
import {placeActions} from './action-shade.mjs';
import {emojiPicker,reactions,emojiSize} from './emoji-conversation.mjs';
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

// Release both listeners when a retry expires, the device reconnects or the chat closes.
export function waitForRetry(signal,ms,online=false){
  if(signal.aborted)return Promise.resolve();
  return new Promise(resolve=>{
    const finish=()=>{
      clearTimeout(timer);
      signal.removeEventListener('abort',finish);
      if(online)window.removeEventListener('online',finish);
      resolve();
    };
    const timer=setTimeout(finish,ms);
    signal.addEventListener('abort',finish);
    if(online)window.addEventListener('online',finish);
  });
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
  const actions=placeActions(menu,scroll);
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
  let disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    picker.dispose();votes.dispose();dock?.remove();
    if(group)host.dataset.thread=previousThread;
    resetSwipe();detach();actions.dispose();viewer.remove();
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
  let reveal,slot,replyView,replySource;
  const returns=new Map();
  function resizePreview(opening){
    // Read geometry only to reverse an in-flight transition. The two-line
    // bar and its 44px controls have the same intrinsic height in both chats.
    const full='var(--reply-height)';
    const from=reveal?.playState==='running'?slot.getBoundingClientRect().height+'px':opening?'0px':full;
    reveal?.cancel();
    if(reduce.matches)return;
    reveal=slot.animate([{height:from},{height:opening?full:'0px'}],motion);
  }
  function reset(){
    if(!target)return;
    target=null;prefix='';input.maxLength=2000;
    resizePreview(false);
    replyView.clear();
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
    changes.disconnect();source=null;pull=null;image.style.transform='';image.removeAttribute('src');
  }
  viewer.onclose=()=>{if(!viewer.open)detach();};
  let ignoreClick=false;
  viewer.onpointerdown=()=>{ignoreClick=false;};
  viewer.onclick=e=>{if(ignoreClick&&e.detail)return;if(e.target===viewer||e.target===image)dismissViewer();};
  let leaving=false;
  viewer.oncancel=e=>{e.preventDefault();dismissViewer();};
  function dismissViewer(){
    if(leaving||!viewer.open)return;
    if(!source?.isConnected||reduce.matches){viewer.close();return;}
    leaving=true;
    const current=getComputedStyle(image).transform;
    image.getAnimations().forEach(a=>a.cancel());
    const exit=image.animate([{transform:current},frames(source)[0]],{duration:165,easing:'ease-in',fill:'forwards'});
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
    // Measure the image contained inside the full-screen box, including letterboxing.
    const aspect=img.naturalWidth/img.naturalHeight||thumb.width/thumb.height||1;
    const width=Math.min(full.width,full.height*aspect);
    const scale=Math.max(thumb.width/width,thumb.height*aspect/width);
    return [{transform:'translate('+x+'px,'+y+'px) scale('+scale+')'},{transform:'none'}];
  }
  viewer.ontouchstart=e=>e.stopPropagation();
  function expand(img){
    if(!img||!img.src||viewer.open||menu.open||signal.aborted)return;
    source=img;
    changes.observe(scroll,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
    sync();viewer.showModal();
    if(!reduce.matches)image.animate(frames(img),motion);
  }
  let pull;
  image.onpointerdown=e=>{
    pull=null;
    if(!e.isPrimary||leaving||window.visualViewport?.scale>1)return;
    pull={y:e.clientY,id:e.pointerId};
    image.setPointerCapture(e.pointerId);
  };
  image.onpointermove=e=>{
    if(e.pointerId!==pull?.id)return;
    const dy=e.clientY-pull.y;
    if(!pull.active&&Math.abs(dy)<9)return;
    if(!pull.active)image.getAnimations().forEach(a=>a.cancel());
    pull.active=true;
    image.style.transform='translateY('+dy+'px) scale('+(1-Math.min(.16,Math.abs(dy)/1200))+')';
  };
  image.onpointercancel=image.onpointerup=e=>{
    if(e.pointerId!==pull?.id)return;
    const {active,y}=pull;pull=null;
    if(!active)return;
    if(e.type==='pointerup'&&Math.abs(e.clientY-y)>70)dismissViewer();
    else if(!reduce.matches)image.animate([{transform:image.style.transform},{transform:'none'}],motion);
    image.style.transform='';
    // Ignore only the compatibility click generated by this drag.
    if(e.type==='pointerup')ignoreClick=true;
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const motion={duration:215,easing:'cubic-bezier(.18,.82,.2,1)'};
  let timer,drag,selected,suppress,clearPan;
  const covered=()=>sheet.open||viewer.open||menu.open;
  function resetSwipe(){
    cancel(false);
    for(const animation of returns.values())animation.cancel();
    returns.clear();
  }
  function interrupt(event){
    if(event.type==='pagehide'||document.hidden){
      resetSwipe();
      reveal?.cancel();
      replySource?.getAnimations().forEach(animation=>animation.cancel());
    }else cancel();
  }
  reduce.addEventListener('change',()=>{if(reduce.matches)resetSwipe();},{signal});
  function cancel(animate=true){
    clearTimeout(timer);
    const active=drag;
    drag=null;
    if(!active?.sliding)return;
    const {button}=active;
    const transform=button.style.transform;
    button.style.removeProperty('transform');
    delete button.dataset.swipe;
    delete button.dataset.ready;
    if(animate&&button.isConnected&&!reduce.matches&&!signal.aborted&&!document.hidden){
      const animation=button.animate([{transform},{transform:'none'}],motion);
      returns.set(button,animation);
      animation.onfinish=animation.oncancel=()=>{
        if(returns.get(button)===animation)returns.delete(button);
      };
    }
    suppress={button,until:performance.now()+420};
  }
  scroll.addEventListener('click',e=>{
    if(e.detail&&suppress?.button.contains(e.target)&&performance.now()<suppress.until){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },{capture:true,signal});
  // Suppress iOS selection on the message surface only. Inputs and other
  // conversation text keep native selection and clipboard controls.
  for(const type of ['selectstart','dragstart'])scroll.addEventListener(type,e=>{
    if(e.target.closest?.('.social-message-line,.social-group-log li'))e.preventDefault();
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
    if(e.target.closest('button,a,input,textarea,select'))return;
    const img=e.target.closest('.social-dm-media')?.querySelector('img');
    if(img)expand(img);
    else if(document.activeElement===input)input.blur();
  },{signal});
  menu.onpointerdown=e=>{
    if(e.target!==menu)return;
    const r=menu.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)menu.close();
  };
  function gestures(button,id,item){
    button.dataset.actions='true';button.tabIndex=0;
    button.setAttribute('aria-label',item.author+' · '+preview(item)+'. Hold for message actions');
    button.setAttribute('role','button');
    button.setAttribute('aria-haspopup','dialog');
    ids.set(button,id);
  }
  // The timeline owns one gesture at a time. Look up the current delivery
  // on every press so recycled rows never retain obsolete message data.
  const ids=new WeakMap();
  const surface=e=>e.target.closest('button,input,select,a')?null:e.target.closest('[data-actions]');
  scroll.addEventListener('keydown',e=>{
    const button=surface(e);
    if(!button||button!==e.target||!['Enter',' ','ContextMenu'].includes(e.key))return;
    e.preventDefault();
    const img=button.querySelector('.social-dm-media img');
    if(img&&e.key==='Enter')expand(img);else options(ids.get(button));
  },{signal});
  scroll.addEventListener('contextmenu',e=>{
    if(!e.target.closest('.social-thread li,.social-group-log li'))return;
    e.preventDefault();
    const button=surface(e);
    if(!button||drag?.sliding||menu.open)return;
    cancel();options(ids.get(button));
  },{signal});
  scroll.addEventListener('pointerdown',e=>{
    cancel();suppress=null;
    if(!e.isPrimary||e.button!==0||covered()||document.hidden)return;
    const button=surface(e),id=ids.get(button),item=records.get(id);
    if(!item||button!==item.trigger)return;
    returns.get(button)?.cancel();
    const mine=item.row.dataset.sender==='self'||item.row.dataset.mine==='true';
    drag={button,id,top:scroll.scrollTop,pointer:e.pointerId,x:e.clientX,y:e.clientY,dir:mine?-1:1};
    try{e.target.setPointerCapture(e.pointerId);}catch{cancel();return;}
    timer=setTimeout(()=>{
      cancel();
      if(button.isConnected&&!covered()&&!document.hidden&&records.get(id)?.trigger===button)options(id);
    },380);
  },{signal});
  function track(e){
    if(drag?.pointer!==e.pointerId)return;
    const {button,dir}=drag;
    const dx=(e.clientX-drag.x)*dir,dy=Math.abs(e.clientY-drag.y);
    if(!drag.sliding){
      if(Math.max(Math.abs(dx),dy)<7)return;
      if(dx<dy*1.25)return cancel();
      clearTimeout(timer);
      clearPan?.();
      drag.sliding=true;
      button.dataset.swipe=dir===1?'right':'left';
    }
    const distance=dx<=56?Math.max(0,dx):56+28*(1-Math.exp(-(dx-56)/28));
    if(drag.ready!==(distance>=52)){
      drag.ready=distance>=52;
      button.dataset.ready=String(drag.ready);
    }
    button.style.transform='translate3d('+distance*dir+'px,0,0)';
  }
  scroll.addEventListener('pointermove',track,{passive:true,signal});
  scroll.addEventListener('pointerup',e=>{
    track(e);
    if(drag?.pointer!==e.pointerId)return;
    const {button,id,ready}=drag;
    cancel();
    if(ready&&!covered()&&!document.hidden&&button.isConnected&&records.get(id)?.trigger===button)reply(id);
  },{signal});
  for(const event of ['pointercancel','lostpointercapture'])scroll.addEventListener(event,e=>{
    if(drag?.pointer===e.pointerId)cancel();
  },{signal});
  function reply(id){
    const item=records.get(id);
    if(!item||!input||signal.aborted)return;
    if(menu.open)menu.close();
    if(document.activeElement!==input)input.focus({preventScroll:true});
    if(target===id)return;
    const entering=!target;
    target=id;prefix='↪ ['+id+']\n';
    input.maxLength=2000-prefix.length;
    replyView.show(item.author==='You'?'yourself':item.author,preview(item));
    if(entering)resizePreview(true);
    replySource.getAnimations().forEach(a=>a.cancel());
    if(!reduce.matches){
      const direction=item.row.dataset.mine==='true'||item.row.dataset.sender==='self'?1:-1;
      replySource.animate([{opacity:0,transform:'translate('+direction*12+'px,6px)'},{opacity:1,transform:'none'}],motion);
    }
  }
  function options(id){
    const item=records.get(id);
    if(!item||!input||menu.open||signal.aborted||!item.trigger.isConnected)return;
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
    if(item.sentAt&&Number.isFinite(Date.parse(item.sentAt))){
      const date=new Date(item.sentAt);
      add(menu,'time',date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})).dateTime=item.sentAt;
    }
    menu.dataset.message=id;
    actions.show(selected);
  }
  function update(entries){
    const prior=records;
    records=new Map(entries.map(item=>[String(item.id),item]));
    if(drag&&!drag.button.isConnected)cancel();
    if(suppress&&!suppress.button.isConnected)suppress=null;
    if(menu.open&&records.get(menu.dataset.message)?.trigger!==selected)menu.close();
    if(target&&(!records.has(target)||prior.get(target)?.body!==records.get(target)?.body))reset();
    for(const [id,item] of records){
      const button=item.trigger;
      if(ids.get(button)!==id)gestures(button,id,item);
      item.row.classList.toggle('chat-pinned',saved.includes(id));
    }
    votes.update(records);
    if(menu.open)actions.schedule();
    if(sheet.open)drawPins();
  }
  function quote(parent,body,entries){
    const id=body?.match(reference)?.[1];
    if(!id)return;
    const original=entries.get(id);
    const b=action(parent,original?preview(original):'Earlier message unavailable',()=>jump(id),'chat-quote');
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
    replyView=mountReply(dock,field,()=>{if(target)jump(target);},reset,signal);
    ({slot,bar,source:replySource}=replyView);
    field.setAttribute('inputmode','text');
    field.setAttribute('autocapitalize','sentences');
    field.autocomplete='off';
    field.enterKeyHint='enter';
    // Avoid blurring and reopening the software keyboard between touch and click.
    for(const el of [bar,send])el.addEventListener('mousedown',e=>{
      if(document.activeElement===field&&e.cancelable)e.preventDefault();
    },{signal});
    // Taps and vertical pans dismiss. A horizontal reply must not blur, then
    // refocus, the active field, or WebKit will pan the viewport twice.
    scroll.addEventListener('mousedown',e=>{
      if(document.activeElement===field&&surface(e))e.preventDefault();
    },{signal});
    clearPan=bindReplyContacts(scroll,field,()=>drag?.sliding,interrupt,signal);
    let bottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<36;
    scroll.addEventListener('scroll',()=>{bottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<36;},{passive:true,signal});
    const resize=new ResizeObserver(()=>{
      if(bottom&&!signal.aborted)followReplyEdge(scroll,drag,cancel);
    });
    resize.observe(scroll);resize.observe(form);
    // Both clients use the same line metrics, resize scheduler and bottom anchor.
    let frame=0,previousWidth=0;
    function fit(){
      if(frame||signal.aborted)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        field.style.height='auto';
        field.style.height=Math.max(44,Math.min(field.scrollHeight,112))+'px';
      });
    }
    const wrap=new ResizeObserver(([entry])=>{
      if(entry.contentRect.width!==previousWidth){previousWidth=entry.contentRect.width;fit();}
    });
    wrap.observe(field);
    signal.addEventListener('abort',()=>{
      wrap.disconnect();resize.disconnect();cancelAnimationFrame(frame);reveal?.cancel();
    },{once:true});
    return fit;
  }
  function size(el,body){
    const value=emojiSize(plainBody(body));
    if(value)el.dataset.emoji=value;
  }
  return {settings,toggle,dispose,size,refreshReactions:votes.refresh,closeMenu:()=>menu.close(),identify,update,quote,composer,reset,encode:value=>prefix+value.trim()};
}
