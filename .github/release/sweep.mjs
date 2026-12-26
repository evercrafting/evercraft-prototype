// Trusted code checked out from main. An advisory dispatcher, never a merge,
// review, status writer, deployment or permission-changing operation.
import {sweepAction,receiptBase,stalePendingProgress} from './gate-receipt.mjs';
import {verifiedLiveBaseline,WAIT_LIVE} from './live-baseline.mjs';
import {pathToFileURL} from 'node:url';
const SHA=/^[0-9a-f]{40}$/;
const WORKER=368116457;
const CONTEXT='evercraft/release-gate';
function inScope(p,repo){
  return Number.isSafeInteger(p?.number)&&p.number>0&&p.number!==504&&
    p.state==='open'&&p.base?.ref==='main'&&p.head?.repo?.full_name===repo&&
    typeof p.head?.ref==='string'&&!p.head.ref.startsWith('qa/')&&
    (!p.draft||p.user?.id===WORKER);
}
async function paged(api,path,field){
  const result=[];
  for(let page=1;page<=10;page++){
    const data=await api(path+(path.includes('?')?'&':'?')+'per_page=100&page='+page);
    const batch=field?data?.[field]:data;
    if(!Array.isArray(batch))throw Error('Invalid sweep list response');
    result.push(...batch);
    if(batch.length<100)return result;
  }
  throw Error('Sweep list exceeds verification bound');
}
export async function sweep({api,repo,log=console.log}){
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||''))throw Error('Invalid repository');
  const ref=await api('repos/'+repo+'/git/ref/heads/main');
  const main=ref?.object?.sha;
  if(!SHA.test(main||''))throw Error('Invalid main revision');
  // Query only nonterminal status classes: historic completed runs must not
  // exhaust the bounded pagination and strand unrelated releases.
  const [activeLists,prs]=await Promise.all([
    Promise.all(['queued','in_progress','waiting','requested','pending'].map(status=>
      paged(api,'repos/'+repo+'/actions/workflows/release-gate.yml/runs?status='+status,'workflow_runs'))),
    paged(api,'repos/'+repo+'/pulls?state=open&base=main')
  ]);
  const active=new Set(activeLists.flat().filter(r=>r.status!=='completed').map(r=>r.display_title));
  const dispatched=new Set();
  let baselineReady;
  for(const p of prs){
    if(!inScope(p,repo))continue;
    const n=p.number,sha=p.head.sha;
    if(!SHA.test(sha||''))throw Error('Invalid PR head revision');
    if(dispatched.has(n)||active.has('Gate PR '+n)||active.has('Gate PR '+sha)){
      log('#'+n+' already has an active gate; leaving its checks intact');continue;
    }
    const statuses=(await api('repos/'+repo+'/commits/'+sha+'/status'))?.statuses;
    if(!Array.isArray(statuses))throw Error('Invalid gate status response');
    const status=statuses.find(s=>s.context===CONTEXT)||null;
    const opted=!!p.auto_merge||p.user?.id===WORKER||p.head.ref.startsWith('release/rollback-');
    // Avoid even a compare API request for a known current-base decision.
    let behind=false;
    const orphanedProgress=opted&&stalePendingProgress({status,repo,main});
    if(status&&opted&&(status.state!=='pending'||orphanedProgress)&&receiptBase(status.description)!==main){
      const cmp=await api('repos/'+repo+'/compare/'+main+'...'+sha);
      if(!Number.isSafeInteger(cmp?.behind_by)||cmp.behind_by<0)throw Error('Invalid comparison result');
      behind=cmp.behind_by>0;
    }
    let reason=orphanedProgress&&behind?'orphaned-progress-changed-base':sweepAction({status,opted,behind,main});
    if(!reason&&opted&&status?.state==='pending'&&status.description?.startsWith(WAIT_LIVE)){
      baselineReady??=await verifiedLiveBaseline({api,repo,main});
      if(baselineReady)reason='previous-live-verified';
    }
    if(!reason){log('#'+n+' at '+sha+' gate state '+(status?.state||'none')+'; no new eligible evidence');continue;}
    // No secrets, untrusted PR code, or dynamic commands; candidate
    // eligibility is checked again by the actual protected gate.
    await api('repos/'+repo+'/actions/workflows/release-gate.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{pr:String(n)}})
    });
    dispatched.add(n);
    log('Dispatched gate for #'+n+' at '+sha+' ('+reason+')');
  }
}
async function main(){
  const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN;
  if(!token)throw Error('Missing sweep credential');
  const api=async(path,opt={})=>{
    const r=await fetch('https://api.github.com/'+path,{...opt,headers:{
      Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
      'X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-release-sweep',
      'Content-Type':'application/json'
    }});
    if(!r.ok)throw Error('GitHub sweep request failed: '+r.status+' '+path);
    return r.status===204?null:r.json();
  };
  await sweep({api,repo});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
