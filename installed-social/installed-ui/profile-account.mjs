// Reuses the installed app's verified account session. No local Profile media,
// banner crop, saved decks, Giphy IDs, or guest data are read or modified here.
const path='/api/home-screen/social';
const selfPath=path+'?view=profile';
const mountSelector='[data-evercraft-profile-account]';
export function observeAccountProfile({api,snapshot,root=document,app=window}){
 let mount,active;
 const make=(parent,type,value,attributes={})=>{
   const node=root.createElement(type);
   if(value)node.textContent=value;
   for(const [key,content] of Object.entries(attributes))node.setAttribute(key,content);
   parent.append(node);return node;
 };
 const label=(parent,caption,type,attrs,value)=>{
   const row=make(parent,'label',caption);
   const input=make(row,type,'',attrs);
   if(value!==undefined&&value!==null)input.value=value;
   return input;
 };
 async function render(force=false){
   const target=root.querySelector(mountSelector);
   if(!force&&target===mount)return;
   active?.abort();
   mount=target;
   if(!target)return;
   const guard=active=new AbortController();
   const summary=target.getAttribute?.('data-evercraft-profile-account')==='player-summary';
   target.replaceChildren();
   const state=snapshot();
   if(summary&&state?.state!=='signed-in'){
     target.hidden=true;
     return;
   }
   target.hidden=false;
   make(target,'h2',summary?'Your player profile':'Evercraft account');
   if(summary){
     const live=()=>!guard.signal.aborted&&target.isConnected&&snapshot()?.state==='signed-in'&&snapshot()?.generation===state.generation;
     const status=make(target,'p','Loading your player profile…',{role:'status','aria-live':'polite'});
     try{
       const data=(await api(selfPath,null,guard.signal)).data;
       if(!live())return;
       if(data?.relationship!=='self')throw Error('No verified self profile');
       status.textContent='The name, username, and bio your connections can see on Social.';
       make(target,'strong',data.display_name,{class:'profile-player-name'});
       if(data.handle)make(target,'p','@'+data.handle,{class:'profile-player-handle'});
       if(data.bio)make(target,'p',data.bio,{class:'profile-player-bio'});
       make(target,'a','Manage player details',{href:'#/profile/account',class:'btn'});
     }catch{if(live())status.textContent='Your player profile couldn’t load right now.';}
     return;
   }
   make(target,'p','Manage how your account appears to friends. Your banner, avatar, Giphy choices, and local decks stay on this device.');
   const status=make(target,'p','',{role:'status','aria-live':'polite'});
   if(state?.state!=='signed-in'){
     if(state?.state==='signed-out'){
       status.textContent=state.reason==='expired'?'Your Evercraft session expired. Your decks are still here.':'Sign in to manage your private account settings.';
       const connect=make(target,'button','Sign in to Evercraft',{type:'button',class:'btn'});
       connect.addEventListener('click',()=>app.dispatchEvent(new CustomEvent('evercraft:app-sign-in-request',{cancelable:true,detail:{returnTo:'#/profile/account'}})));
     } else if(state?.state==='unavailable'){
       status.textContent='Couldn’t verify your account right now. Your decks are still here.';
       const retry=make(target,'button','Retry account check',{type:'button',class:'btn'});
       retry.addEventListener('click',async()=>{
         retry.disabled=true;
         status.textContent='Checking your account…';
         try{await app.EvercraftAccount?.getStatus?.({force:true});}
         finally{if(!guard.signal.aborted)void render(true);}
       });
     } else status.textContent='Checking your account…';
     return;
   }
   const live=()=>!guard.signal.aborted&&target.isConnected&&snapshot()?.state==='signed-in'&&snapshot()?.generation===state.generation;
   try{
     const data=(await api(selfPath,null,guard.signal)).data;
     if(!live())return;
     if(data?.relationship!=='self')throw Error('No verified self profile');
     status.textContent='Signed in to Evercraft.';
     const form=make(target,'form','');
     const identity=make(form,'fieldset','',{class:'settings-account-group'});
     make(identity,'legend','Player information');
     const name=label(identity,'Account display name','input',{required:'',maxlength:'80'},data.display_name);
     const handle=label(identity,'Friend username','input',{autocomplete:'off',autocapitalize:'none',pattern:'[A-Za-z0-9_]{3,24}',maxlength:'24'},data.handle);
     const bio=label(identity,'Account bio','textarea',{maxlength:'280',rows:'3'},data.bio);
     const accent=label(identity,'Social accent','select',{},undefined);
     for(const color of ['violet','ember','teal'])make(accent,'option',color,{value:color});
     accent.value=['violet','ember','teal'].includes(data.theme)?data.theme:'violet';
     const privacy=make(form,'fieldset','',{class:'settings-account-group'});
     make(privacy,'legend','Privacy');
     const discoverable=label(privacy,'Let signed-in players find my username and see my bio','input',{type:'checkbox'},undefined);
     discoverable.checked=Boolean(data.discoverable);
     const accepting=label(privacy,'Allow new friend requests','input',{type:'checkbox'},undefined);accepting.checked=Boolean(data.accepts_requests);
     const signIn=make(target,'section','',{class:'settings-account-group'});
     make(signIn,'h3','Sign-in and email');
     make(signIn,'p','Your sign-in email stays private. Passwords are managed with the provider you use to sign in.');
     const save=make(form,'button','Save account settings',{type:'submit',class:'btn pri'});
     form.addEventListener('submit',async event=>{
       event.preventDefault();
       if(save.disabled||!live())return;
       save.disabled=true;status.textContent='Saving account settings…';
       try{
         await api(path,{operation:'profile',name:name.value,handle:handle.value,bio:bio.value,theme:accent.value,
           discoverable:discoverable.checked,requests:accepting.checked},guard.signal);
         if(!live())return;
         const verified=(await api(selfPath,null,guard.signal)).data;
         if(!live())return;
         if(verified?.relationship!=='self')throw Error('Settings could not be verified');
         status.textContent='Account settings saved.';
         await app.EvercraftAccount?.getStatus?.({force:true});
       }catch{
         if(live())status.textContent='Couldn’t confirm the save. Check the fields and try again.';
       }finally{save.disabled=false;}
     });
   }catch{
     if(live())status.textContent='Account settings couldn’t load. Local profile and media are still available.';
   }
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
