// Reuses the installed app's verified account session. No local Profile media,
// banner crop, saved decks, Giphy IDs, or guest data are read or modified here.
const path='/api/home-screen/social';
const selfPath=path+'?view=profile';
const mountSelector='[data-evercraft-profile-account]';
export function observeAccountProfile({api,snapshot,warm=()=>undefined,root=document,app=window}){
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
   target.hidden=false;
   target.replaceChildren();
   make(target,'h2','Evercraft account');
   make(target,'p','Your original banner, avatar, and Giphy choices stay on this device.');
   const state=snapshot();
   const status=make(target,'p','',{role:'status','aria-live':'polite'});
   if(state?.state!=='signed-in'){
     status.textContent=state?.state==='checking'?'Checking your account…':'Connect your account for Social profile settings.';
     if(state?.state==='signed-out'){
       const connect=make(target,'button','Go to app sign-in',{type:'button',class:'btn'});
       connect.addEventListener('click',()=>app.dispatchEvent(new CustomEvent('evercraft:app-sign-in-request',{cancelable:true,detail:{returnTo:'#/account-profile'}})));
     }
     return;
   }
   const live=()=>!guard.signal.aborted&&target.isConnected&&snapshot()?.state==='signed-in'&&snapshot()?.generation===state.generation;
   let form,baseline;
   status.textContent='Loading account settings…';
   const draw=data=>{
     baseline=data;
     status.textContent='Account connected.';
     form=make(target,'form','');
     const name=label(form,'Account display name','input',{required:'',maxlength:'80'},data.display_name);
     const handle=label(form,'Friend username','input',{autocomplete:'off',autocapitalize:'none',pattern:'[A-Za-z0-9_]{3,24}',maxlength:'24'},data.handle);
     const bio=label(form,'Account bio','textarea',{maxlength:'280',rows:'3'},data.bio);
     const accent=label(form,'Social accent','select',{},undefined);
     for(const color of ['violet','ember','teal'])make(accent,'option',color,{value:color});
     accent.value=['violet','ember','teal'].includes(data.theme)?data.theme:'violet';
     const accepting=label(form,'Allow new friend requests','input',{type:'checkbox'},undefined);accepting.checked=Boolean(data.accepts_requests);
     const save=make(form,'button','Save account settings',{type:'submit',class:'btn pri'});
     form.addEventListener('submit',async event=>{
       event.preventDefault();
       if(save.disabled||!live())return;
       save.disabled=true;status.textContent='Saving account settings…';
       try{
         await api(path,{operation:'profile',name:name.value,handle:handle.value,bio:bio.value,theme:accent.value,
           discoverable:Boolean(baseline.discoverable),requests:accepting.checked},guard.signal);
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
     return fresh=>{
       baseline=fresh;
       if(dirty)return;
       name.value=fresh.display_name||'';
       handle.value=fresh.handle||'';
       bio.value=fresh.bio||'';
       accent.value=['violet','ember','teal'].includes(fresh.theme)?fresh.theme:'violet';
       accepting.checked=Boolean(fresh.accepts_requests);
     };
   };
   let dirty=false;
   function renderForm(data){
     const refresh=draw(data);
     form.addEventListener('input',()=>{dirty=true;});
     form.addEventListener('change',()=>{dirty=true;});
     return refresh;
   }
   const cached=warm();
   let update=cached?.relationship==='self'&&live()?renderForm(cached):undefined;
   try {
     const data=(await api(selfPath,null,guard.signal)).data;
     if(!live())return;
     if(data?.relationship!=='self')throw Object.assign(Error('No verified self profile'),{status:403});
     if(update)update(data);else renderForm(data);
   } catch(error) {
     if(!live())return;
     const denied=error.status===401||error.status===403;
     if(denied){form?.remove();form=undefined;}
     status.textContent=!denied&&update?'Offline or unavailable. Showing recent account settings.':'Account settings couldn’t load. Local profile and media are still available.';
   }
 }
 const observer=typeof MutationObserver==='function'?new MutationObserver(()=>void render()):null;
 const shell=root.getElementById?.('app');
 if(shell)observer?.observe(shell,{childList:true,subtree:true});
 const update=()=>void render(true);
 app.addEventListener('evercraft:account-changed',update);
 app.addEventListener('pageshow',update);
 const denied=()=>{
   active?.abort();
   const target=root.querySelector(mountSelector);
   if(!target)return;
   target.querySelector?.('form')?.remove();
   const status=target.querySelector?.('[role=status]');
   if(status)status.textContent='Account settings couldn’t load. Local profile and media are still available.';
 };
 app.addEventListener('evercraft:social-read-denied',denied);
 void render();
 return ()=>{active?.abort();observer?.disconnect();app.removeEventListener?.('evercraft:account-changed',update);app.removeEventListener?.('pageshow',update);app.removeEventListener?.('evercraft:social-read-denied',denied);};
}
