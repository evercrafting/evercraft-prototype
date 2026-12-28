const validId=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const id=value=>typeof value==='string'&&validId.test(value);
const sameKeys=(value,allowed)=>Object.keys(value).every(key=>allowed.includes(key));
const verbs=new Set(['send','accept','decline','cancel','remove']);
const notice=new Set(['friend_request','friend_accepted','message','release']);
const accents=new Set(['violet','ember','teal']);
const readOnly=['friends.read','friends.ownCode','friends.blocks','messages.list'];
export const socialActions=new Set([...readOnly,'profile.read','friends.find','messages.thread','inbox.read','profile.update','friends.change','friends.block','messages.send','messages.read','inbox.mark']);
export function parseSocialAction(body){
  const {action}=body;
  if(!socialActions.has(action))return null;
  if(action==='profile.read'){
    if(!sameKeys(body,['action','peer'])||(body.peer!==undefined&&!id(body.peer)))return null;
    return body.peer===undefined?{}:{peer:body.peer};
  }
  if(action==='friends.find'){
    if(!sameKeys(body,['action','q'])||typeof body.q!=='string'||body.q.length>40)return null;
    const value=body.q.trim(), code=value.replace(/[ -]/g,'').toUpperCase();
    if(/^[0-9A-F]{12}$/.test(code))return {code};
    const handle=value.replace(/^@/,'').toLowerCase();
    return /^[a-z0-9_]{3,24}$/.test(handle)?{handle}:null;
  }
  if(action==='messages.thread'){
    if(!id(body.peer)||!sameKeys(body,['action','peer','before','id']))return null;
    if(body.before===undefined&&body.id===undefined)return {peer:body.peer};
    if(typeof body.before!=='string'||body.before.length>40||!Number.isFinite(Date.parse(body.before))||!id(body.id))return null;
    return {peer:body.peer,before:body.before,id:body.id};
  }
  if(action==='inbox.read'){
    if(!sameKeys(body,['action','offset']))return null;
    if(body.offset===undefined)return {};
    return Number.isSafeInteger(body.offset)&&body.offset>=0&&body.offset<=3000?{offset:body.offset}:null;
  }
  if(readOnly.includes(action))return sameKeys(body,['action'])?{}:null;
  if(action==='profile.update'){
    if(!sameKeys(body,['action','name','handle','bio','theme','discoverable','requests'])||typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>80||body.name.includes('@')||
    typeof body.handle!=='string'||(body.handle.trim()&&!/^[a-z0-9_]{3,24}$/.test(body.handle.trim().toLowerCase()))||typeof body.bio!=='string'||body.bio.trim().length>280||
    !accents.has(body.theme)||typeof body.discoverable!=='boolean'||typeof body.requests!=='boolean')return null;
    return {display_name:body.name.trim(),social_handle:body.handle.trim().toLowerCase()||null,social_bio:body.bio.trim(),social_theme:body.theme,social_public:body.discoverable,social_requests:body.requests};
  }
  if(action==='friends.change'){
    if(!sameKeys(body,['action','verb','peer','code'])||!verbs.has(body.verb))return null;
    if(body.verb==='send'&&typeof body.code==='string'&&body.peer===undefined){
      const code=body.code.trim().replace(/[ -]/g,'').toUpperCase();
      return /^[0-9A-F]{12}$/.test(code)?{verb:body.verb,code}:null;
    }
    return id(body.peer)&&body.code===undefined?{verb:body.verb,peer:body.peer}:null;
  }
  if(action==='friends.block'){
    if(!sameKeys(body,['action','peer','blocked'])||!id(body.peer)||typeof body.blocked!=='boolean')return null;
    return {peer:body.peer,blocked:body.blocked};
  }
  if(action==='messages.send'){
    if(!sameKeys(body,['action','peer','id','body'])||!id(body.peer)||!id(body.id)||typeof body.body!=='string'||!body.body.trim()||body.body.length>2000)return null;
    return {p_peer:body.peer,p_client:body.id,p_body:body.body.trim()};
  }
  if(action==='messages.read'){
    if(!sameKeys(body,['action','peer','ids'])||!id(body.peer)||!Array.isArray(body.ids)||!body.ids.length||body.ids.length>40||!body.ids.every(id))return null;
    return {p_peer:body.peer,p_ids:[...new Set(body.ids)]};
  }
  if(action==='inbox.mark'){
    if(!sameKeys(body,['action','kind','subject']))return null;
    if(body.kind===undefined&&body.subject===undefined)return {};
    return notice.has(body.kind)&&id(body.subject)?{p_kind:body.kind,p_subject:body.subject}:null;
  }
  return null;
}
