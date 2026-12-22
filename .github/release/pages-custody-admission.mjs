// Independent, read-only admission of exact production archive custody.
// A historical verified release may be retained after main/source advances.
// No provider or stable-pointer writes; archive bytes still checked separately.
import {pathToFileURL} from 'node:url';
import {readVerifiedPublication} from './pages-live-baseline.mjs';
const REPO='evercrafting/evercraft-prototype';
const SHA=/^[a-f0-9]{40}$/,ID=/^[1-9][0-9]*$/;
const need=(x,m)=>{if(!x)throw Error(m)};
export async function admitPagesCustody({api,repo,sha,runId}){
 need(repo===REPO&&SHA.test(sha||'')&&ID.test(runId||''),'invalid custody coordinates');
 const run=await api('repos/'+repo+'/actions/runs/'+runId);
 need(String(run?.id)===runId&&run.head_sha===sha&&run.head_branch==='main'&&run.repository?.full_name===repo&&run.head_repository?.full_name===repo&&run.run_attempt===1&&run.status==='completed'&&run.conclusion==='success','not exact successful protected publication run');
 const mode=run.path==='dynamic/pages/pages-build-deployment'?'legacy':run.path==='.github/workflows/pages-coordinated-publish.yml'?'workflow':null;
 need(mode,'unrecognized publication workflow');
 const verify=await readVerifiedPublication({api,repo,main:sha,mode});
 need(verify,'missing independent exact successful verification');
 const response=await api('repos/'+repo+'/actions/runs/'+runId+'/jobs?filter=latest&per_page=100');
 const jobs=response?.jobs;
 need(Array.isArray(jobs)&&response.total_count===jobs.length,'truncated publication jobs');
 const passed=name=>jobs.filter(j=>j.name===name&&j.run_id===run.id&&j.run_attempt===1&&j.status==='completed'&&j.conclusion==='success').length===1&&jobs.filter(j=>j.name===name).length===1;
 if(mode==='legacy'){
  need(run.workflow_id===436475175&&run.event==='dynamic'&&passed('build')&&passed('deploy'),'not verified built-in Pages publication');
 }else{
  need(verify.runId===runId&&verify.run.run_attempt===1&&verify.run.workflow_id===run.workflow_id&&passed('build')&&passed('publish'),'not exact coordinated Pages publication');
 }
 return Object.freeze({mode,verify_run:verify.runId});
}
async function main(){
 const {GH_TOKEN,GITHUB_REPOSITORY,SHA,RUN}=process.env;
 need(GH_TOKEN,'read credential absent');
 const api=async path=>{
  const r=await fetch('https://api.github.com/'+path,{headers:{Authorization:'Bearer '+GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
  need(r.ok,'GitHub custody metadata unavailable');return r.json();
 };
 const result=await admitPagesCustody({api,repo:GITHUB_REPOSITORY,sha:SHA,runId:RUN});
 console.log(JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
