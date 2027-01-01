import {connectInstalledCommunityLifecycle} from '../../commander-intelligence/community-installed-host.mjs';
import {mountCommunityDecks} from '../community-decks-ui.mjs';
import {connectProfileCommunityFromSharedLifecycle,hasInstalledProfileCommunityDemand,observeInstalledProfileCommunityDemand,configureInstalledProfileFriendDemand} from '../installed-ui/profile-community-host.mjs';
import {createInstalledSettings,addAccountSettingsUI} from './settings.mjs?v=account-settings-session1-profile-polish1-semantic-states1-success-notice1-syncsettings1';
import {createAppAccount,routes} from './app-account.mjs?v=phone-signin1-profile-polish1';
import {pagesClient} from '../pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1-reject2-community-discovery1';
import {createAccountReleaseAdmission,readAnalyzedPublicationCapabilities} from '../../account-sync/release-admission.mjs?v=retained-device-sync1-grimoire1';
import {bindFeedbackPresentation,bindInstalledFeedback} from '../feedback-form.mjs?v=installed-feedback3-support-polish1-verified-success1';
bindFeedbackPresentation(document);
const appURL=location.origin==='https://joinevercraft.com'?'https://joinevercraft.com/':'https://evercrafting.github.io/evercraft-prototype/';
const brokerURL='https://evercraft-owner-social.evercraft-app.workers.dev';
if(location.origin===new URL(appURL).origin&&location.pathname===new URL(appURL).pathname){
  const deadline=(url,options)=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),new URL(url).pathname==='/account/feedback/submit'?45000:6500);
    const upstream=options?.signal,abort=()=>controller.abort();
    if(upstream?.aborted)abort();else upstream?.addEventListener('abort',abort,{once:true});
    return fetch(url,{...options,signal:controller.signal}).finally(()=>{clearTimeout(timer);upstream?.removeEventListener('abort',abort);});
  };
  const client=pagesClient({browser:window,appURL,brokerURL,transport:deadline,authorizationURL:brokerURL,authorizationPath:'/auth/pages-social'});
  bindInstalledFeedback(document,client);
  const root=document.documentElement;
  root.dataset.evercraftAuth='checking';
  const account=createAppAccount({client,storage:localStorage,localByDefault:window.__EC5_INSTALLED_LOCAL_SHELL===true,notify(detail){
    root.dataset.evercraftAuth=detail.state;
    // Clear recent account visits even if this document never mounted the account library.
    if(detail.state==='signed-out'||detail.state==='signed-in'){
      try{
        const key='evercraft.account.deck-opens.v1',raw=localStorage.getItem(key);
        if(raw!==null){
          let owner=null;try{owner=JSON.parse(raw)?.subject;}catch{}
          const subject=account.syncScope()?.subject;
          if(detail.state==='signed-out'||!subject||owner!==subject)localStorage.removeItem(key);
        }
      }catch{}
    }
    if(detail.state!=='signed-in'&&!account.localAccess())root.classList.remove('si-skip');
    if(detail.state!=='signed-in'&&!account.localAccess())root.classList.remove('evercraft-shell-ready');
    window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail}));
  },navigate(hash){
    if(location.hash!==hash)location.hash=hash;
    else if(/^#\/account-/.test(hash))window.dispatchEvent(new HashChangeEvent('hashchange'));
  }});
  window.EvercraftAccount=account;
  // Protected candidate composition may turn this on only after the paired
  // broker/writer/DB acceptance. Ordinary production adds no probe or delay.
  const analyzedPublicationReleaseReady=true;
  configureInstalledProfileFriendDemand({enabled:analyzedPublicationReleaseReady});
  const community=connectInstalledCommunityLifecycle({window,account,pagesClient:client,profile:{
    hasDemand:hasInstalledProfileCommunityDemand,
    observeDemand:observeInstalledProfileCommunityDemand,
    connect:connectProfileCommunityFromSharedLifecycle,
    presentation:()=>window.EvercraftCommunityPresentation?
      {mountCommon:mountCommunityDecks,...window.EvercraftCommunityPresentation}:null
  }});
  Object.defineProperty(window,'EvercraftCommunityDeckVisibility',{value:community.prepareOwner,writable:false,configurable:false});
  // The ordinary verified account receipt is the only activation authority.
  // Collections has separate protected acceptance, independent of deck mode.
  const collectionsReleaseReady=true;
  async function awaitClassicPorts(){
    if(window.EvercraftAccountSyncPorts)return;
    await new Promise((resolve,reject)=>{
      const ready=()=>{clearTimeout(timer);resolve();};
      const timer=setTimeout(()=>{window.removeEventListener('evercraft:account-library-ports-ready',ready);reject(Error('Account shell unavailable'));},10000);
      window.addEventListener('evercraft:account-library-ports-ready',ready,{once:true});
    });
    if(!window.EvercraftAccountSyncPorts)throw Error('Account shell unavailable');
  }
  // Read only the already-rendered device library shape; do not copy any
  // deck to the account. Unknown/corrupt storage is not an empty library.
  function deviceLibraryState(){
    try{
      const raw=localStorage.getItem('ec5');
      if(raw===null)return 'empty';
      const library=JSON.parse(raw);
      if(!library||typeof library!=='object'||Array.isArray(library))return 'unknown';
      if(library.decks===undefined)return 'empty';
      if(!library.decks||typeof library.decks!=='object'||Array.isArray(library.decks))return 'unknown';
      return Object.keys(library.decks).length?'present':'empty';
    }catch{return 'unknown';}
  }
  // Signed-in reload: the storage-mode receipt and the community admission
  // receipt depend only on the stored session, not on each other or on the
  // profile read. Start both as soon as a stored session exists so they run
  // alongside profile.read. Each early read is used once, by the same check
  // that would otherwise send it, and keeps that check's own validation.
  const earlyAccountReads=new Map();
  function takeEarlyAccountRead(kind){
    const pending=earlyAccountReads.get(kind);
    if(!pending)return null;
    earlyAccountReads.delete(kind);
    return pending;
  }
  function startEarlyAccountReads(){
    let stored=false;
    try{stored=!!localStorage.getItem('evercraft:installed-pilot:v1:session');}catch{}
    if(!stored||earlyAccountReads.size)return;
    const mode=Promise.resolve().then(()=>client.verifiedAccountDataMode());
    mode.catch(()=>{});
    earlyAccountReads.set('mode',mode);
    if(analyzedPublicationReleaseReady){
      const admission=Promise.resolve().then(()=>readAnalyzedPublicationCapabilities({account,client,isCurrent:()=>true,earlySession:true}));
      admission.catch(()=>{});
      earlyAccountReads.set('admission',admission);
    }
  }
  let homeAdmission=null;
  Object.defineProperty(window,'EvercraftAccountHomeState',{value:()=>{
    const accountState=account.snapshot();
    // Accounts without a verified cloud scope can only use the device library.
    if(accountState.state==='signed-in'&&!account.syncScope())return 'device';
    return homeAdmission&&accountState.state==='signed-in'&&homeAdmission.generation===accountState.generation?homeAdmission.state:null;
  },writable:false,configurable:false});
  const admission=createAccountReleaseAdmission({currentScope:()=>account.syncScope(),deviceLibraryState,
    readMode:()=>takeEarlyAccountRead('mode')??client.verifiedAccountDataMode(),notify:status,
    notifyHome:state=>{
      const scope=account.syncScope();if(!scope)return;
      const previous=homeAdmission;
      // A transient periodic refresh failure does not invalidate an already
      // confirmed device library for this same account.
      if(previous?.generation===scope.generation&&(previous.state===state||previous.state==='device'))return;
      homeAdmission={generation:scope.generation,state};
      window.dispatchEvent(new Event('evercraft:home-account-state'));
    },
    async isTransferred(scope){
      const {verifiedDeviceTransfer}=await import('../../account-sync/installed-backup.mjs');
      return verifiedDeviceTransfer({storage:window.localStorage,scope});
    },
    async retain(scope,isCurrent){
      const {connectRetainedDeviceBackup}=await import('../../account-sync/installed-shell-bootstrap.mjs');
      await awaitClassicPorts();
      if(!isCurrent())throw Error('Account changed');
      return connectRetainedDeviceBackup({account,client,window,isCurrent,collectionsEnabled:collectionsReleaseReady});
    },
    async activate(scope,isCurrent){
      const {connectInstalledAccountSync}=await import('../../account-sync/installed-shell-bootstrap.mjs');
      await awaitClassicPorts();
      if(!isCurrent())throw Error('Account changed');
      const features=analyzedPublicationReleaseReady?await (takeEarlyAccountRead('admission')??readAnalyzedPublicationCapabilities({account,client,isCurrent})):{};
      if(!isCurrent())throw Error('Account changed');
      return connectInstalledAccountSync({enabled:true,collectionsEnabled:collectionsReleaseReady,...features,account,client,window});
    }
  });
  Object.defineProperty(window,'EvercraftAccountLibraryAdmission',{value:admission.deviceWritable,writable:false,configurable:false});
  Object.defineProperty(window,'EvercraftAccountSyncProfileWrite',{get:admission.profileWriter,configurable:false});
  window.addEventListener('evercraft:account-changed',()=>void admission.check());
  window.addEventListener('evercraft:account-changed',()=>queueMicrotask(()=>{
    if(account.snapshot().state==='signed-in'&&!account.syncScope())
      window.dispatchEvent(new Event('evercraft:home-account-state'));
  }));
  // A foreground document already open when the protected cutover occurs
  // joins the new mode without relying on a service-worker refresh.
  setInterval(()=>{if(!document.hidden&&account.syncScope())void admission.check();},30000);
  addAccountSettingsUI({window,account,settings:createInstalledSettings(client)});
  function status(message){const box=document.querySelector('[data-auth-status]');if(box)box.textContent=message||'';}
  let discordEnabled=false;
  function unveil(){
    const localMark=document.getElementById('evercraft-signin-mark-template')?.content.firstElementChild;
    if(localMark){
      for(const logo of document.querySelectorAll('.signin img.si-logo'))logo.replaceWith(localMark.cloneNode(true));
    }
    for(const button of document.querySelectorAll('[data-a="google"][data-verified-auth],[data-evercraft-local]')){
      const discord=button.dataset.oauthProvider==='discord';
      if(discord)button.hidden=!discordEnabled;
      button.disabled=discord&&!discordEnabled;
    }
  }
  new MutationObserver(unveil).observe(document.getElementById('app'),{childList:true,subtree:true});
  void client.supportedProviders().then(providers=>{
    discordEnabled=providers.includes('discord');
    unveil();
  }).catch(()=>{});
  function signInReturn(){
    const [,query]=location.hash.split('?');
    const view=new URLSearchParams(query).get('next');
    const route='#/account-'+view;
    return /^#\/signin(?:\?|$)/.test(location.hash)&&Object.hasOwn(routes,route)?route:'#/home';
  }
  const refresh=async()=>{
    const current=await account.getStatus({force:true});
    void admission.check();
    unveil();
    if(current.state==='signed-in'&&(!location.hash||/^#\/signin(?:\?|$)/.test(location.hash)))location.hash=signInReturn();
    if(current.issue)status(current.issue);
  };
  const accountReturn='evercraft:installed-pilot:v1:account-settings-return';
  function rememberSettingsReturn(value){
    try{if(value)sessionStorage.setItem(accountReturn,String(Date.now()+600000));else sessionStorage.removeItem(accountReturn);}catch{}
  }
  async function signIn(route,provider='google'){
    status('Checking your account…');
    rememberSettingsReturn(route==='#/profile/account');
    const result=await account.signIn(route,provider);
    if(result.state!=='redirecting')rememberSettingsReturn(false);
    if(result.state==='redirecting')status(provider==='discord'?'Continuing to Discord…':'Continuing to Google…');
    else status(result.issue);
  }
  window.addEventListener('evercraft:app-sign-in-request',event=>{
    const route=event.detail?.returnTo;
    if(!Object.hasOwn(routes,route))return;
    event.preventDefault();
    void signIn(route);
  });
  document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target.closest('[data-a="google"],[data-a="signout"],[data-evercraft-local],[data-evercraft-retry]'):null;
    if(!target)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(target.hasAttribute('data-evercraft-local'))account.useLocal();
    else if(target.hasAttribute('data-evercraft-retry')){status('Checking your account…');void refresh();}
    else if(target.dataset.a==='signout')void account.signOut().then(a=>status(a.issue));
    else void signIn(signInReturn(),target.dataset.oauthProvider||'google');
  },true);
  window.addEventListener('pageshow',()=>void refresh());
  window.addEventListener('online',()=>void refresh());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  window.addEventListener('storage',event=>{
    if(event.key==='evercraft:installed-pilot:v1:session'){account.invalidate({checking:event.newValue!==null});void refresh();}
  });
  window.addEventListener('evercraft:account-session-cleared',event=>{account.invalidate({reason:event.detail?.reason});unveil();});
  unveil();
  startEarlyAccountReads();
  void refresh();
}
