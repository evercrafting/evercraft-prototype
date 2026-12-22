import {createInstalledSettings,addAccountSettingsUI} from './settings.mjs?v=account-settings-session1-profile-polish1-semantic-states1-success-notice1-syncsettings1';
import {createAppAccount,routes} from './app-account.mjs?v=phone-signin1-profile-polish1';
import {pagesClient} from '../pages-client.mjs?v=social-session-recovery1';
import {bindFeedbackPresentation,bindInstalledFeedback} from '../feedback-form.mjs?v=installed-feedback3-support-polish1-verified-success1';
bindFeedbackPresentation(document);
const appURL=location.origin==='https://joinevercraft.com'?'https://joinevercraft.com/':'https://evercrafting.github.io/evercraft-prototype/';
const brokerURL='https://evercraft-owner-social.evercraft-app.workers.dev';
if(location.origin===new URL(appURL).origin&&location.pathname===new URL(appURL).pathname){
  const deadline=(url,options)=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),new URL(url).pathname==='/account/feedback/submit'?45000:6500);
    return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer));
  };
  const client=pagesClient({browser:window,appURL,brokerURL,transport:deadline,authorizationURL:brokerURL,authorizationPath:'/auth/pages-social'});
  bindInstalledFeedback(document,client);
  const root=document.documentElement;
  root.dataset.evercraftAuth='checking';
  const account=createAppAccount({client,storage:localStorage,localByDefault:window.__EC5_INSTALLED_LOCAL_SHELL===true,notify(detail){
    root.dataset.evercraftAuth=detail.state;
    if(detail.state!=='signed-in'&&!account.localAccess())root.classList.remove('si-skip');
    if(detail.state!=='signed-in'&&!account.localAccess())root.classList.remove('evercraft-shell-ready');
    window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail}));
  },navigate(hash){
    if(location.hash!==hash)location.hash=hash;
    else if(/^#\/account-/.test(hash))window.dispatchEvent(new HashChangeEvent('hashchange'));
  }});
  window.EvercraftAccount=account;
  // Protected account-library integration remains dark until the complete
  // durable route and ordinary authenticated acceptance checks pass.
  // No runtime query, local storage, or account-controlled activation flag.
  const accountLibraryReleaseReady=false;
  // Separate protected owner-inventory acceptance. Never infer from the
  // deck sync flag or enable with a URL, storage or user-controlled setting.
  const collectionsReleaseReady=false;
  if(accountLibraryReleaseReady){
    const binding=import("../../account-sync/installed-shell-bootstrap.mjs").then(({connectInstalledAccountSync})=>
      connectInstalledAccountSync({enabled:true,collectionsEnabled:collectionsReleaseReady,account,client,window}));
    // Install the routing fence synchronously, even while IndexedDB opens.
    // A failed initialization cannot fall back to the retired profile writer.
    Object.defineProperty(window,'EvercraftAccountSyncProfileWrite',{value:async request=>{
      const active=await binding;
      return active.writeSocialProfile(request);
    },writable:false,configurable:false});
    void binding.catch(()=>status('Account synchronization is unavailable. Reopen EverCraft to try again.'));
  }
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
  void refresh();
}
