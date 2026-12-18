const labels=Object.freeze({online:'Online',idle:'Idle',dnd:'Do Not Disturb',invisible:'Invisible'});
const marks=Object.freeze({online:'●',idle:'◔',dnd:'⊖',invisible:'○'});
const mode=value=>Object.hasOwn(labels,value);
function el(doc,tag,text,parent,attrs={}){
 const node=doc.createElement(tag);
 if(text)node.textContent=text;
 for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
 parent.append(node);return node;
}
export function mountPeerPresence({host,peer,source,session}){
 if(!peer||session.signal.aborted)return;
 const doc=host.ownerDocument;
 let badge,timer;
 const clear=()=>{clearTimeout(timer);badge?.remove();badge=null;};
 const detach=source.subscribe(peer,value=>{
   clear();
   if(!host.isConnected||doc.hidden||!session.isCurrent()||!value?.allowed||
      value.peer!==peer.toLowerCase()||!mode(value.status)||value.status==='invisible'||value.expiresAt<=Date.now())return;
   badge=el(doc,'span',marks[value.status],host,{class:'ec-peer-presence','data-state':value.status,role:'img','aria-label':labels[value.status]});
   timer=setTimeout(clear,value.expiresAt-Date.now());
 });
 const monitor=new MutationObserver(()=>{if(!host.isConnected)done();});
 const done=()=>{clear();detach();monitor.disconnect();session.signal.removeEventListener('abort',done);};
 monitor.observe(doc.body,{subtree:true,childList:true});
 session.signal.addEventListener('abort',done,{once:true});
 return done;
}
export function mountOwnPresence({document:doc,statusSource}){
 let mounted;
 function refresh(){
  const host=doc.querySelector('.profile-portrait');
  const own=host?statusSource():null;
  if(mounted?.host===host&&mounted.own===own)return;
  mounted?.detach?.();mounted?.button.remove();mounted=null;
  if(!own?.source||own.session.signal.aborted)return;
  const {session,source}=own;
  const button=el(doc,'button','○',host,{type:'button',class:'ec-own-presence',
    'data-ec-presence-trigger':'','aria-label':'Set your status','aria-haspopup':'dialog'});
  const active=()=>button.isConnected&&!session.signal.aborted&&session.isCurrent();
  mounted={host,own,button};
  let available=false, openSheet;
  const detachAvailable=source.subscribeAvailability(on=>{
    available=on;
    button.textContent='○';delete button.dataset.state;button.disabled=!on;
    if(!on){
      if(openSheet?.isConnected)openSheet.querySelector('[data-a="closesheet"]')?.click();
      return;
    }
  });
  const detachSelf=source.subscribeSelf(value=>{
    if(!active()||!available)return;
    const state=value?.effective;
    button.textContent=mode(state)?marks[state]:'○';
    if(mode(state))button.dataset.state=state;else delete button.dataset.state;
  });
  mounted.detach=()=>{detachAvailable();detachSelf();};
  session.signal.addEventListener('abort',()=>{mounted?.button===button&&mounted.detach?.();button.remove();},{once:true});
  button.addEventListener('click',async()=>{
    if(!active()||!available)return;
    const detail={anchor:button};
    doc.dispatchEvent(new CustomEvent('evercraft:open-own-status',{detail}));
    const sheet=detail.sheet;
    if(!sheet?.isConnected)return;
    openSheet=sheet;
    const options=sheet.querySelector('[data-status-options]');
    const issue=sheet.querySelector('[data-status-issue]');
    const live=()=>active()&&available&&sheet.isConnected;
    const close=()=>sheet.querySelector('[data-a="closesheet"]')?.click();
    session.signal.addEventListener('abort',()=>{if(sheet.isConnected)close();},{once:true});
    issue.textContent='Loading status…';
    const current=(await source.readSelf())?.state;
    if(!live())return;
    if(!mode(current)){issue.textContent='Status unavailable. Try again.';return;}
    issue.textContent='';
    const rows=[];
    for(const value of Object.keys(labels)){
      const row=el(doc,'button','',options,{type:'button',class:'btn ec-status-option','aria-pressed':String(value===current)});
      el(doc,'span',marks[value],row,{'data-state':value,'aria-hidden':'true'});
      el(doc,'span',labels[value],row);
      if(value===current)el(doc,'span','✓',row,{'aria-hidden':'true',class:'ec-status-selected'});
      rows.push(row);
      row.addEventListener('click',async()=>{
        if(!live()||row.disabled)return;
        rows.forEach(r=>r.disabled=true);
        const updated=await source.setSelf(value)==='saved'&&await source.readSelf();
        const saved=updated?.state===value;
        if(!live())return;
        if(saved){button.textContent=marks[updated.effective];button.dataset.state=updated.effective;close();}
        else{issue.textContent='Couldn’t confirm the change. Try again.';rows.forEach(r=>r.disabled=false);}
      });
    }
    (rows.find(row=>row.getAttribute('aria-pressed')==='true')||rows[0])?.focus();
  },{signal:session.signal});
 }
 const observer=new MutationObserver(refresh);
 observer.observe(doc.body,{childList:true,subtree:true});
 doc.defaultView.addEventListener('evercraft:account-changed',()=>queueMicrotask(refresh));
 refresh();
}

