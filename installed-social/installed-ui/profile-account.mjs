// Add account-backed controls to the regular profile editor.
const path='/api/home-screen/social';
const selfPath=path+'?view=profile';
const mountSelector='[data-evercraft-profile-account]';

export function observeAccountProfile({api,snapshot,root=document,app=window}){
 let mount,active;
 const make=(parent,type,value,attributes={})=>{
   const node=root.createElement(type);
   if(value)node.textContent=value;
   for(const [key,content] of Object.entries(attributes))node.setAttribute(key,content);
   parent.append(node);
   return node;
 };
 async function render(force=false){
   const target=root.querySelector(mountSelector);
   if(!force&&target===mount)return;
   active?.abort();
   mount=target;
   if(!target)return;
   const guard=active=new AbortController();
   const state=snapshot();
   target.replaceChildren();
   target.hidden=state?.state!=='signed-in';
   if(target.hidden)return;

   const live=()=>!guard.signal.aborted&&target.isConnected&&snapshot()?.state==='signed-in'&&snapshot()?.generation===state.generation;
   const status=make(target,'p','Loading Social settings…',{class:'mut',role:'status'});
   const profile=api(selfPath,null,guard.signal).then(({data})=>data?.relationship==='self'?data:null,()=>null);
   let handle,accepting;
   target.addEventListener('evercraft:save-profile',event=>{
     const {name,bio}=event.detail;
     const username=handle?.value.trim(),requests=accepting?.checked;
     event.detail.save=(async()=>{
       const data=await profile;
       if(!live())throw Error('Account changed');
       if(!data){
         if(name!==undefined||bio!==undefined)throw Error('Social profile unavailable');
         return false;
       }
       const settings={
         operation:'profile',name:name??data.display_name,bio:bio??(data.bio||''),
         handle:username??(data.handle||''),requests:requests??Boolean(data.accepts_requests),
         theme:data.theme||'violet',discoverable:Boolean(data.discoverable)
       };
       if(settings.name!==data.display_name||settings.bio!==(data.bio||'')||
         settings.handle!==(data.handle||'')||settings.requests!==Boolean(data.accepts_requests)){
         await api(path,settings,guard.signal);
         if(!live())throw Error('Account changed');
       }
       return true;
     })();
   },{signal:guard.signal});

   const data=await profile;
   if(!live())return;
   if(!data){
     status.textContent='Social settings couldn’t load. Reopen Edit Profile to try again.';
     return;
   }
   status.textContent='';
   const username=make(target,'label','',{class:'fld'});
   make(username,'span','Username');
   handle=make(username,'input','',{autocomplete:'off',autocapitalize:'none',pattern:'[A-Za-z0-9_]{3,24}',maxlength:'24'});
   handle.value=data.handle||'';
   const requests=make(target,'label','',{class:'profile-requests'});
   accepting=make(requests,'input','',{type:'checkbox'});
   accepting.checked=Boolean(data.accepts_requests);
   make(requests,'span','Allow friend requests');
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
