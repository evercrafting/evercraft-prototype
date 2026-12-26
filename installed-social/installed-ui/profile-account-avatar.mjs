import {lowercaseUsernameInput} from './username-setup.mjs?v=username-lowercase1-synconboarding1';
// Add account-backed controls to the regular profile editor.
const path='/api/home-screen/social';
const selfPath=path+'?view=profile';
const mountSelector='[data-evercraft-profile-account]';

export async function commitVerifiedSocialProfile({api,data,settings,live,signal,accountWriter=globalThis.window?.EvercraftAccountSyncProfileWrite,onVerified}){
  const profileValues=profile=>({
    name:profile.display_name?.trim(),
    bio:(profile.bio||'').trim(),
    handle:profile.handle||'',
    theme:profile.theme||'violet',
    discoverable:profile.discoverable,
    requests:profile.accepts_requests
  });
  const previous=profileValues(data);
  const expected={...settings,name:settings.name.trim(),bio:settings.bio.trim(),theme:settings.theme||previous.theme};
  const changed=Object.keys(previous).filter(key=>expected[key]!==previous[key]);
  if(changed.length){
    if(accountWriter!==undefined){
      if(typeof accountWriter!=='function'||data?.relationship!=='self'||!live())throw Error('Account changed');
      const canonical=profile=>({name:profile.name,handle:profile.handle||null,bio:profile.bio,
        theme:profile.theme||'violet',discoverable:profile.discoverable,acceptsRequests:profile.requests});
      if(await accountWriter({subject:data.id,previous:canonical(previous),desired:canonical(expected),live})!==true)throw Error('Social settings were not confirmed');
    }else await api(path,settings,signal);
    // The read model can briefly lag the write. Only verify fields this save changed.
    for(const wait of [0,250,750]){
      if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
      if(!live())throw Error('Account changed');
      const {data:saved}=await api(selfPath,null,signal);
      if(!live()||saved?.relationship!=='self'||saved.id!==data.id)throw Error('Account changed');
      const values=profileValues(saved);
      if(changed.every(key=>values[key]===expected[key])){onVerified?.(saved);return true;}
    }
    throw Error('Social settings were not confirmed');
  }
  if(!changed.length)onVerified?.(data);
  return true;
}

