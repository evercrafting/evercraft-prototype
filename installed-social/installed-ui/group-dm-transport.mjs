import {verifiedGroupMediaMetadata} from './group-media-transport.mjs';
// Candidate only. Mount after the installed Worker exposes and verifies this
// exact private capability with current account and membership checks.
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const bad=(status,message)=>Object.assign(new Error(message),{status});
const responseError=()=>bad(502,'EverCraft returned an invalid group chat response.');
const id=(v,out=false)=>{
  if(typeof v!=='string'||!UUID.test(v))throw out?responseError():bad(400,'Choose a valid group or player.');
  return v;
};
const text=(v,max,out=false)=>{
  if(typeof v!=='string'||!v.trim()||v.length>max)throw out?responseError():bad(400,'Enter a valid title or message.');
  return out?v:v.trim();
};
const seq=(v,out=false)=>{
  if(typeof v==='string'&&/^[1-9][0-9]{0,15}$/.test(v))v=Number(v);
  if(!Number.isSafeInteger(v)||v<1)throw out?responseError():bad(400,'Invalid message position.');
  return v;
};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT/.test(v)||!Number.isFinite(Date.parse(v)))throw responseError();return v};
const rows=(v,max,parse)=>{
  if(!Array.isArray(v)||v.length>max)throw responseError();
  return v.map(row=>{if(!row||Array.isArray(row)||typeof row!=='object')throw responseError();return parse(row);});
};

function groupMedia(row,group){
  try{const m=verifiedGroupMediaMetadata(group,row.media);return m.seq===seq(row.seq,true)?m:null;}
  catch{return null;}
}
export function groupDmTransport({enabled=false,enableMedia=false,action}={}){
  if(enabled!==true)return null;
  if(typeof action!=='function')throw TypeError('A verified group chat client is required.');
  const get=async(name,params,signal)=>{
    signal?.throwIfAborted();
    const result=await action('group.'+name,params,{signal});
    signal?.throwIfAborted();
    return result;
  };
  return Object.freeze({
    list:async({signal}={})=>rows(await get('list',{},signal),100,r=>({
      id:id(r.group_id,true),title:text(r.title,80,true),owner:id(r.owner_id,true),...(r.unread!==undefined&&{unread:r.unread===0||r.unread==="0"?0:seq(r.unread,true)}),
      ...(r.first_unread!==undefined&&{firstUnread:r.first_unread===null?null:seq(r.first_unread,true)})
    })),
    create:async(title,{signal,peers=[]}={})=>{
      if(!Array.isArray(peers)||peers.length>15||new Set(peers).size!==peers.length)
        throw bad(400,'Choose up to 15 different friends.');
      const invites=peers.map(peer=>id(peer));
      return id(await get('create',{title:text(title,80),...(invites.length&&{peers:invites})},signal),true);
    },
    members:async(group,{signal}={})=>rows(await get('members',{group_id:id(group)},signal),16,r=>({
      id:id(r.user_id,true),name:text(r.display_name,80,true)
    })),
    pending:async({signal}={})=>rows(await get('pending',{},signal),100,r=>({
      id:id(r.invite_id,true),group:id(r.group_id,true),inviter:id(r.inviter,true),expires:date(r.expires_at),
      title:r.title===undefined?null:text(r.title,80,true),inviterName:r.inviter_display_name===undefined?null:text(r.inviter_display_name,80,true)
    })),
    invite:async(group,peer,{signal}={})=>id(await get('invite',{group_id:id(group),peer:id(peer)},signal),true),
    accept:async(invite,{signal}={})=>id(await get('accept',{invite_id:id(invite)},signal),true),
    read:async(group,{before,from,signal}={})=>{
      const params={group_id:id(group),...(before===undefined?{}:{before:seq(before)}),...(from===undefined?{}:{from:seq(from)})};
      const messages=rows(await get('read',params,signal),41,r=>({
        seq:seq(r.seq,true),author:r.author===null?null:id(r.author,true),body:text(r.body,2000,true),sentAt:date(r.sent_at),
        ...(enableMedia===true&&r.media!==undefined&&{media:groupMedia(r,group)})
      }));
      let prior=before===undefined?Infinity:seq(before);
      for(const row of messages){if(row.seq>=prior)throw responseError();prior=row.seq;}
      return {messages:from===undefined?messages.slice(0,40).reverse():messages.reverse().slice(0,40),more:messages.length===41};
    },
    send:async(group,clientId,body,{signal}={})=>seq(await get('send',{
      group_id:id(group),client_id:id(clientId),body:text(body,2000)
    },signal),true),
    transfer:async(group,successor,{signal}={})=>{await get('transfer',{group_id:id(group),successor:id(successor)},signal);},
    mark:async(group,position,{signal}={})=>{await get('mark',{group_id:id(group),seq:seq(position)},signal);},
    block:async(group,peer,{signal}={})=>{await get('block',{group_id:id(group),peer:id(peer)},signal);},
    report:async(group,position,reason,{signal}={})=>{
      if(!['harassment','spam','other'].includes(reason))throw bad(400,'Choose a report reason.');
      return id(await get('report',{group_id:id(group),seq:seq(position),reason},signal),true);
    },
    leave:async(group,{signal}={})=>{await get('leave',{group_id:id(group)},signal);},
  });
}
