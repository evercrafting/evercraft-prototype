// Account recommendation defaults only. Device preferences, guest profile,
// notification and Social privacy data use their established paths.
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const rev=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
export function validPreferences(p){
  return exact(p,['target','noInfinite','budget'])&&Number.isInteger(p.target)&&p.target>=1&&p.target<=5&&typeof p.noInfinite==='boolean'&&[null,5,20,50].includes(p.budget);
}
export function validPreferenceRead(data){
  return exact(data,['revision','preferences'])&&(data.revision===null||rev(data.revision))&&validPreferences(data.preferences)&&
    (data.revision!==null||data.preferences.target===4&&data.preferences.noInfinite===true&&data.preferences.budget===null);
}
export function validPreferenceReceipt(r,subject,mutation){
  return exact(r,['subject','mutationId','status','revision'])&&r.subject===subject&&r.mutationId===mutation.id&&
    (r.status==='applied'?rev(r.revision)&&r.revision!==mutation.baseRevision:
      r.status==='conflict'&&(r.revision===null||rev(r.revision))&&r.revision!==mutation.baseRevision);
}
