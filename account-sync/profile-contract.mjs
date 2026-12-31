// Same strict canonical self-profile shape as the account-sync broker.
// Deliberately no provider identity, avatar, notifications or guest data.
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export const profileRevision=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const text=(x,max)=>typeof x==='string'&&[...x].length<=max&&!/[\u0000\uD800-\uDFFF]/u.test(x);
export function validProfile(x,write=false){
  return exact(x,['name','handle','bio','theme','discoverable','acceptsRequests'])&&
    text(x.name,80)&&!!x.name.trim()&&!x.name.includes('@')&&
    (x.handle===null||typeof x.handle==='string'&&/^[a-z0-9_]{3,24}$/.test(x.handle))&&
    text(x.bio,280)&&['violet','ember','teal'].includes(x.theme)&&
    typeof x.discoverable==='boolean'&&typeof x.acceptsRequests==='boolean'&&
    (!write||x.name.trim()===x.name&&x.bio.trim()===x.bio);
}
export function validProfileRead(data,subject){
  return exact(data,['subject','data'])&&data.subject===subject&&exact(data.data,['revision','profile'])&&
    profileRevision(data.data.revision)&&validProfile(data.data.profile);
}
export function validProfileReceipt(answer,subject,mutation){
  return exact(answer,['subject','mutationId','status','revision'])&&answer.subject===subject&&
    answer.mutationId===mutation.id&&profileRevision(answer.revision)&&
    (answer.status==='username_taken'?typeof mutation.profile?.handle==='string'&&answer.revision===mutation.baseRevision:
      ['applied','conflict'].includes(answer.status)&&answer.revision!==mutation.baseRevision);
}
