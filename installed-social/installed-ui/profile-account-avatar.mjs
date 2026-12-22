import {lowercaseUsernameInput} from './username-setup.mjs?v=username-lowercase1-synconboarding1';
// Add account-backed controls to the regular profile editor.
const path='/api/home-screen/social';
const selfPath=path+'?view=profile';
const mountSelector='[data-evercraft-profile-account]';

export async function commitVerifiedSocialProfile({api,data,settings,live,signal,accountWriter=globalThis.window?.EvercraftAccountSyncProfileWrite}){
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
      if(changed.every(key=>values[key]===expected[key]))return true;
    }
    throw Error('Social settings were not confirmed');
  }
  return true;
}

export function observeAccountProfile({api,snapshot,root=document,app=window,extend}){
 let mount,active,mountedAccount;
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
   if(target===mount&&accountKey===mountedAccount&&(!force||target?.querySelector('.profile-requests')))return;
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
   const status=make(target,'p','Loading Social settings…',{class:'mut',role:'status'});
   const profile=api(selfPath,null,guard.signal).then(({data})=>data?.relationship==='self'?data:null,()=>null);
   let handle,privateProfile,accepting;
   target.addEventListener('evercraft:save-profile',event=>{
     const {name,bio}=event.detail;
     const username=handle&&handle.value!==handle.defaultValue?handle.value.trim().toLowerCase():undefined;
     const discovery=privateProfile&&privateProfile.checked!==privateProfile.defaultChecked?!privateProfile.checked:undefined;
     const requests=accepting&&accepting.checked!==accepting.defaultChecked?accepting.checked:undefined;
     event.detail.save=(async()=>{
       const {data}=await api(selfPath,null,guard.signal);
       if(!live())throw Error('Account changed');
       if(data?.relationship!=='self'||!handle||!privateProfile||!accepting)throw Error('Social profile unavailable');
       const settings={
         operation:'profile',name:name??data.display_name,bio:bio??(data.bio||''),
         handle:username??(data.handle||''),requests:requests??Boolean(data.accepts_requests),
         theme:data.theme||'violet',discoverable:discovery??Boolean(data.discoverable)
       };
       return commitVerifiedSocialProfile({api,data,settings,live,signal:guard.signal});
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

   const data=await profile;
   if(!live())return;
   if(!data){
     status.textContent='Social settings couldn’t load. Reopen Edit Profile to try again.';
     return;
   }
   status.textContent='';
   make(target,'h2','Privacy',{class:'profile-privacy-heading'});
   usernameField.hidden=false;
   const username=make(usernameField,'label','',{class:'fld'});
   make(username,'span','Username');
   handle=make(username,'input','',{autocomplete:'off',autocapitalize:'none',pattern:'[a-z0-9_]{3,24}',maxlength:'24',required:'','aria-describedby':'profile-username-help'});
   handle.value=handle.defaultValue=(data.handle||'').toLowerCase();
   lowercaseUsernameInput(handle);
   make(usernameField,'p','You can change your username twice every 7 days.',{class:'mut',id:'profile-username-help'});
   const preference=(caption,checked)=>{
     const row=make(target,'label','',{class:'ec-switch-row profile-requests'});
     const checkbox=make(row,'input','',{type:'checkbox',role:'switch','aria-label':caption});
     checkbox.checked=checkbox.defaultChecked=Boolean(checked);
     const copy=make(row,'span','',{class:'profile-preference-copy'});
     make(copy,'span',caption);
     return checkbox;
   };
   privateProfile=preference('Private profile',!data.discoverable);
   privateProfile.setAttribute('data-profile-privacy','discoverable');
   accepting=preference('Allow friend requests',data.accepts_requests);
   target.dispatchEvent(new Event("evercraft:profile-fields-ready",{bubbles:true}));
 }
 const observer=typeof MutationObserver==='function'?new MutationObserver(()=>void render()):null;
 const shell=root.getElementById?.('app');
 if(shell)observer?.observe(shell,{childList:true,subtree:true});
 const update=()=>void render(true);
 app.addEventListener('evercraft:account-changed',update);
 app.addEventListener('pageshow',update);
 void render();
 return ()=>{active?.abort();observer?.disconnect();app.removeEventListener?.('evercraft:account-changed',update);app.removeEventListener?.('pageshow',update);};
}
