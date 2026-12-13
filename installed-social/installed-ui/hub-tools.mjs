import {localAlerts,chatLinks,addLinkCard} from './chat-local.mjs';
import {conversationInfo} from './conversation-info.mjs';
import {emojiPicker,reactions,emojiSize} from './emoji-conversation.mjs';
import {reactionsReleased} from './reaction-release.mjs';
// A reply transports only a reference. Resolve it against this viewer's current
// thread, never a copied excerpt that could outlive deletion or a block.
const reference=/^↪ \[(\d{1,16}|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\](?:\n|$)/i;
export const plainBody=body=>(body||'').replace(reference,'');
const ownMessage=({row})=>row.dataset.mine==='true'||row.dataset.sender==='self';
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

export async function chatKey(viewer,group,thread){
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

export function chatTools({onUncover,reload,forwarding,heading,name,scroll,signal,group=false,reactionRequest,older,addGroup}){
  const host=heading.closest('#staging-friends')||heading.parentNode;
  const sheet=add(host,'dialog','','chat-sheet');
  sheet.setAttribute('aria-label','Conversation details');
  const alerts=localAlerts(sheet,signal);
  const info=conversationInfo({alerts,reload,forwarding,host,sheet,name,group,signal,addGroup,request:reactionRequest,
    getRecords:()=>records,plainBody,jump,expand,older});
  const pins=add(info.pins,'section','','chat-pins');
  const settings=info.controls;
  settings.classList.add('chat-settings');
  const menu=add(host,'dialog','','chat-sheet chat-actions');
  menu.setAttribute('aria-label','Message actions');
  const picker=emojiPicker(host,signal);
  const votes=reactions({host,signal,picker,group,scroll,menu,request:reactionsReleased?reactionRequest:null});
  const open=()=>{drawPins();info.open();};
  heading.setAttribute('aria-label',name);
  const toggle=action(heading,'',open,'chat-title');
  toggle.setAttribute('aria-label','Conversation details for '+name);
  while(heading.firstChild!==toggle)toggle.append(heading.firstChild);
  if(!toggle.childNodes.length)add(toggle,'span',name);
  const count=action(heading,'',()=>{drawPins();info.open(true);},'chat-pin-count');
  count.hidden=true;
  let records=new Map(),saved=[],key,input,bar,prefix='',target;
  let dock,highlight;
  const previousThread=host.dataset.thread;
  if(group)host.dataset.thread='true';
  let disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    highlight?.cancel();
    if(bar)finishPreview();
    alerts.dispose();info.dispose();picker.dispose();votes.dispose();dock?.remove();
    if(group)host.dataset.thread=previousThread;
    resetSwipe();cue.remove();detach();resizeMenu.disconnect();viewer.remove();
    selected?.classList.remove("chat-selected");menu.remove();sheet.remove();heading.removeAttribute('aria-label');}
  signal.addEventListener('abort',dispose,{once:true});

  // Personal pins store identifiers only. Namespace them and the optional nickname by account and chat.
  async function identify(viewer,thread,onName,names){
    if(!viewer||!thread||signal.aborted)return;
    try{
      info.identify(viewer,thread,names);
      votes.identify(viewer,thread,names);
      const recent=await chatKey(viewer,false,'emoji-recents');
      if(signal.aborted)return;
      picker.account(recent);
      const namespace=await chatKey(viewer,group,thread);
      if(signal.aborted)return;
      key=namespace;alerts.activate(key,info.alertState);
      const list=JSON.parse(localStorage.getItem(key)||'[]');
      if(Array.isArray(list))saved=[...new Set([...saved,...list.filter(id=>typeof id==='string')])].slice(0,30);
      if(onName){
        const label=add(info.nick,'label',(group?'Group':'Chat')+' nickname · this device');
        const field=add(label,'input','');
        field.maxLength=80;field.placeholder=name;
        field.value=(localStorage.getItem(key+':nickname')||'').slice(0,80);
        field.oninput=()=>field.setCustomValidity('');
        onName(field.value||name);
        action(info.nick,'Save nickname',()=>{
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
    const item=records.get(id);
    if(!item?.trigger.isConnected)return;
    highlight?.cancel();
    item.row.scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'});
    // A row spans the full viewport, including the date and link preview.
    // Highlight just the chosen bubble, without competing with swipe transforms.
    const emphasis=ownMessage(item)?'brightness(.8)':'brightness(1.65)';
    const mark={filter:emphasis};
    highlight=item.trigger.animate(reduce.matches?[mark,mark]:[mark,{...mark,offset:.45},{filter:'none'}],
      {duration:reduce.matches?700:1050});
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
      action(line,item?item.author+' · '+preview(item):'Find original message',()=>info.openOriginal(id,()=>saved.includes(id)));
      action(line,'Unpin',()=>flip(id));
    }
    for(const [id,item] of records)item.row.classList.toggle('chat-pinned',saved.includes(id));
  }
  let replyHeight=0,reveal,shiftRows,sourceMotion,closing,slot,replySource,replyName,replyText,following=false;
  const returns=new Map();
  function stopMotion(){
    reveal?.cancel();reveal=null;
    shiftRows?.cancel();shiftRows=null;
    slot.style.removeProperty('margin-top');
  }
  function commitPreview(){
    const pinned=following&&shiftRows;
    stopMotion();
    // Replace the temporary translation with real scroll in the same frame.
    // Waiting for ResizeObserver leaves a one-preview gap at handoff.
    if(pinned&&scroll.isConnected)scroll.scrollTop=scroll.scrollHeight;
  }
  function stopSource(){
    sourceMotion?.cancel();sourceMotion=null;
  }
  function finishPreview(){
    stopSource();
    closing=null;
    stopMotion();
    bar.hidden=true;bar.inert=false;
    replyName.textContent=replyText.textContent='';
    replySource.removeAttribute('aria-label');
  }
  function slidePreview(opening){
    if(reduce.matches||signal.aborted){
      if(opening)commitPreview();else finishPreview();
      return;
    }
    // Keep the scroll viewport at its expanded size while the preview slides.
    // The final reservation changes the grid once, never on each animation tick.
    // A fresh preview has a known start and end. Only a reversal needs
    // the current visual fraction. Let CSS size both layers before focus.
    let from=opening?0:1;
    if(reveal){
      const rect=slot.getBoundingClientRect();
      const edge=dock.querySelector('form').getBoundingClientRect().top;
      if(rect.height)from=Math.max(0,Math.min(1,(edge-rect.top)/rect.height));
    }
    stopMotion();
    slot.style.marginTop='calc(-1 * var(--reply-height))';
    const to=opening?1:0;
    const timing={duration:opening?motion.duration:165,easing:opening?motion.easing:'linear',fill:'both'};
    const frame=visible=>({
      transform:'translateY('+(1-visible)*100+'%)',
      clipPath:'inset(0 0 '+(1-visible)*100+'% 0)'
    });
    const stops=opening?[from,to]:[from,from*.94,to];
    const keyframes=render=>stops.map((y,i)=>({
      ...render(y),...(!opening&&i===1?{offset:.36,easing:motion.easing}:{})
    }));
    const animation=reveal=slot.animate(keyframes(y=>({
      ...frame(y),opacity:opening||y===from?1:0
    })),timing);
    if(following){
      // A reader looking at earlier messages keeps the same top row.
      // Move the DM history and its hit targets together. Translating just
      // the nested list can leave the parent intercepting attachment taps.
      const rows=scroll.querySelector(group?':scope > ol':'.social-thread');
      if(rows){
        // Give WebKit concrete distances when the compositor takes over.
        const height=replyHeight||bar.getBoundingClientRect().height;
        shiftRows=rows.animate(keyframes(y=>({transform:'translateY('+(-y*height)+'px)'})),timing);
      }
    }
    animation.onfinish=()=>{
      if(reveal!==animation)return;
      if(opening)commitPreview();else finishPreview();
    };
  }
  function reset(){
    if(!target)return;
    closing=target;target=null;prefix='';input.maxLength=2000;
    bar.inert=true;
    slidePreview(false);
  }
  // The viewer borrows the thread's current private blob, including thumbnail upgrades.
  const viewer=add(host,'dialog','','chat-viewer');
  const covered=()=>sheet.open||viewer.open||menu.open;
  const resume=()=>{
    if(!disposed&&!signal.aborted&&!document.hidden&&!covered())onUncover?.();
  };
  for(const overlay of [sheet,menu,viewer])overlay.addEventListener('close',resume,{signal});
  document.addEventListener('visibilitychange',resume,{signal});
  viewer.setAttribute('aria-label','Full screen attachment');
  const shade=add(viewer,'div','','chat-shade');
  shade.setAttribute('aria-hidden','true');
  let shadeMotion;
  function dim(value,duration=0){
    const from=duration&&!reduce.matches?getComputedStyle(shade).opacity:null;
    shadeMotion?.cancel();shadeMotion=null;
    shade.style.opacity=String(value);
    if(from!==null&&Number(from)!==value)
      shadeMotion=shade.animate([{opacity:from},{opacity:value}],{duration,easing:motion.easing});
  }
  const image=add(viewer,'img','');
  image.alt='Full size attachment';
  const close=action(viewer,'×',dismissViewer);
  close.setAttribute('aria-label','Close attachment');
  const pager=add(viewer,'div','','chat-pager');
  function pageButton(step,label){
    const button=action(pager,'',()=>{
      if(!leaving&&!contacts.size&&zoom===1&&button.getAttribute('aria-disabled')!=='true')browseMedia(step);
    });
    button.setAttribute('aria-label',label);
    return button;
  }
  const previousPage=pageButton(-1,'Previous attachment');
  const counter=add(pager,'span','','chat-media-count');
  const nextPage=pageButton(1,'Next attachment');
  counter.setAttribute('role','status');
  function updatePager(){
    const hidden=!counter.textContent||zoom>1;
    if(pager.hidden===hidden)return;
    if(hidden&&pager.contains(document.activeElement))close.focus({preventScroll:true});
    pager.hidden=hidden;
  }
  let source,origin,startX=0,fromGallery=false;
  function mediaPages(){
    const entries=[];
    for(const item of records.values()){
      const img=item.trigger.querySelector('.social-dm-media img');
      if(img?.src)entries.push(img);
    }
    return fromGallery?entries.reverse():entries;
  }
  // Borrow only the live image on the other side of the gesture. The
  // viewer never requests another URL or retains a private image after exit.
  let neighbor;
  const shift=x=>'translate3d('+x+'px,0,0)';
  function clearNeighbor(){
    if(!neighbor)return;
    const {node}=neighbor;
    neighbor=null;
    node.getAnimations().forEach(a=>a.cancel());
    node.removeAttribute('src');node.remove();
  }
  function showNeighbor(item,x){
    clearNeighbor();
    const node=document.createElement('img');
    node.className='chat-adjacent';node.alt='';node.draggable=false;
    node.setAttribute('aria-hidden','true');
    node.src=item.src;node.style.transform=shift(x);
    image.after(node);
    neighbor={item,node};
  }
  function settleNeighbor(x){
    if(!neighbor)return;
    if(reduce.matches){clearNeighbor();return;}
    const {node}=neighbor;
    const end=shift(x),start=node.style.transform;
    node.style.transform=end;
    const slide=node.animate([{transform:start},{transform:end}],motion);
    slide.onfinish=()=>{if(neighbor?.node===node)clearNeighbor();};
  }
  function browseMedia(step,offset=0,span=viewer.clientWidth+12){
    const pages=mediaPages(),i=pages.indexOf(source);
    const next=pages[i+step];
    if(i<0||!next||offset&&next!==neighbor?.item)return false;
    const previous=source;
    resetView();
    source=next;
    const id=next.closest('[data-message-id]')?.dataset.messageId;
    origin=fromGallery?[...sheet.querySelectorAll('.hub-tile')].find(tile=>tile.dataset.mediaId===id)?.querySelector('img'):next;
    sync();
    if(!reduce.matches){
      showNeighbor(previous,offset);
      settleNeighbor(-step*span);
      image.animate([{transform:shift(offset+step*span)},{transform:'none'}],motion);
    }
    return true;
  }
  const changes=new MutationObserver(sync);
  function sync(){
    if(!source?.isConnected||!scroll.contains(source)||!source.src){clearNeighbor();viewer.close();return;}
    if(image.src!==source.src)image.src=source.src;
    const pages=mediaPages(),index=pages.indexOf(source);
    if(neighbor){
      const {item,node}=neighbor;
      if(!pages.includes(item)||!item.isConnected||!scroll.contains(item)||!item.src)clearNeighbor();
      else if(node.src!==item.src)node.src=item.src;
    }
    const label=pages.length>1&&index>=0?(index+1)+' of '+pages.length:'';
    if(counter.textContent!==label)counter.textContent=label;
    // Keep keyboard focus stable at either edge. The same live list backs
    // the buttons, pointer gestures and keyboard navigation.
    updatePager();
    previousPage.setAttribute('aria-disabled',String(index<=0));
    nextPage.setAttribute('aria-disabled',String(index<0||index===pages.length-1));
  }
  function detach(){
    changes.disconnect();source=origin=null;resetView();image.removeAttribute('src');
  }
  viewer.onclose=()=>{if(!viewer.open)detach();};
  let ignoreClick=false;
  viewer.onpointerdown=()=>{ignoreClick=false;};
  viewer.onclick=e=>{if(ignoreClick&&e.detail)return;if(e.target===viewer||e.target===image){if(zoom>1)resetView();else dismissViewer();}};
  let leaving=false;
  viewer.oncancel=e=>{e.preventDefault();dismissViewer();};
  function dismissViewer(){
    if(leaving||!viewer.open)return;
    if(!source?.isConnected||reduce.matches){viewer.close();return;}
    clearNeighbor();leaving=true;dim(0,165);
    const current=getComputedStyle(image).transform;
    image.getAnimations().forEach(a=>a.cancel());
    image.style.transform='';
    const exit=image.animate([{transform:current},frames(origin?.isConnected?origin:source)[0]],{duration:165,easing:'ease-in',fill:'forwards'});
    exit.finished.catch(()=>{}).finally(()=>{
      leaving=false;
      if(viewer.open)viewer.close();
      exit.cancel();
    });
  }
  function frames(img){
    const thumb=img.getBoundingClientRect(),full=image.getBoundingClientRect();
    if(!thumb.width||!thumb.height||thumb.bottom<=0||thumb.top>=innerHeight)
      return [{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}];
    const x=thumb.left+thumb.width/2-full.left-full.width/2;
    const y=thumb.top+thumb.height/2-full.top-full.height/2;
    // Measure the image contained inside the full-screen box, including letterboxing.
    const aspect=img.naturalWidth/img.naturalHeight||thumb.width/thumb.height||1;
    const width=Math.min(full.width,full.height*aspect);
    const scale=Math.max(thumb.width/width,thumb.height*aspect/width);
    return [{transform:'translate('+x+'px,'+y+'px) scale('+scale+')'},{transform:'none'}];
  }
  viewer.ontouchstart=e=>e.stopPropagation();
  function expand(img,thumbnail=img){
    if(!img||!img.src||viewer.open||menu.open||signal.aborted)return;
    resetView();source=img;origin=thumbnail;fromGallery=thumbnail!==img;
    changes.observe(scroll,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
    sync();viewer.showModal();
    if(!reduce.matches){
      dim(0);dim(1,180);
      image.animate(frames(origin),motion);
    }
  }
  // Keep zoom local to the attachment. The page, close button and scroll
  // anchor stay fixed. Only one of pan, pinch and dismissal owns a drag.
  let pull,pinch,zoom=1,panX=0,panY=0;
  const contacts=new Map();
  function resetView(){
    dim(1);clearNeighbor();contacts.clear();pull=pinch=null;zoom=1;panX=panY=0;
    updatePager();
    image.getAnimations().forEach(a=>a.cancel());
    image.style.transform='';
  }
  function bounds(){
    const w=image.clientWidth,h=image.clientHeight;
    const aspect=image.naturalWidth/image.naturalHeight||w/h;
    return {w,h,iw:Math.min(w,h*aspect),ih:Math.min(h,w/aspect)};
  }
  function place(scale,x,y,box){
    const wasZoomed=zoom>1;
    zoom=Math.max(1,Math.min(5,scale));
    if(wasZoomed!==(zoom>1))updatePager();
    const clamp=(value,max)=>Math.sign(value)*Math.min(Math.abs(value),Math.max(0,max));
    panX=clamp(x,(box.iw*zoom-box.w)/2);
    panY=clamp(y,(box.ih*zoom-box.h)/2);
    image.style.transform=zoom===1?'':'translate3d('+panX+'px,'+panY+'px,0) scale('+zoom+')';
  }
  function pair(){
    const [a,b]=contacts.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  viewer.onkeydown=e=>{
    if(leaving||contacts.size||e.ctrlKey||e.metaKey||e.altKey)return;
    const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
    const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
    if(dx||dy){
      e.preventDefault();
      if(zoom>1){
        const box=bounds();
        place(zoom,panX-dx*box.w/4,panY-dy*box.h/4,box);
      }else if(dx)browseMedia(dx);
      return;
    }
    if(!['+','=','-','0'].includes(e.key))return;
    e.preventDefault();
    clearNeighbor();image.getAnimations().forEach(a=>a.cancel());
    if(e.key==='0')resetView();
    else place(zoom*(e.key==='-' ? .67 : 1.5),panX,panY,bounds());
  };
  window.addEventListener('resize',()=>{if(viewer.open&&!leaving)resetView();},{signal});
  image.draggable=false;
  image.onpointerdown=e=>{
    if(leaving||e.button!==0||contacts.size>=2||window.visualViewport?.scale>1)return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    try{image.setPointerCapture(e.pointerId);}catch{/* Pointer already released by the platform. */}
    if(contacts.size===2){
      clearNeighbor();
      image.getAnimations().forEach(a=>a.cancel());
      pull=null;
      dim(1);
      pinch={...pair(),zoom,panX,panY,box:bounds()};
      place(zoom,panX,panY,pinch.box);
      return;
    }
    startX=e.clientX;pull={y:e.clientY,id:e.pointerId,panX,panY,box:zoom>1?bounds():null};
  };
  image.onpointermove=e=>{
    if(!contacts.has(e.pointerId)||leaving)return;
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch){
      const point=pair(),box=pinch.box;
      const scale=Math.max(1,Math.min(5,pinch.zoom*point.d/pinch.d));
      const ratio=scale/pinch.zoom;
      place(scale,point.x-box.w/2-(pinch.x-box.w/2-pinch.panX)*ratio,
        point.y-box.h/2-(pinch.y-box.h/2-pinch.panY)*ratio,box);
      return;
    }
    if(e.pointerId!==pull?.id)return;
    const dy=e.clientY-pull.y;
    const dx=e.clientX-startX;
    if(!pull.active&&Math.max(Math.abs(dx),Math.abs(dy))<9)return;
    if(pull.box){
      pull.active=true;
      place(zoom,pull.panX+dx,pull.panY+dy,pull.box);
      return;
    }
    if(!pull.active){
      pull.horizontal=Math.abs(dx)>Math.abs(dy);
      if(pull.horizontal)pull.span=viewer.clientWidth+12;
      clearNeighbor();
      image.getAnimations().forEach(a=>a.cancel());
      pull.active=true;
    }
    if(!pull.horizontal){
      dim(1-Math.min(.85,Math.max(0,dy)/240));
      image.style.transform='translateY('+dy+'px) scale('+(1-Math.min(.16,Math.abs(dy)/1200))+')';
      return;
    }
    const step=dx<0?1:-1;
    if(step!==pull.step){
      pull.step=step;
      const pages=mediaPages(),index=pages.indexOf(source);
      const adjacent=index>=0&&pages[index+step];
      if(adjacent)showNeighbor(adjacent,step*pull.span);
      else clearNeighbor();
    }
    // During tracking only compositor transforms change. Resist at the ends.
    pull.offset=neighbor?Math.max(-pull.span,Math.min(dx,pull.span)):dx/(1+Math.abs(dx)/48);
    image.style.transform=shift(pull.offset);
    if(neighbor)neighbor.node.style.transform=shift(pull.offset+step*pull.span);
  };
  image.onlostpointercapture=image.onpointercancel=image.onpointerup=e=>{
    if(!contacts.delete(e.pointerId)||leaving)return;
    if(pinch){
      pinch=null;ignoreClick=true;
      const [id,point]=contacts.entries().next().value;
      startX=point.x;
      pull={id,y:point.y,panX,panY,box:bounds(),active:true};
      return;
    }
    if(e.pointerId!==pull?.id)return;
    const {active,y,horizontal,box,offset,step,span}=pull;pull=null;
    if(box){ignoreClick=active;return;}
    if(!active)return;
    const paged=e.type==='pointerup'&&horizontal&&Math.abs(offset)>55&&
      (startX-e.clientX)*step>55&&browseMedia(step,offset,span);
    if(!paged){
      if(horizontal)settleNeighbor(step*span);
      if(e.type==='pointerup'&&!horizontal&&e.clientY-y>70)dismissViewer();
      else{
        if(!horizontal)dim(1,motion.duration);
        if(!reduce.matches)image.animate([{transform:image.style.transform},{transform:'none'}],motion);
      }
    }
    image.style.transform='';
    // Ignore only the compatibility click generated by this drag.
    if(e.type==='pointerup')ignoreClick=true;
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const motion={duration:215,easing:'cubic-bezier(.18,.82,.2,1)'};
  // Keep the cue in the exposed strip, even for text taller than the log.
  // Read geometry once, before moving the bubble. Tracking needs no layout reads.
  const cue=add(host,'span','','reply-cue');
  cue.setAttribute('aria-hidden','true');
  let timer,drag,selected,suppress,retreat,pan;
  const clearPan=()=>{pan=null;};
  function placeCue(gesture){
    const {button,dir,y}=gesture;
    // A tap or vertical pan lets the previous return finish. Only take
    // over the transition once a new horizontal swipe is established.
    const box=button.getBoundingClientRect(),pane=scroll.getBoundingClientRect();
    const returning=returns.get(button);
    if(returning){
      const shift=new DOMMatrix(getComputedStyle(button).transform).e;
      gesture.carry=Math.max(0,shift*dir);
      returning.cancel();
      returns.delete(button);
    }
    const top=Math.max(box.top,pane.top),bottom=Math.min(box.bottom,pane.bottom);
    const inset=Math.min(17,(bottom-top)/2);
    const center=Math.max(top+inset,Math.min(y,bottom-inset));
    const edge=(dir===1?box.left:box.right)-dir*(gesture.carry||0);
    retreat?.cancel();
    cue.style.left=edge-16+'px';
    cue.style.top=center-16+'px';
  }
  function resetSwipe(){
    cancel(false);
    retreat?.cancel();
    for(const animation of returns.values())animation.cancel();
    returns.clear();
  }
  function cancel(animate=true){
    clearTimeout(timer);
    const active=drag;
    drag=null;
    if(!active?.sliding)return;
    const {button}=active;
    const transform=button.style.transform;
    button.style.removeProperty('transform');
    delete button.dataset.replyDrag;
    const settle=animate&&!disposed&&!reduce.matches&&!document.hidden&&active.distance>0;
    if(settle){
      retreat=cue.animate([{opacity:cue.style.opacity,transform:cue.style.transform},
        {opacity:0,transform:'translateX(0) scale(.55)'}],{...motion,duration:125});
    }
    cue.style.removeProperty('opacity');
    cue.style.removeProperty('transform');
    if(settle&&button.isConnected){
      const animation=button.animate([{transform},{transform:'none'}],motion);
      returns.set(button,animation);
      animation.onfinish=animation.oncancel=()=>{
        if(returns.get(button)===animation)returns.delete(button);
      };
    }
    suppress={button,until:performance.now()+420};
  }
  // App switching and system sheets can steal a touch without pointerup.
  // Never open a suspended hold or commit a swipe on returning to the app.
  function settleReply(){
    resetSwipe();
    // A committed reply survives suspension. A cancelled one must already
    // be gone when the app takes its snapshot, even if the timeline freezes.
    if(closing)finishPreview();
    else if(target){
      stopSource();
      commitPreview();
    }
  }
  reduce.addEventListener('change',()=>{if(reduce.matches)settleReply();},{signal});
  const interrupt=event=>{
    clearPan();
    // A hidden page may freeze before the first frame of a return animation.
    if(event.type==='pagehide'||document.hidden)settleReply();
    else cancel();
    if(viewer.open&&!leaving)resetView();
  };
  window.addEventListener('blur',interrupt,{signal});
  window.addEventListener('pagehide',interrupt,{signal});
  document.addEventListener('visibilitychange',event=>{if(document.hidden)interrupt(event);},{signal});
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
    const mine=ownMessage(item);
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
      clearPan();
      drag.sliding=true;
      placeCue(drag);
    }
    const distance=dx<=56?Math.max(0,dx):56+28*(1-Math.exp(-(dx-56)/28));
    // Only fresh travel arms a reply. Blend the inherited translation
    // into the same 84 px limit, and allow reversing all the way to rest.
    const carry=drag.carry||0;
    const offset=dx<0?Math.max(0,carry+dx):distance+carry*(1-distance/84);
    if(offset===drag.distance)return;
    drag.distance=offset;
    const progress=Math.min(1,distance/52);
    cue.style.opacity=String(Math.min(1,Math.max(0,(distance-12)/30)));
    cue.style.transform='translateX('+dir*Math.min(distance/2,30)+'px) scale('+(.55+.45*progress)+')';
    if(drag.ready!==(distance>=52)){
      drag.ready=distance>=52;
      button.dataset.replyDrag=drag.ready?'armed':'tracking';
      cue.classList.toggle('armed',drag.ready);
    }
    button.style.transform='translate3d('+offset*dir+'px,0,0)';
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
    // Focus synchronously in the trusted gesture, before changing the grid.
    // Focusing after mounting the preview forces layout of the entire thread.
    if(document.activeElement!==input)input.focus({preventScroll:true});
    if(target===id)return;
    const entering=!target;
    target=id;prefix='↪ ['+id+']\n';
    input.maxLength=2000-prefix.length;
    replyName.textContent='Replying to '+(ownMessage(item)?'yourself':item.author);
    replyText.textContent=preview(item);
    replySource.setAttribute('aria-label',replyName.textContent+'. '+replyText.textContent+'. Show original message');
    bar.hidden=false;
    // The preview is always two single lines. Changing the reply destination
    // should not collapse the dock, rebuild controls or restart the reveal.
    if(entering){
      closing=null;bar.inert=false;
      slidePreview(true);
    }
    stopSource();
    if(!reduce.matches){
      const direction=ownMessage(item)?1:-1;
      sourceMotion=replySource.animate([{opacity:0,transform:'translate('+direction*12+'px,6px)'},{opacity:1,transform:'none'}],motion);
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
    info.options(menu,id);
    votes.options(id);
    if(item.sentAt&&Number.isFinite(Date.parse(item.sentAt))){
      const date=new Date(item.sentAt);
      add(menu,'time',date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})).dateTime=item.sentAt;
    }
    menu.dataset.message=id;
    menu.showModal();position();
  }
  function update(entries){
    const before=records;
    records=new Map(entries.map(item=>[String(item.id),item]));
    if(drag&&(!drag.button.isConnected||records.get(drag.id)?.trigger!==drag.button||
      records.get(drag.id)?.body!==before.get(drag.id)?.body))cancel();
    if(suppress&&!suppress.button.isConnected)suppress=null;
    let changed=before.size!==records.size;
    const activeId=menu.dataset.message;
    if(menu.open&&(records.get(activeId)?.trigger!==selected||before.get(activeId)?.body!==records.get(activeId)?.body))menu.close();
    const referenceId=target||closing;
    if(referenceId&&(!records.has(referenceId)||before.get(referenceId)?.body!==records.get(referenceId)?.body)){
      // Changed or revoked content must disappear even during an exit.
      target=null;prefix='';input.maxLength=2000;finishPreview();
    }
    for(const [id,item] of records){
      const button=item.trigger;
      const old=before.get(id);
      if(!old||old.trigger!==button||old.body!==item.body||old.author!==item.author||old.sentAt!==item.sentAt)changed=true;
      if(ids.get(button)!==id||before.get(id)?.body!==item.body)gestures(button,id,item);
      if(!before.has(id)||before.get(id).body!==item.body||before.get(id).trigger!==button){
        item.row.querySelector('.chat-link-card')?.remove();
        const [href]=chatLinks(plainBody(item.body));
        if(href){
          const card=addLinkCard(button.parentElement,href);
          button.after(card);
        }
      }
      item.row.classList.toggle('chat-pinned',saved.includes(id));
    }
    votes.update(records);
    if(changed){info.update();if(sheet.open)drawPins();}
    void info.refresh();
  }
  // Confirmation can be lost even after the server commits. Never label an
  // ambiguous failure as unsent or mint a new key for a retry.
  function delivery(parent,state,retry){
    const previous=parent.querySelector(':scope > .hub-delivery');
    if(previous?.dataset.delivery===state)return;
    previous?.remove();
    const line=add(parent,'div','','hub-delivery');
    line.dataset.delivery=state;
    const label=add(line,'span',({pending:'Sending…',sent:'Sent',waiting:'Waiting for retry',error:'Delivery unconfirmed'})[state]);
    label.setAttribute('role','status');
    if(state==='error')action(line,'Retry',()=>{
      if(!signal.aborted&&line.isConnected)retry();
    });
  }
  function quote(parent,body,entries){
    const id=body?.match(reference)?.[1];
    if(!id)return;
    const original=entries.get(id);
    // A reply may point outside this page. Resolve only on an explicit tap,
    // never prefetch a sender-supplied ID or trust a copied excerpt.
    const canLookUp=()=>group?!!older?.locate&&/^[1-9]\d*$/.test(id):!!older?.available()&&id.includes('-');
    const b=action(parent,original?preview(original):canLookUp()?'View earlier message':'Earlier message unavailable',async()=>{
      if(records.has(id)){jump(id);return;}
      if(!canLookUp()||b.disabled)return;
      const active=()=>!disposed&&!signal.aborted&&!covered()&&b.isConnected;
      b.disabled=true;b.textContent='Finding message…';
      try{
        if(group)await older.locate(id,active);
        else await older(); // Limit untrusted references to one page per gesture.
        if(disposed||signal.aborted||covered())return;
        if(records.has(id)){
          jump(id);records.get(id).trigger.focus({preventScroll:true});
          return;
        }
        b.textContent=!group&&canLookUp()?'Search earlier messages':'Earlier message unavailable';
      }catch{b.textContent='Try again';}
      finally{
        if(b.isConnected){
          if(b.textContent==='Finding message…')b.textContent='View earlier message';
          b.disabled=!canLookUp()&&!records.has(id);
        }
      }
    },'chat-quote');
    b.disabled=!original&&!canLookUp();
  }
  function composer(field,form,send){
    send.classList.add('social-send-icon');
    send.setAttribute('aria-label','Send');
    send.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3.7 4.2a.7.7 0 0 1 .95-.69l16.56 7.85a.7.7 0 0 1 0 1.28L4.65 20.49a.7.7 0 0 1-.95-.69l.78-6.27L13.2 12l-8.72-1.53-.78-6.27Z"/></svg>';
    input=field;picker.attach(field,send);
    // The keyboard resizes the shell. Only the middle row scrolls.
    dock=add(host.querySelector('.social-shell'),'div','','chat-dock');
    dock.append(form);
    slot=add(dock,'div','','reply-slot');
    bar=add(slot,'div','','chat-reply');bar.hidden=true;
    dock.prepend(slot);
    add(bar,'i','').setAttribute('aria-hidden','true');
    replySource=action(bar,'',()=>{if(target)jump(target);},'reply-source');
    replyName=add(replySource,'strong','');
    replyText=add(replySource,'span','');
    replyText.setAttribute('aria-live','polite');
    const clear=action(bar,'×',event=>{
      reset();
      // Mouse and touch keep an active draft focused via mousedown below.
      // Only keyboard or assistive activation should move focus back from
      // the disappearing control after the user dismissed the keyboard.
      if(event.detail===0&&document.activeElement!==field)field.focus({preventScroll:true});
    });
    clear.setAttribute('aria-label','Cancel reply');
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
    // Never transfer a pan between fingers or resume it after a reply drag.
    field.addEventListener('blur',clearPan,{signal});
    scroll.addEventListener('touchstart',e=>{
      const first=e.touches[0];
      pan=e.touches.length===1&&document.activeElement===input
        ?{id:first.identifier,x:first.clientX,y:first.clientY}:null;
    },{passive:true,signal});
    for(const type of ['touchend','touchcancel'])scroll.addEventListener(type,clearPan,{passive:true,signal});
    scroll.addEventListener('touchmove',e=>{
      if(!pan)return;
      const point=e.touches[0];
      if(e.touches.length!==1||point.identifier!==pan.id||drag?.sliding||document.activeElement!==input)return clearPan();
      const dy=Math.abs(point.clientY-pan.y);
      if(dy>12&&dy>Math.abs(point.clientX-pan.x)){
        clearPan();
        input.blur();
      }
    },{passive:true,signal});
    // Preparing the group list at pointerdown stalls the first drag frame
    // on WebKit. Hint while the small list is visible instead. Never promote
    // individual messages or ask for a full layer on long histories.
    const groupRows=group&&scroll.querySelector(':scope > ol');
    if(groupRows){
      let area=0;
      const prepare=()=>{
        const pixels=area*window.devicePixelRatio**2;
        const enabled=!signal.aborted&&!reduce.matches&&!document.hidden&&pixels>0&&pixels<=4_000_000;
        if(enabled)groupRows.style.willChange='transform';
        else groupRows.style.removeProperty('will-change');
      };
      const measure=new ResizeObserver(([entry])=>{
        const size=entry.borderBoxSize?.[0];
        area=size?size.inlineSize*size.blockSize:entry.contentRect.width*entry.contentRect.height;
        prepare();
      });
      measure.observe(groupRows);
      reduce.addEventListener('change',prepare,{signal});
      document.addEventListener('visibilitychange',prepare,{signal});
      window.addEventListener('resize',prepare,{signal});
      signal.addEventListener('abort',()=>{measure.disconnect();prepare();},{once:true});
    }
    // Width changes rewrap older rows. Remember a visible message instead
    // of an absolute scrollTop, without measuring every row on every pan.
    let width=scroll.clientWidth,anchor,nearby,settle,restored;
    const atEnd=()=>scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<36;
    following=atEnd();
    function remember(){
      settle=0;
      if(signal.aborted||following||!width||scroll.clientWidth!==width)return;
      const top=scroll.getBoundingClientRect().top;
      // Most frames stay on the same message or move to its neighbor.
      // Read fresh bounds so image loads and edits cannot stale the offset.
      let row=nearby,rect;
      nearby=null;
      if(row&&scroll.contains(row)){
        rect=row.getBoundingClientRect();
        const adjacent=rect.bottom<=top+1?row.nextElementSibling:
          rect.top>top+1?row.previousElementSibling:null;
        if(adjacent){
          row=adjacent;
          rect=row.getBoundingClientRect();
        }
      }else row=null;
      if(!row||rect.bottom<=top+1||rect.top>top+1){
        // Jumps, gaps and replaced rows need a fresh search.
        const rows=scroll.querySelector(group?':scope > ol':'.social-thread > ul')?.children;
        if(!rows?.length)return;
        let low=0,high=rows.length;
        while(low<high){
          const mid=(low+high)>>1;
          if(rows[mid].getBoundingClientRect().bottom<=top+1)low=mid+1;
          else high=mid;
        }
        row=rows[low];
        if(!row)return;
        rect=row.getBoundingClientRect();
      }
      if(rect.height&&rect.top<top+scroll.clientHeight){
        anchor={row,offset:rect.top-top,height:rect.height};
      }
    }
    function trackPosition(){
      // A reflow can clamp scrollTop before ResizeObserver delivers the new width.
      if(scroll.clientWidth!==width)return;
      following=atEnd();
      // Keep the original fractional position over successive rotations.
      // Re-sampling the rounded scrollTop each time accumulates drift.
      if(!following&&scroll.scrollTop===restored&&anchor&&scroll.contains(anchor.row))return;
      restored=null;
      if(following)nearby=null;
      else if(anchor)nearby=anchor.row;
      anchor=null;
      if(!following&&!settle)settle=requestAnimationFrame(remember);
    }
    scroll.addEventListener('scroll',trackPosition,{passive:true,signal});
    signal.addEventListener('abort',()=>{cancelAnimationFrame(settle);anchor=nearby=null;},{once:true});
    // Measure the CSS text scale outside the release gesture, even when
    // there is no selected reply. Reuse the dock observer and its teardown.
    const measure=add(dock,'span','','reply-measure');
    measure.setAttribute('aria-hidden','true');
    const resize=new ResizeObserver(entries=>{
      if(signal.aborted)return;
      for(const entry of entries)if(entry.target===measure)replyHeight=entry.contentRect.height;
      if(!scroll.clientWidth)return;
      const changed=width!==scroll.clientWidth;
      width=scroll.clientWidth;
      // The old contact coordinates and reply cue no longer match the row.
      if(changed&&drag)cancel();
      if(drag)return;
      if(following)scroll.scrollTop=scroll.scrollHeight;
      else if(changed&&anchor&&scroll.contains(anchor.row)){
        const rect=anchor.row.getBoundingClientRect();
        // Keep the same fraction visible if the first row was partially read.
        const offset=anchor.offset<0?anchor.offset*rect.height/anchor.height:anchor.offset;
        scroll.scrollTop=Math.round(scroll.scrollTop+rect.top-scroll.getBoundingClientRect().top-offset);
        restored=scroll.scrollTop;
      }
      if(changed)trackPosition();
    });
    resize.observe(scroll);resize.observe(form);resize.observe(measure);
    // Both clients use the same line metrics, resize scheduler and bottom anchor.
    // Native sizing follows IME, undo and programmatic edits during the same
    // layout pass. Avoid resetting the field and forcing scrollHeight on input.
    if(CSS.supports('field-sizing','content')){
      field.style.setProperty('field-sizing','content');
      field.style.height='auto';
      signal.addEventListener('abort',()=>{resize.disconnect();reveal?.cancel();},{once:true});
      return ()=>{};
    }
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
    if(value)el.dataset.emoji=value;else delete el.dataset.emoji;
  }
  return {incoming:()=>alerts.incoming(sheet.open),covered,info,settings,toggle,dispose,size,refreshReactions:()=>{void info.refresh();return votes.refresh();},closeMenu:()=>menu.close(),identify,update,delivery,quote,composer,reset,encode:value=>prefix+value.trim()};
}
