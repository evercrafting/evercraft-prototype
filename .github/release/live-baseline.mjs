// Protect ordinary release promotion from an unverified preceding deployment.
// A worker-authored status or old successful build cannot admit a new one.
const REPO='evercrafting/evercraft-prototype',VERIFY_WORKFLOW=454769455;
const SHA=/^[a-f0-9]{40}$/;
export const WAIT_LIVE='WAIT_LIVE: ';
export async function verifiedHistoricalRelease({api,repo,main}){
 if(repo!==REPO||!SHA.test(main||''))return false;
 try{
  const statuses=await api('repos/'+repo+'/commits/'+main+'/status');
  const status=statuses?.statuses?.find(x=>x.context==='evercraft/production-verify');
  const runId=/^https:\/\/github\.com\/evercrafting\/evercraft-prototype\/actions\/runs\/([1-9][0-9]*)$/.exec(status?.target_url||'')?.[1];
  if(status?.state!=='success'||(status.creator!=null&&status.creator.login!=='github-actions[bot]')||!runId)return false;
  const run=await api('repos/'+repo+'/actions/runs/'+runId);
  if(String(run?.id)!==runId||run.workflow_id!==VERIFY_WORKFLOW||run.path!=='.github/workflows/release-verify.yml'||run.status!=='completed'||run.conclusion!=='success'||run.head_sha!==main||run.head_branch!=='main'||!['push','workflow_dispatch'].includes(run.event)||run.repository?.full_name!==repo||run.head_repository?.full_name!==repo)return false;
  return true;
 }catch{return false;}
}
export async function verifiedLiveBaseline({api,repo,main}){
 if(!await verifiedHistoricalRelease({api,repo,main}))return false;
 try{
  const builds=await api('repos/'+repo+'/pages/builds?per_page=10');
  if(!Array.isArray(builds)||builds.find(x=>x.status==='built')?.commit!==main)return false;
  const ref=await api('repos/'+repo+'/git/ref/heads/main');
  return ref?.object?.sha===main;
 }catch{return false;}
}
