const labels=Object.freeze({online:'Online',idle:'Idle',dnd:'Do Not Disturb',invisible:'Invisible'});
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
 // Keep the badge outside the avatar's clipped media slot, so an avatar
 // refresh cannot erase it. A name-only group roster remains inline.
 const avatar=host.querySelector(':scope > .social-avatar, :scope > .social-header-avatar');
 let badgeHost=host;
 if(avatar){
   badgeHost=el(doc,'span','',host,{class:'ec-presence-avatar'});
   host.insertBefore(badgeHost,avatar);
   badgeHost.append(avatar);
 }
 let badge,timer;
 const clear=()=>{clearTimeout(timer);badge?.remove();badge=null;};
 const detach=source.subscribe(peer,value=>{
   clear();
   if(!host.isConnected||doc.hidden||!session.isCurrent()||!value?.allowed||
      value.peer!==peer.toLowerCase()||!mode(value.status)||value.status==='invisible'||value.expiresAt<=Date.now())return;
   badge=el(doc,'span','',badgeHost,{class:'ec-peer-presence ec-presence-symbol','data-state':value.status,role:'img','aria-label':labels[value.status]});
   timer=setTimeout(clear,value.expiresAt-Date.now());
 });
 const monitor=new MutationObserver(()=>{if(!host.isConnected)done();});
 const done=()=>{clear();detach();monitor.disconnect();session.signal.removeEventListener('abort',done);};
 monitor.observe(doc.body,{subtree:true,childList:true});
 session.signal.addEventListener('abort',done,{once:true});
 return done;
}
export function mountOwnPresence({document:doc,statusSource}){
 let mounted, headerDisplay;
 // The shared header link remains the existing profile-navigation target.
 // These passive marks subscribe to the exact same session source as the
 // profile status chooser, never a second connection or preference store.
 function paintGlyph(glyph,state){
   if(mode(state))glyph.dataset.state=state;else delete glyph.dataset.state;
 }
 function paintHeader(display,state){
   if(headerDisplay!==display)return;
   display.state=mode(state)?state:undefined;
   for(const [link,glyph] of display.links){
     paintGlyph(glyph,display.state);
     if(display.state)link.setAttribute('aria-description','Status: '+labels[display.state]);
     else link.removeAttribute('aria-description');
   }
 }
 function detachHeaderLink(link,glyph){
   glyph.remove();link.removeAttribute('aria-description');
 }
 function clearHeader(display){
   if(!display)return;
   display.detachAvailable?.();display.detachSelf?.();
   for(const [link,glyph] of display.links)detachHeaderLink(link,glyph);
   display.links.clear();
   display.own.session.signal.removeEventListener('abort',display.abort);
   if(headerDisplay===display)headerDisplay=null;
 }
 function syncHeader(own,links){
   if(headerDisplay?.own!==own){
     clearHeader(headerDisplay);
     if(own?.source&&!own.session.signal.aborted){
       const display={own,links:new Map(),available:false,state:undefined};
       headerDisplay=display;
       display.abort=()=>clearHeader(display);
       own.session.signal.addEventListener('abort',display.abort,{once:true});
       display.detachAvailable=own.source.subscribeAvailability(on=>{
         if(headerDisplay!==display)return;
         display.available=on;
         if(!on)paintHeader(display,undefined);
       });
       display.detachSelf=own.source.subscribeSelf(value=>{
         if(headerDisplay===display&&display.available&&own.session.isCurrent())paintHeader(display,value?.effective);
       });
     }
   }
   const display=headerDisplay;
   if(!display||!own?.session.isCurrent())return;
   for(const [link,glyph] of display.links){
     if(!links.includes(link)||!glyph.isConnected||glyph.parentElement!==link){
       detachHeaderLink(link,glyph);display.links.delete(link);
     }
   }
   for(const link of links)if(!display.links.has(link)){
     const glyph=el(doc,'span','',link,{class:'ec-presence-symbol ec-header-presence','aria-hidden':'true','data-ec-header-presence':''});
     display.links.set(link,glyph);
     paintGlyph(glyph,display.state);
     if(display.state)link.setAttribute('aria-description','Status: '+labels[display.state]);
   }
 }
 function refresh(){
  const host=doc.querySelector('.profile-portrait');
  const links=[...doc.querySelectorAll('.bar .avbtn[href="#/profile"]')];
  const own=host||links.length?statusSource():null;
  syncHeader(own,links);
  if(mounted?.host===host&&mounted.own===own)return;
  mounted?.detach?.();mounted?.button.remove();mounted=null;
  if(!host||!own?.source||own.session.signal.aborted)return;
  const {session,source}=own;
  const button=el(doc,'button','',host,{type:'button',class:'ec-own-presence',
    'data-ec-presence-trigger':'','aria-label':'Set your status','aria-haspopup':'dialog'});
  const glyph=el(doc,'span','',button,{class:'ec-presence-symbol','aria-hidden':'true'});
  const active=()=>button.isConnected&&!session.signal.aborted&&session.isCurrent();
  mounted={host,own,button};
  let available=false, openSheet, preference;
  const paint=state=>{
    if(mode(state))button.dataset.state=state;else delete button.dataset.state;
    paintGlyph(glyph,state);
  };
  const detachAvailable=source.subscribeAvailability(on=>{
    available=on;
    preference=undefined;paint();button.disabled=!on;
    if(!on){
      if(openSheet?.isConnected)openSheet.querySelector('[data-a="closesheet"]')?.click();
      return;
    }
  });
  const detachSelf=source.subscribeSelf(value=>{
    if(!active()||!available)return;
    preference=mode(value?.state)?value.state:undefined;
    paint(value?.effective);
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
    const rows=[];
    let busy=false;
    function select(current){
      for(const row of rows)row.setAttribute('aria-pressed',String(row.dataset.mode===current));
    }
    function render(current){
      if(rows.length){select(current);return;}
      for(const value of Object.keys(labels)){
        const row=el(doc,'button','',options,{type:'button',class:'btn ec-status-option','data-mode':value,'aria-pressed':String(value===current)});
        el(doc,'span','',row,{class:'ec-presence-symbol','data-state':value,'aria-hidden':'true'});
        el(doc,'span',labels[value],row);
        el(doc,'span','✓',row,{'aria-hidden':'true',class:'ec-status-selected'});
        rows.push(row);
        row.addEventListener('click',async()=>{
          if(!live()||busy||row.disabled)return;
          busy=true;rows.forEach(r=>r.disabled=true);
          // A known preference lets the sheet paint immediately, but an
          // actual write still requires the fresh session-scoped read.
          if(!await ready||!live()){busy=false;return;}
          const updated=await source.setSelf(value)==='saved'&&await source.readSelf();
          const saved=updated?.state===value;
          if(!live())return;
          if(saved){preference=updated.state;paint(updated.effective);if(headerDisplay?.own===own)paintHeader(headerDisplay,updated.effective);close();}
          else{issue.textContent='Couldn’t confirm the change. Try again.';busy=false;rows.forEach(r=>r.disabled=false);}
        });
      }
      (rows.find(row=>row.getAttribute('aria-pressed')==='true')||rows[0])?.focus();
    }
    // Preference and effective status differ during automatic Idle. Cache
    // only the current session's confirmed preference, never a local guess.
    if(mode(preference))render(preference);
    else issue.textContent='Loading status…';
    const ready=source.readSelf().then(value=>{
      if(!live())return false;
      if(!mode(value?.state)){
        preference=undefined;
        rows.forEach(r=>r.disabled=true);
        issue.textContent='Status unavailable. Try again.';
        return false;
      }
      preference=value.state;
      issue.textContent='';
      render(preference);
      return true;
    });
    await ready;
  },{signal:session.signal});
 }
 const observer=new MutationObserver(refresh);
 observer.observe(doc.body,{childList:true,subtree:true});
 doc.defaultView.addEventListener('evercraft:account-changed',()=>queueMicrotask(refresh));
 refresh();
}

