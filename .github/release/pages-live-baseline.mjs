// #235: Source-aware predecessor receipt. Legacy and Actions Pages can never
// certify one another. Integrate into protected release gate before source cutover.
import {pagesSource,readProviderAcceptance} from './pages-source-admission.mjs';
const REPO='evercrafting/evercraft-prototype',LEGACY_ID=454769455;
const LEGACY_PATH='.github/workflows/release-verify.yml';
const ACTIONS_PATH='.github/workflows/pages-coordinated-publish.yml';
const SHA=/^[a-f0-9]{40}$/;
const steps=['Acquire the durable cross-repository normal-promotion lease','Revalidate lease, current revision and source immediately before provider mutation','Publish the exact approved build artifact','Verify provider acceptance and both live origins including ordinary cache keys while fenced','Release only after complete successful provider and ordinary byte verification'];
export async function verifiedPagesBaseline({api,repo,main}){
 if(repo!==REPO||!SHA.test(main||''))return false;
 try{
  const mode=await pagesSource({api,repo});
  const statuses=await api('repos/'+repo+'/commits/'+main+'/status');
  const status=statuses?.statuses?.find(x=>x.context==='evercraft/production-verify');
  const runId=/^https:\/\/github\.com\/evercrafting\/evercraft-prototype\/actions\/runs\/([1-9][0-9]*)$/.exec(status?.target_url||'')?.[1];
  if(status?.state!=='success'||(status.creator!=null&&status.creator.login!=='github-actions[bot]')||!runId)return false;
  const path=mode==='legacy'?LEGACY_PATH:ACTIONS_PATH;
  let workflowId=LEGACY_ID;
  if(mode==='workflow'){
   const workflow=await api('repos/'+repo+'/actions/workflows/pages-coordinated-publish.yml');
   if(!Number.isSafeInteger(workflow?.id)||workflow.id<1||workflow.path!==path||workflow.state!=='active')return false;
   workflowId=workflow.id;
  }
  const run=await api('repos/'+repo+'/actions/runs/'+runId);
  if(String(run?.id)!==runId||run.workflow_id!==workflowId||run.path!==path||run.status!=='completed'||run.conclusion!=='success'||run.head_sha!==main||run.head_branch!=='main'||!['push','workflow_dispatch'].includes(run.event)||run.repository?.full_name!==repo||run.head_repository?.full_name!==repo)return false;
  if(mode==='workflow'){
   const result=await api('repos/'+repo+'/actions/runs/'+runId+'/jobs?filter=latest&per_page=100');
   const jobs=result?.jobs;
   if(!Array.isArray(jobs)||result.total_count!==jobs.length)return false;
   const publish=jobs.filter(j=>j.name==='publish');
   if(publish.length!==1||publish[0].status!=='completed'||publish[0].conclusion!=='success'||!steps.every(name=>publish[0].steps?.filter(s=>s.name===name&&s.status==='completed'&&s.conclusion==='success').length===1))return false;
  }
  return await readProviderAcceptance({api,repo,sha:main,mode});
 }catch{return false;}
}
