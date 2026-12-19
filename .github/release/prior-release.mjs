// One production revision at a time. No live mutations in this module.
const SHA=/^[a-f0-9]{40}$/;
const productionContext='evercraft/production-verify';
export const releaseEnabled=value=>value==='true';

export function verifiedReceipt(sha,combined){
  if(!SHA.test(sha)||combined?.sha!==sha||!Array.isArray(combined?.statuses))return false;
  const status=combined.statuses.find(s=>s.context===productionContext);
  // This is an exact, dual-origin receipt from the protected workflow, not an
  // old single-origin PASS, a detached run, a pending check or another author.
  const receipt=(status?.description||'').match(new RegExp('^live build serves '+sha.slice(0,12)+' \\(([1-9][0-9]*) origin/file checks verified\\)$'));
  const count=Number(receipt?.[1]);
  return status?.state==='success'&&status.creator?.login==='github-actions[bot]'&&Number.isSafeInteger(count)&&count>=16&&count%2===0;
}

export async function priorRelease({api,repo,main,head,rollback=false}){
  if(!SHA.test(main)||!SHA.test(head))throw Error('invalid pinned release coordinates');
  const combined=sha=>api('repos/'+repo+'/commits/'+sha+'/status');
  if(!rollback){
    if(verifiedReceipt(main,await combined(main)))return {ok:true,kind:'verified'};
    return {ok:false,reason:'awaiting production verification of '+main.slice(0,12)};
  }
  // An unverified current revision may only be rolled back to the exact tree
  // of its previously verified single parent. A rollback-looking branch is
  // not sufficient evidence, and all other checks still apply.
  const gitCommit=sha=>api('repos/'+repo+'/git/commits/'+sha);
  const current=await gitCommit(main), candidate=await gitCommit(head);
  if(current?.sha!==main||candidate?.sha!==head||current.parents?.length!==1||
     candidate.parents?.length!==1||candidate.parents[0]?.sha!==main)
    return {ok:false,reason:'rollback requires the exact current revision and its verified parent'};
  const parent=current.parents[0].sha;
  if(!SHA.test(parent))return {ok:false,reason:'rollback parent is not pinned'};
  const prior=await gitCommit(parent);
  if(prior?.sha!==parent||!SHA.test(prior.tree?.sha)||candidate.tree?.sha!==prior.tree.sha||
     !verifiedReceipt(parent,await combined(parent)))
    return {ok:false,reason:'rollback candidate is not the previously verified artifact'};
  return {ok:true,kind:'exact rollback'};
}
