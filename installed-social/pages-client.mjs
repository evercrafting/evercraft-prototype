const scopes=new Set(['home','profile','friends','messages','inbox']);
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const token=/^[A-Za-z0-9_-]{43}$/;
const pendingKey='evercraft:installed-pilot:v1:pending', sessionKey='evercraft:installed-pilot:v1:session';
export function pagesClient({browser, appURL, brokerURL, authorizationURL=brokerURL, authorizationPath='/account/social/authorize', transport=fetch, now=Date.now}){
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
  return {
    async login(view){
      if(here.pathname!==app.pathname||!scopes.has(view))throw Error('Unexpected sign-in route');
      const verifier=random(), state=random();
      const challenge=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
      browser.localStorage.setItem(pendingKey,JSON.stringify({state,verifier,expires:now()+10*60*1000}));
      const authorize=new URL(authorizationPath,authorization);
      authorize.search=new URLSearchParams({state,challenge,view});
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
      const response=await post('redeem',{code,state,verifier:pending.verifier});
      if(!response.ok)throw Error('Sign-in unavailable');
      const {access,expires,next}=await response.json();
      const safe=new URL(next);
      const returnView=safe.hash==='#/home'?'home':safe.hash.startsWith('#/account-')?safe.hash.slice(10):'';
      if(!token.test(access||'')||!Number.isFinite(expires)||expires<=now()||safe.origin!==app.origin||safe.pathname!==app.pathname||safe.search||!scopes.has(returnView))throw Error('Unexpected sign-in response');
      browser.localStorage.setItem(sessionKey,JSON.stringify({access,expires}));
      browser.location.replace(safe.href);
      return safe.href;
    },
    async action(action,params={}){
      const active=read(sessionKey);
      if(!active)throw Object.assign(Error('No verified account session'),{status:401});
      if(active.expires<=now()){
        removeSession('expired');
        throw Object.assign(Error('Account session expired'),{status:401,reason:'expired'});
      }
      const response=await post('action',{...params,action},active.access);
      if(!response.ok){
        if(response.status===401&&active.access===read(sessionKey)?.access)removeSession('expired');
        throw Object.assign(Error('Social unavailable'),{status:response.status});
      }
      return (await response.json()).data;
    },
    async submitFeedback(form){
      const active=read(sessionKey);
      if(!active||!token.test(active.access||'')||!Number.isFinite(active.expires)||active.expires<=now())
        throw Object.assign(Error('Sign in to send feedback. Your draft is still here.'),{status:401});
      let response;
      try{
        response=await transport(new URL('/account/feedback/submit',api),{
          method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
          referrerPolicy:'no-referrer',headers:{Authorization:'Bearer '+active.access},body:form,
        });
      }catch{throw Error('Couldn’t reach Evercraft. Your draft is still here.');}
      if(response.status===401){
        if(active.access===read(sessionKey)?.access)removeSession('expired');
        throw Object.assign(Error('Your session expired. Your draft is still here.'),{status:401});
      }
      if(response.status===429)throw Error('Too many reports right now. Your draft is still here.');
      const result=response.ok?await response.json().catch(()=>null):null;
      if(!result||typeof result.id!=='string'||!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(result.id)))
        throw Error('Evercraft didn’t confirm the report. Your draft is still here.');
      return result.id;
    },
    async logout(){
      const bearer=read(sessionKey)?.access;removeSession('signed-out');
      if(bearer){const response=await post('revoke',{},bearer);if(!response.ok)throw Error('Device cleared, but server revocation may not have finished');}
    },
  };
}