export function observeAccountProfile({api,snapshot,root=document,app=window,extend}){
 let mount,active,mountedAccount,session;
 // The cache is scoped to this document and verified account generation, not
 // the editor mount. Closing a route must not discard its ready settings.
 const valid=data=>data?.relationship==='self'&&!!data.id&&
   typeof data.discoverable==='boolean'&&typeof data.accepts_requests==='boolean';
 const sessionFor=state=>{
   if(state?.state!=='signed-in'||session?.generation!==state.generation){
     session?.controller.abort();session=null;
   }
   if(state?.state!=='signed-in')return null;
   if(!session)session={generation:state.generation,controller:new AbortController(),data:null,pending:null,receipt:null};
   const receipt=app.EvercraftAccount?.profileSettings?.();
   if(valid(receipt)&&session.receipt!==receipt){
     session.receipt=receipt;session.data=receipt;
   }
   return session;
 };
 const prepare=(entry,refresh=false)=>{
   if(!entry)return Promise.resolve(null);
   if(entry.pending)return entry.pending;
   if(entry.data&&!refresh)return Promise.resolve(entry.data);
   const before=entry.data;
   const signal=entry.controller.signal;
   entry.pending=Promise.resolve().then(()=>api(selfPath,null,signal)).then(({data})=>{
     if(signal.aborted||session!==entry||snapshot()?.state!=='signed-in'||snapshot()?.generation!==entry.generation)return null;
     if(!valid(data)||entry.receipt&&data.id!==entry.receipt.id)return null;
     if(entry.data===before)entry.data=data;
     return entry.data;
   },()=>null).finally(()=>{entry.pending=null});
   return entry.pending;
 };
 const make=(parent,type,value,attributes={})=>{
   const node=root.createElement(type);
   if(value)node.textContent=value;
   for(const [key,content] of Object.entries(attributes))node.setAttribute(key,content);
   parent.append(node);
   return node;
 };
 async function render(force=false){
   const target=root.querySelector(mountSelector);
   const usernameField=root.querySelector('[data-evercraft-profile-username]');
   const state=snapshot();
   const accountKey=state?.state+":"+state?.generation;
   const entry=sessionFor(state);
   const same=target===mount&&accountKey===mountedAccount;
   if(same&&(!force||target?.querySelector?.('.profile-requests')))return;
   if(!target&&entry)void prepare(entry);
   active?.abort();
   mount=target;
   mountedAccount=accountKey;
   if(!target||!usernameField)return;
   const guard=active=new AbortController();
   target.replaceChildren();
   usernameField.replaceChildren();
   usernameField.hidden=true;
   target.hidden=state?.state!=='signed-in';
   if(target.hidden)return;

   const live=()=>!guard.signal.aborted&&target.isConnected&&snapshot()?.state==='signed-in'&&snapshot()?.generation===state.generation;
   const initial=entry?.data;
   const profile=initial?Promise.resolve(initial):prepare(entry);
   const status=make(target,'p','',{class:'mut',role:'status'});
   let handle,privateProfile,accepting,fieldsReady=false;
   target.addEventListener('evercraft:save-profile',event=>{
     const {name,bio}=event.detail;
     const username=handle&&handle.value!==handle.defaultValue?handle.value.trim().toLowerCase():undefined;
     const discovery=privateProfile&&privateProfile.checked!==privateProfile.defaultChecked?!privateProfile.checked:undefined;
     const requests=accepting&&accepting.checked!==accepting.defaultChecked?accepting.checked:undefined;
     event.detail.save=(async()=>{
       const {data}=await api(selfPath,null,guard.signal);
       if(!live())throw Error('Account changed');
       if(!valid(data)||entry?.data&&data.id!==entry.data.id||!fieldsReady)throw Error('Social profile unavailable');
       const settings={
         operation:'profile',name:name??data.display_name,bio:bio??(data.bio||''),
         handle:username??(data.handle||''),requests:requests??Boolean(data.accepts_requests),
         theme:data.theme||'violet',discoverable:discovery??Boolean(data.discoverable)
       };
       return commitVerifiedSocialProfile({api,data,settings,live,signal:guard.signal,onVerified:saved=>{if(session===entry&&live())entry.data=saved;}});
     })();
   },{signal:guard.signal});

   // Mount only in the top avatar dialog, after same-account verification.
   // Only a new change event from the existing picker can offer friend visibility.
   if(typeof extend==='function')root.addEventListener('evercraft:profile-avatar-menu',async event=>{
     const {sheet,signal}=event.detail||{};
     const host=sheet?.querySelector?.('[data-profile-avatar-sharing]');
     if(!live()||!host?.isConnected||!sheet.matches('.profile-menu[role="dialog"]')||!signal||signal.aborted)return;
     const data=await profile;
     if(!data||!live()||!host.isConnected||signal.aborted||host.childElementCount)return;
     const lifetime=new AbortController();
     const abort=()=>lifetime.abort();
     for(const source of [guard.signal,signal])source.addEventListener('abort',abort,{once:true,signal:lifetime.signal});
     extend({target:host,data,signal:lifetime.signal,compact:true,picker:root.getElementById('avup'),
       pickerButton:sheet.querySelector('[data-a="pfmediachoose"]')});
   },{signal:guard.signal});

   make(target,'h2','Privacy',{class:'profile-privacy-heading'});
   usernameField.hidden=false;
   const username=make(usernameField,'label','',{class:'fld'});
   make(username,'span','Username');
   handle=make(username,'input','',{autocomplete:'off',autocapitalize:'none',pattern:'[a-z0-9_]{3,24}',maxlength:'24',required:'','aria-describedby':'profile-username-help'});
   lowercaseUsernameInput(handle);
   make(usernameField,'p','You can change your username twice every 7 days.',{class:'mut',id:'profile-username-help'});
   const preference=caption=>{
     const row=make(target,'label','',{class:'ec-switch-row profile-requests'});
     const checkbox=make(row,'input','',{type:'checkbox','aria-label':caption});
     const copy=make(row,'span','',{class:'profile-preference-copy'});
     make(copy,'span',caption);
     return checkbox;
   };
   privateProfile=preference('Private profile');
   privateProfile.setAttribute('data-profile-privacy','discoverable');
   accepting=preference('Allow friend requests');
   const fields=[handle,privateProfile,accepting];
   const populate=data=>{
     fieldsReady=true;
     handle.value=handle.defaultValue=(data.handle||'').toLowerCase();
     privateProfile.checked=privateProfile.defaultChecked=!data.discoverable;
     accepting.checked=accepting.defaultChecked=data.accepts_requests;
     for(const field of fields){field.disabled=false;field.style?.removeProperty('visibility');}
     for(const field of [privateProfile,accepting])field.setAttribute('role','switch');
     target.dispatchEvent(new Event("evercraft:profile-fields-ready",{bubbles:true}));
   };
   if(initial){populate(initial);return;}
   // Exceptional first verification: reserve the final layout, but never
   // display an invented privacy value or permit saving unverified settings.
   for(const field of fields){field.disabled=true;field.style?.setProperty('visibility','hidden');}
   const data=await profile;
   if(!live())return;
   if(!data){
     status.textContent='Social settings couldn’t load. Reopen Edit Profile to try again.';
     return;
   }
   populate(data);
 }
 const observer=typeof MutationObserver==='function'?new MutationObserver(()=>void render()):null;
 const shell=root.getElementById?.('app');
 if(shell)observer?.observe(shell,{childList:true,subtree:true});
 const update=()=>void render(true);
 app.addEventListener('evercraft:account-changed',update);
 app.addEventListener('pageshow',update);
 void render();
 return ()=>{active?.abort();session?.controller.abort();session=null;observer?.disconnect();app.removeEventListener?.('evercraft:account-changed',update);app.removeEventListener?.('pageshow',update);};
}
