import {deviceRenewal,indexedDeviceKeys,installedSessionRenewals as renewals} from './device-renewal.mjs?v=shared-session1';
import {createVerifiedDeckTransport} from '../account-sync/verified-transport.mjs';

const recoverableReads=new Set(['profile.read','friends.read','friends.ownCode','friends.blocks','friends.find','settings.read','messages.list','messages.thread','inbox.read','accountDecks.list','accountDecks.read','accountDecks.deleted','accountDecks.history','accountDecks.profile','accountDecks.mode']);
const scopes=new Set(['home','profile','friends','messages','inbox']);
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const token=/^[A-Za-z0-9_-]{43}$/;
const pendingKey='evercraft:installed-pilot:v1:pending', sessionKey='evercraft:installed-pilot:v1:session';
export function pagesClient({browser, appURL, brokerURL, authorizationURL=brokerURL, authorizationPath='/account/social/authorize', transport=fetch, now=Date.now, enrollRenewal=false, keys=indexedDeviceKeys(browser)}){
  const app=new URL(appURL), api=new URL(brokerURL), authorization=new URL(authorizationURL), callback=new URL('account-social-callback.html',app);
  const here=new URL(browser.location.href);
  const serviceOriginOK=url=>url.protocol==='https:'&&url.origin!==app.origin&&url.href===url.origin+'/';
  if(app.protocol!=='https:'||!serviceOriginOK(api)||!serviceOriginOK(authorization)||!['/account/social/authorize','/auth/pages-social'].includes(authorizationPath)||app.origin!==here.origin||![app.pathname,callback.pathname].includes(here.pathname)||app.search||app.hash)throw Error('Unexpected app or broker location');
  function read(key){try{return JSON.parse(browser.localStorage.getItem(key));}catch{return null;}}
  function removeSession(reason){
    const had=!!read(sessionKey);
    browser.localStorage.removeItem(sessionKey);
    if(had&&typeof browser.dispatchEvent==='function'&&typeof CustomEvent==='function')
      browser.dispatchEvent(new CustomEvent('evercraft:account-session-cleared',{detail:{reason}}));
  }
  async function post(path,payload,bearer){
    return transport(new URL('/account/social/'+path,api),{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},body:JSON.stringify(payload)});
  }
  const renewal=deviceRenewal({keys,origin:app.origin,post,now});
  function current(session){return read(sessionKey)?.access===session?.access;}
  async function refreshSession(session, rejectedAccess){
    if(!session.device||(!rejectedAccess&&session.expires>now()+30000))return session;
    if(!renewals.has(browser)){
      const refresh=async()=>{
        const latest=read(sessionKey);
        if(!latest||latest.device!==session.device)throw Object.assign(Error('Account changed'),{status:401});
        if(latest.access!==rejectedAccess&&latest.expires>now()+30000)return latest;
        const {access,expires}=await renewal.use(latest,'renew');
        if(!current(latest))throw Object.assign(Error('Account changed'),{status:401});
        if(!token.test(access||'')||!Number.isFinite(expires)||expires<=now())throw Error('Invalid renewed session');
        const next={...latest,access,expires};
        browser.localStorage.setItem(sessionKey,JSON.stringify(next));
        return next;
      };
      const lock=browser.navigator?.locks;
      const task=lock?lock.request(sessionKey,refresh):refresh();
      const pending=task.finally(()=>renewals.delete(browser));
      renewals.set(browser,pending);
    }
    const next=await renewals.get(browser);
    if(next.device!==session.device||!current(next))throw Object.assign(Error('Account changed'),{status:401});
    return next;
  }
  async function verifiedSession(){
    let active=read(sessionKey);
    if(!active)throw Object.assign(Error('No verified account session'),{status:401});
    try{
      active=await refreshSession(active);
    }catch(error){
      if(error.status===401&&current(active)){
        removeSession('expired');
        if(active.keyId)await renewal.forget(active.keyId).catch(()=>{});
      }
      throw error;
    }
    if(!current(active))throw Object.assign(Error('Account changed'),{status:401});
    if(active.expires<=now()){
      removeSession('expired');
      throw Object.assign(Error('Account session expired'),{status:401,reason:'expired'});
    }
    return active;
  }
  function sameSession(active){
    const latest=read(sessionKey);
    return latest&&(active.device?active.device===latest.device:active.access===latest.access);
  }
  async function actionRequest(action,params={}){
      let active=await verifiedSession();
      const send=session=>post('action',{...params,action,...session.device&&{device:session.device}},session.access);
      let response=await send(active);
      if(response.status===401&&active.device&&sameSession(active)){
        try{
          active=await refreshSession(active,active.access);
          // A request can be rejected while another client is rotating
          // the same grant. Resolve renewal before clearing shared identity.
          // Retrying reads is safe; never automatically replay mutations.
          if(recoverableReads.has(action))response=await send(active);
          else throw Object.assign(Error('Session renewed; retry the action'),{status:503});
        }catch(error){
          if(error.status!==401||!current(active))throw error;
          // A rejected renewal falls through to the shared session expiry handling.
        }
      }
      if(!response.ok){
        if(response.status===401&&current(active)){
          removeSession('expired');
          if(active.keyId)await renewal.forget(active.keyId).catch(()=>{});
        }
        throw Object.assign(Error('Social unavailable'),{status:response.status});
      }
      const {data}=await response.json();
      // Ignore a response belonging to a signed-out or switched account.
      if(!sameSession(active))
        throw Object.assign(Error('Account changed'),{status:401});
      return {data,active};
  }

  return {
    async supportedProviders(){
      const response=await transport(new URL('/auth/providers',api),{
        credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      });
      if(!response.ok)return ['google'];
      const {providers}=await response.json();
      return Array.isArray(providers)&&providers.includes('discord')?['google','discord']:['google'];
    },
    async login(view,provider='google'){
      if(here.pathname!==app.pathname||!scopes.has(view)||!['google','discord'].includes(provider))throw Error('Unexpected sign-in route');
      const verifier=random(), state=random();
      const challenge=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
      browser.localStorage.setItem(pendingKey,JSON.stringify({state,verifier,expires:now()+10*60*1000}));
      // Branded browser navigation only; the broker API and legacy install origin stay intact.
      const branded=app.href==='https://joinevercraft.com/'&&
        api.origin==='https://evercraft-owner-social.evercraft-app.workers.dev'&&
        authorization.origin===api.origin&&authorizationPath==='/auth/pages-social';
      const authorize=new URL(authorizationPath,branded?'https://auth.joinevercraft.com':authorization);
      authorize.search=new URLSearchParams({state,challenge,view,...provider!=='google'&&{provider}});
      browser.location.assign(authorize.href);
    },
    async finish(){
      if(here.pathname!==callback.pathname)throw Error('Not the exact callback');
      const result=new URLSearchParams(here.hash.slice(1));
      browser.history.replaceState(null,'',callback.href);
      const pending=read(pendingKey);
      browser.localStorage.removeItem(pendingKey);
      const code=result.get('code'), state=result.get('state');
      if(!pending||pending.expires<=now()||pending.state!==state||!token.test(code||''))throw Error('Sign-in expired');
      let safe;
      const keyId=enrollRenewal?state:null;
      try{
        const deviceKey=keyId?await renewal.enroll(keyId):null;
        const response=await post('redeem',{code,state,verifier:pending.verifier,...deviceKey&&{deviceKey}});
        if(!response.ok)throw Error('Sign-in unavailable');
        const {access,expires,next,device}=await response.json();
        safe=new URL(next);
        const returnView=safe.hash==='#/home'?'home':safe.hash.startsWith('#/account-')?safe.hash.slice(10):'';
        if(!token.test(access||'')||!Number.isFinite(expires)||expires<=now()||safe.origin!==app.origin||safe.pathname!==app.pathname||safe.search||!scopes.has(returnView))throw Error('Unexpected sign-in response');
        const enrolled=keyId&&token.test(device||'');
        if(keyId&&!enrolled)await renewal.forget(keyId).catch(()=>{});
        browser.localStorage.setItem(sessionKey,JSON.stringify({access,expires,...enrolled&&{device,keyId}}));
      }catch(error){
        if(keyId)await renewal.forget(keyId).catch(()=>{});
        throw error;
      }
      browser.location.replace(safe.href);
      return safe.href;
    },
    async action(action,params={}){
      return (await actionRequest(action,params)).data;
    },
    async verifiedProfile(){
      const {data,active}=await actionRequest('profile.read');
      // Retain only an opaque, synchronous session fence. No token, device
      // grant, email or renewal key is returned to the application.
      return {data,isCurrent:()=>token.test(active.device||'')&&!!sameSession(active)};
    },
    async verifiedAccountDataMode(){
      const {data,active}=await actionRequest('accountDecks.mode');
      return {data,isCurrent:()=>token.test(active.device||'')&&!!sameSession(active)};
    },
    async verifiedAccountProfile(){
      const {data,active}=await actionRequest('accountDecks.profile');
      // Same renewable-session proof as verifiedProfile; no identity fields,
      // credentials or a caller-supplied owner enter the canonical request.
      return {data,isCurrent:()=>token.test(active.device||'')&&!!sameSession(active)};
    },
    // Exact existing #787 client. Keep session/device functions inside
    // this closure; an unadmitted feature does not import or initialize it.
    async communityDeckClient({enabled=false,currentContext}={}){
      if(enabled!==true)return null;
      const {createCommunityDeckClient}=await import('./community-decks-client.mjs');
      return createCommunityDeckClient({enabled:true,brokerURL:api.origin+'/',appOrigin:app.origin+'/',
        currentContext,verifiedSession,sameSession,transport});
    },
    accountDeckSender({enabled=false,currentScope}={}){
      // Only the narrow deck transport sees the existing private session
      // functions. Ordinary actions, feedback and authentication stay intact.
      return createVerifiedDeckTransport({enabled,brokerURL:api.origin+'/',appOrigin:app.origin,
        verifiedSession,sameSession,currentScope,transport});
    },
    async submitFeedback(form){
      let active;
      try{active=await verifiedSession();}
      catch(error){
        if(error.status===401)
          throw Object.assign(Error('Sign in to send feedback. Your draft is still here.'),{status:401});
        throw Error('Couldn’t reach Evercraft. Your draft is still here.');
      }
      let response;
      try{
        response=await transport(new URL('/account/feedback/submit',api),{
          method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
          referrerPolicy:'no-referrer',
          headers:{Authorization:'Bearer '+active.access,...active.device&&{'X-EverCraft-Device':active.device}},
          body:form,
        });
      }catch{throw Error('Couldn’t reach Evercraft. Your draft is still here.');}
      if(response.status===401){
        if(current(active)){
          removeSession('expired');
          if(active.keyId)await renewal.forget(active.keyId).catch(()=>{});
        }
        throw Object.assign(Error('Your session expired. Your draft is still here.'),{status:401});
      }
      if(response.status===429)throw Error('Too many reports right now. Your draft is still here.');
      const result=response.ok?await response.json().catch(()=>null):null;
      if(!sameSession(active)||!result||typeof result.id!=='string'||!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(result.id)))
        throw Error('Evercraft didn’t confirm the report. Your draft is still here.');
      return result.id;
    },
    async logout(){
      const session=read(sessionKey);
      removeSession('signed-out');
      if(session?.device){
        try{await renewal.use(session,'revoke');}
        finally{await renewal.forget(session.keyId);}
      }else if(session?.access){
        const response=await post('revoke',{},session.access);
        if(!response.ok)throw Error('Device cleared, but server revocation may not have finished');
      }
    },
  };
}
