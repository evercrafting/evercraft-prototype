import { parseSocialAction } from '../social-actions.mjs';

const stages = new Set(['profile','friends','messages','inbox']);
const origin = 'https://installed-social-adapter.invalid';
const oldPath = '/api/home-screen/social';
const peerId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const known = ['peerProfile','friendCode','friendLookup','threadCursor','inboxOffset','blockPrivacy'];
export const existingCoverage = Object.freeze(Object.fromEntries(known.map(k=>[k,false])));
export const targetCoverage = Object.freeze(Object.fromEntries(known.map(k=>[k,true])));
const failure = (status, message) => Object.assign(Error(message),{status});
const matches = (object, expected) => Object.keys(object).every(k=>expected.includes(k));
const list = value => {
  if(!Array.isArray(value)) throw failure(502,'Invalid Social response');
  return value;
};
const profile = value => {
  if(value===null) return null;
  if(Array.isArray(value)){
    if(value.length>1) throw failure(502,'Unexpected multi-profile response');
    if(!value.length) return null;
    value=value[0];
  }
  if(!value || typeof value!=='object' || Array.isArray(value)) throw failure(502,'Invalid profile response');
  return value;
};
const noExtra=()=>{ throw failure(501,'This Social action is not available in this private build'); };
function urlFor(path) {
  if(typeof path!=='string' || !(path===oldPath||path.startsWith(oldPath+'?'))) throw failure(404,'Unknown Social endpoint');
  const parsed=new URL(path,origin);
  if(parsed.origin!==origin||parsed.pathname!==oldPath||parsed.hash) throw failure(400,'Unexpected Social request');
  if(new Set(parsed.searchParams.keys()).size!==[...parsed.searchParams].length) throw failure(400,'Duplicate Social parameter');
  return Object.fromEntries(parsed.searchParams);
}
export function installedSocialTransport({client,coverage=existingCoverage}){
  if(typeof client?.action!=='function'||typeof client?.login!=='function') throw TypeError('A scoped Social client is required');
  const available=Object.freeze(Object.fromEntries(known.map(k=>[k,coverage[k]===true])));
  const login=view=>{
    if(!stages.has(view)) throw failure(400,'Unknown Social screen');
    return client.login(view);
  };
  const call=async(action,params,signal,extension=false)=>{
    signal?.throwIfAborted();
    if(!extension&&!parseSocialAction({action,...params})) throw failure(400,'Invalid Social action');
    const value=await client.action(action,params,{signal});
    signal?.throwIfAborted();
    return value;
  };
  const logout=()=>{ if(typeof client.logout!=='function') throw failure(503,'Social sign-out is unavailable'); return client.logout(); };
  async function api(path,data,signal){
    signal?.throwIfAborted();
    const q=urlFor(path);
    if(data!=null){
      if(!data||typeof data!=='object'||Array.isArray(data)) throw failure(400,'Invalid Social request');
      const {operation,...params}=data;
      if(q.view==='thread'&&matches(q,['view'])){
        if(operation==='send'&&matches(params,['peer','id','body'])){
          const id=await call('messages.send',params,signal);
          if(typeof id!=='string'||!peerId.test(id))throw failure(502,'Unrecognized message confirmation');
          return {data:id};
        }
        else if(operation==='read'&&matches(params,['peer','ids'])){
          const ids=params.ids;
          if(!Array.isArray(ids)||!ids.every(v=>peerId.test(v)))throw failure(400,'Invalid message IDs');
          for(let i=0;i<ids.length;i+=40) await call('messages.read',{peer:params.peer,ids:ids.slice(i,i+40)},signal);
        }else throw failure(400,'Unknown Social write');
        return {};
      }
      if(Object.keys(q).length) throw failure(400,'Unexpected Social write destination');
      if(operation==='profile'&&matches(params,['name','handle','bio','theme','discoverable','requests'])){
        await call('profile.update',params,signal);
      }else if(operation==='friend'&&matches(params,['action','peer','code'])){
        const {action:verb,peer,code}=params;
        await call('friends.change',verb==='send'&&code?{verb,code}:{verb,peer},signal);
      }else if(operation==='read-inbox'&&matches(params,['kind','subject'])){
        await call('inbox.mark',params,signal);
      }else if(operation==='block'&&matches(params,['peer','blocked'])){
        if(!available.blockPrivacy) return noExtra();
        await call('friends.block',params,signal);
      }else throw failure(400,'Unknown Social write');
      return {};
    }
    if(q.view==='profile'&&matches(q,['view','peer'])){
      if(q.peer===undefined) return {data:profile(await call('profile.read',{},signal))};
      if(!peerId.test(q.peer)) throw failure(400,'Invalid Social profile');
      if(!available.peerProfile) return noExtra();
      return {data:profile(await call('profile.read',{peer:q.peer},signal,true))};
    }
    if(q.view==='friends'&&matches(q,['view'])) return {data:list(await call('friends.read',{},signal))};
    if(q.view==='own-code'&&matches(q,['view'])){
      if(!available.friendCode) return noExtra();
      const code=await call('friends.ownCode',{},signal,true);
      if(typeof code!=='string'||!/^[A-F0-9 -]{12,26}$/i.test(code)) throw failure(502,'Invalid friend code response');
      return {data:code};
    }
    if(q.view==='find'&&matches(q,['view','q'])){
      if(!available.friendLookup) return noExtra();
      const term=q.q?.trim()||'';
      if(!/^[A-F0-9 -]{12,26}$/i.test(term)&&!/^@?[A-Za-z0-9_]{3,24}$/.test(term)) throw failure(400,'Invalid friend lookup');
      return {data:profile(await call('friends.find',{q:term},signal,true))};
    }
    if(q.view==='blocks'&&matches(q,['view'])){
      if(!available.blockPrivacy) return noExtra();
      return {data:list(await call('friends.blocks',{},signal))};
    }
    if(q.view==='messages'&&matches(q,['view'])) return {data:list(await call('messages.list',{},signal))};
    if(q.view==='thread'&&matches(q,['view','peer','before','id'])){
      if(!peerId.test(q.peer||'')||(q.before===undefined)!==(q.id===undefined)) throw failure(400,'Invalid conversation cursor');
      const params={peer:q.peer};
      if(q.before!==undefined){
        if(!available.threadCursor) return noExtra();
        if(!/^\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:?\d{2})$/.test(q.before)||!Number.isFinite(Date.parse(q.before))||!peerId.test(q.id)) throw failure(400,'Invalid conversation cursor');
        Object.assign(params,{before:q.before,id:q.id});
      }
      // The RPC returns newest first; the modal expects chronological, bounded results.
      const rows=list(await call('messages.thread',params,signal,q.before!==undefined));
      return {items:rows.slice(0,40).reverse(),more:available.threadCursor&&rows.length>40};
    }
    if(q.view==='inbox'&&matches(q,['view','offset'])){
      const offs=q.offset??'0';
      if(!/^\d{1,4}$/.test(offs)||Number(offs)>3000) throw failure(400,'Invalid inbox offset');
      if(Number(offs)&&!available.inboxOffset) return noExtra();
      const rows=list(await call('inbox.read',available.inboxOffset?{offset:Number(offs)}:{},signal,available.inboxOffset));
      return {data:available.inboxOffset?rows:rows.slice(0,30)};
    }
    throw failure(400,'Unknown Social request');
  }
  return {api,login,logout,coverage:available};
}
