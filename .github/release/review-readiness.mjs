// Do not open the existing native owner prompt until the checks it depends on
// are actually ready. No write permissions, candidate checkout, or approval.
import {pathToFileURL} from 'node:url';
import {waitForOtherHeadChecks} from './head-checks.mjs';
import {verifiedLiveBaseline} from './live-baseline.mjs';
const REPO='evercrafting/evercraft-prototype';
const SHA=/^[a-f0-9]{40}$/;
export async function reviewReadiness({api,repo,pr,head,base,runId,wait=waitForOtherHeadChecks,verify=verifiedLiveBaseline}){
  if(repo!==REPO||!Number.isSafeInteger(pr)||pr<=0||!SHA.test(head||'')||!SHA.test(base||'')||
     !/^\d+$/.test(String(runId||'')))throw Error('Invalid native review scope');
  const matches=async()=>{
    const [p,ref]=await Promise.all([api('repos/'+repo+'/pulls/'+pr),api('repos/'+repo+'/git/ref/heads/main')]);
    return p?.state==='open'&&(p.draft!==true||p.user?.id===368116457&&p.user?.type==='Bot')&&p.base?.ref==='main'&&p.head?.repo?.full_name===repo&&p.head?.sha===head&&ref?.object?.sha===base;
  };
  if(!await matches())return {ok:false,reason:'head, base or release readiness changed before review'};
  const checks=await wait({api,repo,head,runId,isCurrent:matches});
  if(!checks.ok)return checks;
  if(!await verify({api,repo,main:base}))return {ok:false,reason:'previous live revision not yet verified'};
  if(!await matches())return {ok:false,reason:'head, base or release readiness changed before review'};
  return {ok:true};
}
async function main(){
  const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN;
  if(process.env.GITHUB_REF!=='refs/heads/main'||!token)throw Error('Expected protected main read-only review');
  const api=async path=>{
    const r=await fetch('https://api.github.com/'+path,{redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-review-readiness'}});
    if(!r.ok)throw Error('Review readiness read failed: '+r.status);
    return r.json();
  };
  const outcome=await reviewReadiness({api,repo,pr:Number(process.env.PR),head:process.env.TESTED_HEAD,
    base:process.env.TESTED_MAIN,runId:process.env.RUN_ID});
  if(!outcome.ok){console.log('Not ready for owner review: '+outcome.reason);process.exitCode=1;return;}
  console.log('Exact head, standalone checks and prior production eligible for native review');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
