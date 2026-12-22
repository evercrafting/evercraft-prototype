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
export function addAccountSettingsUI({window,account,settings,accountBackup}){
  const doc=window.document;
  let panel, generation, dispose=()=>{},admit=()=>false;
  // Keep the mounted shell's event admission bound to the actual verified
  // controls, not a forged data-account-setting attribute. The retained
  // confirmation nodes remain valid when moved into the existing sheet.
  Object.defineProperty(window,'EvercraftInstalledSettingsSurface',{value:Object.freeze({allows:node=>admit(node)}),writable:false,configurable:false});
  function mount(force=false){
    const el=doc.querySelector('#installed-account-settings');
    const s=account.snapshot();
    if(!force&&el===panel&&s.generation===generation)return;
    dispose();admit=()=>false;
    panel=el;generation=s.generation;
    if(!el)return;
    let active=true;
    dispose=()=>{active=false};
    const alive=()=>active&&el.isConnected&&account.snapshot().generation===s.generation;
    const pick=k=>el.querySelector('[data-account-setting="'+k+'"]');
    const status=pick('status'), controls=pick('controls'), deletion=pick('deletion'), confirmation=pick('confirmation');
    const tell=(text,tone="")=>{
      if(!alive())return;
      status.textContent=text;
      if(tone)status.dataset.tone=tone;
      else delete status.dataset.tone;
    };
    const section=el.closest('[data-account-settings-section]');
    section.hidden=s.state!=='signed-in'&&s.state!=='unavailable';
    controls.hidden=true;
    if(deletion)deletion.hidden=true;
    if(confirmation){confirmation.hidden=true;pick('confirm').checked=false;pick('submit').disabled=true}
    if(s.state!=='signed-in'){
      tell(s.state==='unavailable'?'Account settings are temporarily unavailable.':'');
      return;
    }
    tell('Loading account settings…');
    let verifiedAlerts;
    const alerts={friendRequests:pick('friendRequests'),directMessages:pick('directMessages')};
    const admitted=['friendRequests','directMessages','save','openDeletion','confirm','cancel','submit'].map(pick).filter(Boolean);
    const labels=admitted.map(node=>node.closest('label')).filter(Boolean);
    admit=node=>alive()&&account.snapshot().state==='signed-in'&&!!node&&[...admitted,...labels].some(control=>control.isConnected&&control.contains(node));
    const paintAlerts=value=>{for(const key of Object.keys(alerts))if(alerts[key])alerts[key].checked=value[key]};
    const read=async()=>{
      try{
        const value=await settings.read();
        if(!alive())return;
        const connected=pick('providers');
        if(connected)connected.textContent=value.providers.map(p=>providers[p]).join(', ')||'No connected providers reported';
        verifiedAlerts=value;paintAlerts(value);
        controls.hidden=false;
        if(deletion)deletion.hidden=!value.canRequestDeletion;
        tell('');
      }catch{tell('Account controls are currently unavailable. Your settings and saved decks haven’t changed.')}
    };
    const perform=async(button,fn,onSuccess,failure)=>{
      if(!alive()||button.disabled)return;
      button.disabled=true;window.EvercraftSuccessNotice?.dismiss(status);tell('Working…');
      try{await fn();if(alive())onSuccess()}
      catch{tell(failure)}
      finally{if(alive())button.disabled=false}
    };
    const save=pick('save');
    if(save)save.onclick=async()=>{
      if(!alive()||save.disabled||!verifiedAlerts)return;
      const keys=Object.keys(alerts),desired=Object.fromEntries(keys.map(key=>[key,alerts[key].checked]));
      for(const key of keys)alerts[key].disabled=true;
      try{
        await perform(save,async()=>{
          await settings.saveAlerts(desired.friendRequests,desired.directMessages);
          const persisted=await settings.read();
          if(!alive())throw Error('Account changed');
          verifiedAlerts=persisted;
          if(keys.some(key=>persisted[key]!==desired[key]))throw Error('Settings could not be confirmed');
        },()=>{
          if(window.EvercraftSuccessNotice?.settingsSaved(status)){
            status.dataset.tone='shared-success';
          }else tell('Saved notification preferences.','confirmed');
        },'Couldn’t confirm your notification preferences. Check the switches before retrying.');
        if(alive())paintAlerts(verifiedAlerts);
      }finally{
        if(alive())for(const key of keys)alerts[key].disabled=false;
      }
    };
    if(!confirmation){void read();return}
    const confirm=pick('confirm'),submit=pick('submit'),cancel=pick('cancel');
    let closeConfirmation;
    const resetConfirmation=()=>{
      confirmation.hidden=true;confirm.checked=false;submit.disabled=true;closeConfirmation=null;
    };
    pick('openDeletion').onclick=()=>{
      confirmation.hidden=false;
      const present=window.EvercraftAccountSheets?.showDeletion;
      closeConfirmation=typeof present==='function'?present(confirmation,resetConfirmation):null;
      cancel.focus({preventScroll:true});
    };
    cancel.onclick=()=>{
      if(closeConfirmation){closeConfirmation();return}
      resetConfirmation();pick('openDeletion').focus();
    };
    confirm.onchange=()=>{submit.disabled=!confirm.checked};
    submit.onclick=()=>void perform(submit,()=>settings.requestDeletion(confirm.checked),
      ()=>{
        closeConfirmation?.();deletion.hidden=true;
        status.scrollIntoView({block:'nearest'});
        tell('Deletion request submitted. No account or device data was erased.','confirmed');
      },
      'Couldn’t verify submission. Check back before submitting another request.');
    void read();
  }
  new window.MutationObserver(()=>mount()).observe(doc.body,{childList:true,subtree:true});
  window.addEventListener('evercraft:account-changed',()=>mount(true));
  mount();
  // Optional, already verified account-only composition supplied by the
  // protected sync integration. Ordinary settings are unchanged while dark.
  accountBackup?.mount({window,account});
}

