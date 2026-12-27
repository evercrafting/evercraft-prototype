import {deviceRenewal,indexedDeviceKeys,installedSessionRenewals as renewals} from './device-renewal.mjs?v=shared-session1';

const recoverableReads=new Set(['profile.read','friends.read','friends.ownCode','friends.blocks','friends.find','settings.read','messages.list','messages.thread','inbox.read']);
const groupActions=new Set(['group.create','group.list','group.members','group.invite','group.pending','group.accept','group.send','group.read','group.leave','group.transfer','group.mark','group.block','group.report']);
const groupReads=new Set(['group.list','group.members','group.pending','group.read']);
const scopes=new Set(['home','profile','friends','messages','inbox']);
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const token=/^[A-Za-z0-9_-]{43}$/;
const pendingKey='evercraft:installed-pilot:v1:pending', sessionKey='evercraft:installed-pilot:v1:session';
export function pagesClient({browser, appURL, brokerURL, authorizationURL=brokerURL, authorizationPath='/account/social/authorize', transport=fetch, now=Date.now, enrollRenewal=false, enableGroupDm=false, enableGroupMedia=false, enableDmMedia=false, enableVoice=false, enableSharedWallpaper=false, enablePeerAvatar=false, enablePresence=false, keys=indexedDeviceKeys(browser)}){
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
  async function post(path,payload,bearer,signal){
    return transport(new URL('/account/social/'+path,api),{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},body:JSON.stringify(payload),...(signal&&{signal})});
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
  async function actionRequest(action,params={},signal,group=false){
      signal?.throwIfAborted();
      let active=await verifiedSession();
      signal?.throwIfAborted();
      const send=session=>post('action',{...params,action,...session.device&&{device:session.device}},session.access,signal);
      let response=await send(active);
      signal?.throwIfAborted();
      if(response.status===401&&active.device&&sameSession(active)){
        try{
          active=await refreshSession(active,active.access);
          signal?.throwIfAborted();
          // A request can be rejected while another client is rotating
          // the same grant. Resolve renewal before clearing shared identity.
          // Retrying reads is safe; never automatically replay mutations.
          if((group?groupReads:recoverableReads).has(action))response=await send(active);
          else throw Object.assign(Error('Session renewed; retry the action'),{status:503});
        }catch(error){
          if(error.status!==401||!current(active))throw error;
          // A rejected renewal falls through to the shared session expiry handling.
        }
      }
      signal?.throwIfAborted();
      if(!response.ok){
        if(response.status===401&&current(active)){
          removeSession('expired');
          if(active.keyId)await renewal.forget(active.keyId).catch(()=>{});
        }
        throw Object.assign(Error('Social unavailable'),{status:response.status});
      }
      const {data}=await response.json();
      signal?.throwIfAborted();
      // Ignore a response belonging to a signed-out or switched account.
      if(!sameSession(active))
        throw Object.assign(Error('Account changed'),{status:401});
      return data;
  }
  const mediaRoot='/account/social/media';
  const mediaId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  async function mediaRequest(path,{method,body,signal}={}){
    const isUpload=path===mediaRoot&&method==='POST'&&body instanceof FormData;
    // GET may ask for the small private preview: exactly '?rendition=thumb' and nothing else.
    const [object,query]=typeof path==='string'?path.split('?'):[];
    const isObject=typeof path==='string'&&object.startsWith(mediaRoot+'/')&&
      mediaId.test(object.slice(mediaRoot.length+1))&&['GET','DELETE'].includes(method)&&body===undefined&&
      (query===undefined||(query==='rendition=thumb'&&method==='GET'));
    if(!isUpload&&!isObject)throw Object.assign(Error('Invalid attachment request'),{status:400});
    return privateRequest(path,{method,body,signal});
  }
  const voiceRoot='/account/social/voice';
  const voiceUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const voiceClient=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  async function voiceRequest(path,{method,body,signal,headers}={}){
    const input=new Headers(headers);
    const send=typeof path==='string'&&/^\/account\/social\/voice\/send\/(direct|group)\/[^/]+\/[^/]+$/.exec(path);
    let valid=false;
    if(send&&method==='POST'&&body instanceof Blob&&body.type==='audio/wav'){
      const [,kind,target,clientId]=path.match(/^\/account\/social\/voice\/send\/(direct|group)\/([^/]+)\/([^/]+)$/);
      valid=voiceUuid.test(target)&&voiceClient.test(clientId)&&
        input.get('Content-Type')==='audio/wav'&&/^[0-9a-f]{64}$/.test(input.get('X-Content-Sha256')||'')&&
        [...input.keys()].every(key=>['content-type','x-content-sha256'].includes(key));
    }else if(path===voiceRoot+'/metadata'&&method==='POST'&&typeof body==='string'){
      valid=input.get('Content-Type')==='application/json'&&[...input.keys()].every(key=>key==='content-type')&&body.length<=4096;
    }else if(typeof path==='string'&&path.startsWith(voiceRoot+'/')&&voiceUuid.test(path.slice(voiceRoot.length+1))&&
      ['GET','DELETE'].includes(method)&&body===undefined){
      valid=[...input].length===0;
    }
    if(!valid)throw Object.assign(Error('Invalid voice request'),{status:400});
    return privateRequest(path,{method,body,signal,extraHeaders:Object.fromEntries(input)});
  }
  // The candidate is independently released only after the genuine group
  // backend passes. Reuse the existing session-bound private stream.
  async function groupMediaRequest(path,{method,body,signal}={}){
    const {isGroupMediaRequest}=await import('./installed-ui/group-media-transport.mjs');
    if(!isGroupMediaRequest(path,{method,body}))throw Object.assign(Error('Invalid group attachment request'),{status:400});
    return privateRequest(path,{method,body,signal});
  }
  // Realtime wake-up long-poll: a bare baseline read, or a read holding for a change after a numeric cursor.
  async function eventsRequest({cursor=null,signal}={}){
    if(cursor!==null&&!/^(0|[1-9][0-9]{0,17})$/.test(String(cursor)))throw Object.assign(Error('Invalid events request'),{status:400});
    return privateRequest('/account/social/events'+(cursor===null?'':'?cursor='+cursor),{method:'GET',signal});
  }
  const wallpaperRoot='/account/social/wallpaper/';
  const groupWallpaperRoot='/account/social/group-wallpaper/';
  const wallpaperId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  async function wallpaperRequest(path,{method,body,headers,signal}={}){
    const input=new Headers(headers);
    const share=input.get('X-EverCraft-Share-Wallpaper')==='yes';
    // A group path is accepted only when the group DM bundle is also enabled; both keep the same id shape.
    const root=typeof path!=='string'?null:path.startsWith(wallpaperRoot)?wallpaperRoot
      :enableGroupDm===true&&path.startsWith(groupWallpaperRoot)?groupWallpaperRoot:null;
    const valid=root!==null&&wallpaperId.test(path.slice(root.length));
    const read=['HEAD','GET'].includes(method)&&body===undefined&&!share;
    const clear=method==='DELETE'&&share&&body===undefined;
    const replace=method==='PUT'&&share&&body instanceof Blob&&body.type==='image/jpeg';
    if(!valid||(!read&&!clear&&!replace))throw Object.assign(Error('Invalid wallpaper request'),{status:400});
    return privateRequest(path,{method,body,signal,extraHeaders:{
      ...share&&{'X-EverCraft-Share-Wallpaper':'yes'},...replace&&{'Content-Type':'image/jpeg'},
    }});
  }
  function avatarRequest(peer,asset,rendition,{signal}={}){
    if(!mediaId.test(peer)||(asset!==undefined&&(!mediaId.test(asset)||!['original','still'].includes(rendition))))
      throw Object.assign(Error('Invalid avatar request'),{status:400});
    return privateRequest('/account/social/peer-avatar/'+peer+(asset===undefined?'':'/'+asset+'/'+rendition),{method:'GET',signal});
  }
  // The owner's own avatar share: an explicit PUT of one static JPEG, or an empty explicit stop-sharing DELETE.
  // The path is fixed; the Worker binds the share to the verified caller, so no id ever travels from here.
  async function avatarShareRequest({method,body,headers,signal}={}){
    const share=new Headers(headers).get('X-EverCraft-Share-Avatar')==='yes';
    // A JPEG the phone prepared, or the picked GIF itself (the Worker canonicalizes it and renders its still).
    const replace=method==='PUT'&&share&&body instanceof Blob&&(body.type==='image/jpeg'||body.type==='image/gif');
    const stop=method==='DELETE'&&share&&body===undefined;
    if(!replace&&!stop)throw Object.assign(Error('Invalid avatar share request'),{status:400});
    return privateRequest('/account/social/peer-avatar',{method,body,signal,extraHeaders:{
      'X-EverCraft-Share-Avatar':'yes',...replace&&{'Content-Type':body.type},
    }});
  }
  async function privateRequest(path,{method,body,signal,extraHeaders}){
    signal?.throwIfAborted();
    const active=await verifiedSession();
    const requireCurrent=()=>{
      signal?.throwIfAborted();
      if(!sameSession(active))throw Object.assign(Error('Account changed'),{status:401});
    };
    requireCurrent();
    const response=await transport(new URL(path,api),{
      method,body,signal,mode:'cors',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+active.access,...active.device&&{'X-EverCraft-Device':active.device},...extraHeaders},
    });
    try{requireCurrent();}
    catch(error){void response.body?.cancel().catch(()=>{});throw error;}
    if(!response.body)return response;
    if(method==='HEAD'||[204,205,304].includes(response.status)){
      void response.body.cancel().catch(()=>{});
      return new Response(null,{status:response.status,headers:response.headers});
    }
    // A sign-out or switch during the download also invalidates the bytes.
    const stream=response.body.pipeThrough(new TransformStream({
      transform(chunk,controller){requireCurrent();controller.enqueue(chunk);},
      flush(){requireCurrent();},
    }));
    return new Response(stream,{status:response.status,headers:response.headers});
  }
  async function signedPresence(path,payload={},signal) {
    const active=await verifiedSession();
    if(!token.test(active.device||'')||!sameSession(active)||signal?.aborted)throw Error('No current presence device');
    const result=await post('presence/'+path,{device:active.device,...payload},active.access,signal);
    if(!result.ok||!sameSession(active)||signal?.aborted)throw Error('Presence unavailable');
    const value=await result.json();
    if(!sameSession(active)||signal?.aborted)throw Error('Presence session changed');
    return value;
  }
  return {
    ...(enableDmMedia===true&&{mediaRequest}),
    ...(enableVoice===true&&{voiceRequest}),
    ...(enableGroupDm===true&&enableGroupMedia===true&&{groupMediaRequest}),
    ...(enableGroupDm===true&&{eventsRequest}),
    ...(enableSharedWallpaper===true&&{wallpaperRequest}),
    ...(enablePeerAvatar===true&&{avatarRequest,avatarShareRequest}),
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
      const authorize=new URL(authorizationPath,authorization);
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
    ...(enablePresence===true&&{presence:{
      ticket:async signal=>(await signedPresence('ticket',{},signal))?.ticket,
      readPeers:signal=>signedPresence('peers',{checked:true},signal),
      readSelf:signal=>signedPresence('state',{},signal),
      setSelf:async (state,signal)=>(await signedPresence('state',{state},signal))?.confirmed===true,
      openSocket(protocol){
        const url=new URL('/account/social/presence',api);
        url.protocol='wss:';
        return new browser.WebSocket(url.href,protocol);
      }
    }}),
    action: (action,params={}) => {
      if(typeof action==='string'&&action.startsWith('group.'))
        throw Object.assign(Error('Group chat is unavailable'),{status:404});
      return actionRequest(action,params);
    },
    ...(enableGroupDm===true&&{groupAction:async(action,params,{signal}={})=>{
      if(!groupActions.has(action))
        throw Object.assign(Error('Unknown group action'),{status:404});
      return actionRequest(action,params,signal,true);
    }}),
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
