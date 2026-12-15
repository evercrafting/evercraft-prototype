const providers={google:'Google',discord:'Discord',apple:'Apple'};
export function createInstalledSettings(client){
  return Object.freeze({
    async read(){
      const r=await client.action('settings.read');
      if(!r||!Array.isArray(r.providers)||!r.providers.every(p=>Object.hasOwn(providers,p))||
        typeof r.friendRequests!=='boolean'||typeof r.directMessages!=='boolean'||typeof r.canRequestDeletion!=='boolean')
        throw Error('Invalid account settings response');
      return r;
    },
    async saveAlerts(friendRequests,directMessages){
      if([friendRequests,directMessages].some(v=>typeof v!=='boolean'))throw TypeError('Expected alert preferences');
      if((await client.action('settings.saveAlerts',{friendRequests,directMessages}))?.saved!==true)throw Error('Settings were not saved');
    },
    async requestDeletion(confirmed){
      if(confirmed!==true)throw TypeError('Confirmation is required');
      if((await client.action('settings.requestDeletion',{confirmed:true}))?.requested!==true)throw Error('Request was not confirmed');
    },
  });
}
export function addAccountSettingsUI({window,account,settings}){
  const doc=window.document;
  let panel, generation, dispose=()=>{};
  function mount(force=false){
    const el=doc.querySelector('#installed-account-settings');
    const s=account.snapshot();
    if(!force&&el===panel&&s.generation===generation)return;
    dispose();
    panel=el;generation=s.generation;
    if(!el)return;
    let active=true;
    dispose=()=>{active=false};
    const alive=()=>active&&el.isConnected&&account.snapshot().generation===s.generation;
    const pick=k=>el.querySelector('[data-account-setting="'+k+'"]');
    const status=pick('status'), controls=pick('controls'), deletion=pick('deletion'), confirmation=pick('confirmation');
    const tell=t=>{if(alive())status.textContent=t};
    const section=el.closest('[data-account-settings-section]');
    section.hidden=s.state!=='signed-in'&&s.state!=='unavailable';
    controls.hidden=true;
    deletion.hidden=true;
    confirmation.hidden=true;
    pick('confirm').checked=false;
    pick('submit').disabled=true;
    if(s.state!=='signed-in'){
      tell(s.state==='unavailable'?'Account settings are temporarily unavailable.':'');
      return;
    }
    tell('Loading account settings…');
    const read=async()=>{
      try{
        const value=await settings.read();
        if(!alive())return;
        pick('providers').textContent=value.providers.map(p=>providers[p]).join(', ')||'No connected providers reported';
        pick('friendRequests').checked=value.friendRequests;
        pick('directMessages').checked=value.directMessages;
        controls.hidden=false;
        deletion.hidden=!value.canRequestDeletion;
        tell('');
      }catch{tell('Account controls are currently unavailable. Your settings and saved decks haven’t changed.')}
    };
    const perform=async(button,fn,onSuccess,failure)=>{
      if(!alive()||button.disabled)return;
      button.disabled=true;tell('Working…');
      try{await fn();if(alive())onSuccess()}
      catch{tell(failure)}
      finally{if(alive())button.disabled=false}
    };
    const save=pick('save');
    save.onclick=()=>void perform(save,()=>settings.saveAlerts(pick('friendRequests').checked,pick('directMessages').checked),
      ()=>tell('Saved notification preferences.'),'Couldn’t confirm that your preferences were saved. Try again.');
    pick('openDeletion').onclick=()=>{confirmation.hidden=false;pick('confirm').focus()};
    const submit=pick('submit');
    pick('cancel').onclick=()=>{confirmation.hidden=true;pick('confirm').checked=false;submit.disabled=true;pick('openDeletion').focus()};
    pick('confirm').onchange=()=>{submit.disabled=!pick('confirm').checked};
    submit.onclick=()=>void perform(submit,()=>settings.requestDeletion(pick('confirm').checked),
      ()=>{deletion.hidden=true;status.scrollIntoView({block:'nearest'});tell('Deletion request submitted. No account or device data was erased.');},
      'Couldn’t verify submission. Check back before submitting another request.');
    void read();
  }
  new window.MutationObserver(()=>mount()).observe(doc.body,{childList:true,subtree:true});
  window.addEventListener('evercraft:account-changed',()=>mount(true));
  mount();
}
