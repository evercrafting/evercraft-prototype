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

export function chatTools({heading,name,scroll,signal,group=false}){
  const host=heading.closest('#staging-friends')||heading.parentNode;
  const sheet=add(host,'dialog','','chat-sheet');
  sheet.setAttribute('aria-label','Conversation details');
  const top=add(sheet,'header','');
  add(top,'strong',name);
  action(top,'Done',()=>sheet.close());
  const pins=add(sheet,'section','','chat-pins');
  const settings=add(sheet,'section','','chat-settings');
  const menu=add(host,'dialog','','chat-sheet');
  menu.setAttribute('aria-label','Message actions');
  const open=()=>{drawPins();sheet.showModal();sheet.scrollTop=0;};
  heading.setAttribute('aria-label',name);
  const toggle=action(heading,'',open,'chat-title');
  toggle.setAttribute('aria-label','Conversation details for '+name);
  while(heading.firstChild!==toggle)toggle.append(heading.firstChild);
  if(!toggle.childNodes.length)add(toggle,'span',name);
  const count=action(heading,'',open,'chat-pin-count');
  count.hidden=true;
  let records=new Map(),saved=[],key,input,bar,prefix='',target;
  function dispose(){menu.remove();sheet.remove();heading.removeAttribute('aria-label');}
  signal.addEventListener('abort',dispose,{once:true});

  // Personal pins store identifiers only. Namespace them and the optional nickname by account and chat.
  async function identify(viewer,thread,onName){
    if(!viewer||!thread||signal.aborted)return;
    try{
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
      el.animate([{background:'var(--ec-brand-silver-highlight, #adb1b547)'},{background:'transparent'}],{duration:1100});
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
    if(!saved.length)add(pins,'p','Tap a message to reply or pin it here.');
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
  function options(id){
    const item=records.get(id);
    if(!item||!input||menu.open||signal.aborted)return;
    menu.replaceChildren();
    add(menu,'small',item.author);
    add(menu,'p',preview(item));
    action(menu,'Reply',()=>{
      menu.close();target=id;prefix='↪ ['+id+']\n';
      input.maxLength=2000-prefix.length;
      bar.hidden=false;bar.replaceChildren();
      add(bar,'span','Replying to '+item.author+' · '+preview(item));
      action(bar,'Cancel',reset);
      input.focus({preventScroll:true});
    });
    action(menu,saved.includes(id)?'Unpin':'Pin for me',()=>{flip(id);menu.close();});
    if(item.row.moderation)menu.append(item.row.moderation);
    menu.dataset.message=id;
    action(menu,'Cancel',()=>menu.close());
    menu.showModal();
  }
  function update(entries){
    records=new Map(entries.map(item=>[String(item.id),item]));
    if(menu.open&&!records.has(menu.dataset.message))menu.close();
    if(target&&!records.has(target))reset();
    for(const [id,item] of records){
      const button=item.trigger;
      if(!button.dataset.actions){
        button.dataset.actions='true';button.tabIndex=0;
        button.setAttribute('aria-label',item.author+' · '+preview(item)+'. Message actions');
        button.setAttribute('role','button');
        button.onclick=e=>{if(!e.target.closest('button')&&!getSelection()?.toString())options(id);};
        button.onkeydown=e=>{if(e.target===button&&['Enter',' '].includes(e.key)){e.preventDefault();options(id);}};
        let timer;
        button.onpointerdown=e=>{
          clearTimeout(timer);
          if(e.target.closest('button'))return;
          timer=setTimeout(()=>{if(!signal.aborted&&button.isConnected&&!menu.open)options(id);},500);
        };
        button.onpointerup=button.onpointercancel=button.onpointermove=()=>clearTimeout(timer);
      }
      item.row.classList.toggle('chat-pinned',saved.includes(id));
    }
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
    input=field;
    bar=add(form,'div','','chat-reply');bar.hidden=true;
    send.addEventListener('mousedown',e=>e.preventDefault(),{signal});
    let y;
    scroll.addEventListener('touchstart',e=>{y=e.touches[0]?.clientY;},{passive:true,signal});
    scroll.addEventListener('touchmove',e=>{
      if(document.activeElement===input&&Math.abs(e.touches[0]?.clientY-y)>12)input.blur();
    },{passive:true,signal});
    let bottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<36;
    scroll.addEventListener('scroll',()=>{bottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<36;},{passive:true,signal});
    const resize=new ResizeObserver(()=>{
      if(bottom&&document.activeElement===input)scroll.scrollTop=scroll.scrollHeight;
    });
    resize.observe(scroll);resize.observe(form);
    signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  }
  return {settings,toggle,dispose,closeMenu:()=>menu.close(),identify,update,quote,composer,reset,encode:value=>prefix+value.trim()};
}
