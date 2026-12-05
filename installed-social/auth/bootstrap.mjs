import {createAppAccount,routes} from './app-account.mjs';
import {pagesClient} from '../pages-client.mjs';
const appURL='https://evercrafting.github.io/evercraft-prototype/';
const brokerURL='https://evercraft-owner-social.evercraft-app.workers.dev';
if(location.origin===new URL(appURL).origin&&location.pathname===new URL(appURL).pathname){
  const client=pagesClient({browser:window,appURL,brokerURL,authorizationURL:brokerURL,authorizationPath:'/auth/pages-social'});
  const account=createAppAccount({client,storage:localStorage,notify(detail){
    window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail}));
  },navigate(hash){
    if(location.hash!==hash)location.hash=hash;
    else if(/^#\/account-/.test(hash))window.dispatchEvent(new HashChangeEvent('hashchange'));
  }});
  window.EvercraftAccount=account;
  function status(message){const box=document.querySelector('[data-auth-status]');if(box)box.textContent=message||'';}
  function unveil(){for(const b of document.querySelectorAll('[data-a="google"][data-verified-auth],[data-evercraft-local]'))b.disabled=false;}
  const refresh=async()=>{
    const current=await account.getStatus({force:true});
    unveil();
    if(current.state==='signed-in'&&(!location.hash||location.hash==='#/signin'))location.hash='#/home';
    if(current.issue)status(current.issue);
  };
  async function signIn(route){
    status('Checking your account…');
    const result=await account.signIn(route);
    if(result.state==='redirecting')status('Continuing to Google…');
    else status(result.issue);
  }
  window.addEventListener('evercraft:app-sign-in-request',event=>{
    const route=event.detail?.returnTo;
    if(!Object.hasOwn(routes,route))return;
    event.preventDefault();
    void signIn(route);
  });
  document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target.closest('[data-a="google"],[data-a="signout"],[data-evercraft-local]'):null;
    if(!target)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(target.hasAttribute('data-evercraft-local'))account.useLocal();
    else if(target.dataset.a==='signout')void account.signOut().then(a=>status(a.issue));
    else void signIn('#/home');
  },true);
  window.addEventListener('pageshow',()=>void refresh());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  window.addEventListener('storage',event=>{
    if(event.key==='evercraft:installed-pilot:v1:session'){account.invalidate();void refresh();}
  });
  window.addEventListener('evercraft:account-session-cleared',()=>{account.invalidate();void refresh();});
  unveil();
  void refresh();
}
