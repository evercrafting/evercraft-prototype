// Trusted code checked out from main. An advisory dispatcher, never a merge,
// review, status writer, deployment or permission-changing operation.
import {sweepAction,receiptBase,stalePendingProgress} from './gate-receipt.mjs';
import {waitForGateCompletion} from './gate-handoff.mjs';
import {observedDispatch} from './gate-dispatch-visibility.mjs';
import {verifiedLiveBaseline,WAIT_LIVE} from './live-baseline.mjs';
import {ownerRevertIntent} from './owner-revert.mjs';
import {ownerReleaseIntent,ownerExplicitHold} from './release-intent.mjs';
import {pathToFileURL} from 'node:url';
const SHA=/^[0-9a-f]{40}$/;
const WORKER=368116457;
const CONTEXT='evercraft/release-gate';
function inScope(p,repo){
  return Number.isSafeInteger(p?.number)&&p.number>0&&p.number!==504&&
    p.state==='open'&&p.base?.ref==='main'&&p.head?.repo?.full_name===repo&&
    typeof p.head?.ref==='string'&&!p.head.ref.startsWith('qa/')&&
    (!p.draft||p.user?.id===WORKER)&&!ownerExplicitHold(p,repo);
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
// A current native review gets a bounded promotion window. After it, another
// candidate can make progress; stale waiting reviews are cancelled only when
// exact scope and the absence of running jobs are independently proven.
const REVIEW_WINDOW_MS=15*60*1000;
export async function sweep({api,repo,log=console.log,now=Date.now,verify=verifiedLiveBaseline,afterRun='',wait=waitForGateCompletion,dispatchGate=async({api,repo,pr})=>{
  await api('repos/'+repo+'/actions/workflows/release-gate.yml/dispatches',{method:'POST',body:JSON.stringify({ref:'main',inputs:{pr:String(pr)}})});
  return true;
}}){

  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||''))throw Error('Invalid repository');
  if(afterRun&&!await wait({api,repo,runId:afterRun,log}))return;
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
  const runs=activeLists.flat().filter(r=>r.status!=='completed');
  const active=new Set(runs.map(r=>r.display_title));
  // Do not start several expensive exact-base runs that can invalidate each
  // other. A completed gate wakes this dispatcher immediately; the scheduled
  // backstop is only recovery. Never interrupt running or queued checks.
  const byId=new Map(runs.map(r=>[r.id??r.display_title,r]));
  const agedWaitingRuns=[];
  for(const run of byId.values()){
    if(run.status!=='waiting'){
      log('Release lane occupied by '+run.display_title+'; no new candidate admitted');
      return;
    }
    if(!Number.isSafeInteger(run.id)||run.id<=0){log('Waiting gate identity unclear; leave it intact');return;}
    const jobs=await paged(api,'repos/'+repo+'/actions/runs/'+run.id+'/jobs','jobs');
    const waiting=jobs.filter(j=>j.status==='waiting');
    const scope=waiting.length===1&&/^Owner review PR ([1-9][0-9]*) head ([a-f0-9]{40}) base ([a-f0-9]{40})$/.exec(waiting[0].name||'');
    if(!scope||jobs.some(j=>j!==waiting[0]&&j.status!=='completed')){
      log('Waiting gate has nonterminal or unverified jobs; leave it intact');return;
    }
    const p=prs.find(p=>p.number===Number(scope[1]));
    if(!p||!inScope(p,repo)||p.head?.sha!==scope[2]||scope[3]!==main){
      // No valid review, running test, or writer is being cancelled.
      const latest=await api('repos/'+repo+'/actions/runs/'+run.id);
      if(latest?.status!=='waiting'){log('Review is no longer waiting; leave it intact');return;}
      await api('repos/'+repo+'/actions/runs/'+run.id+'/cancel',{method:'POST'});
      log('Cancelled superseded native review '+run.id+'; next sweep will admit the current candidate');
      return;
    }
    const since=Date.parse(waiting[0].started_at||run.updated_at||run.created_at||'');
    if(!Number.isFinite(since)||now()-since<REVIEW_WINDOW_MS){
      log('Native review #'+p.number+' has its bounded current-base promotion window');return;
    }
    log('Native review #'+p.number+' awaits owner beyond its promotion window; unrelated eligible work may continue');
    agedWaitingRuns.push(run.id);
  }
  const dispatched=new Set();
  let baselineReady, deferredRetry;
  for(const p of [...prs].sort((a,b)=>a.number-b.number)){
    if(!inScope(p,repo))continue;
    const n=p.number,sha=p.head.sha;
    if(!SHA.test(sha||''))throw Error('Invalid PR head revision');
    if(dispatched.has(n)||active.has('Gate PR '+n)||active.has('Gate PR '+sha)){
      log('#'+n+' already has an active gate; leaving its checks intact');continue;
    }
    const statuses=(await api('repos/'+repo+'/commits/'+sha+'/status'))?.statuses;
    if(!Array.isArray(statuses))throw Error('Invalid gate status response');
    const status=statuses.find(s=>s.context===CONTEXT)||null;
    const opted=!!p.auto_merge||p.user?.id===WORKER||p.head.ref.startsWith('release/rollback-')||ownerRevertIntent(p,repo)||ownerReleaseIntent(p,repo);
    // Avoid even a compare API request for a known current-base decision.
    let behind=false;
    const orphanedProgress=opted&&stalePendingProgress({status,repo,main});
    if(status&&opted&&(status.state!=='pending'||orphanedProgress)&&receiptBase(status.description)!==main){
      const cmp=await api('repos/'+repo+'/compare/'+main+'...'+sha);
      if(!Number.isSafeInteger(cmp?.behind_by)||cmp.behind_by<0)throw Error('Invalid comparison result');
      behind=cmp.behind_by>0;
    }
    let reason=orphanedProgress&&behind?'orphaned-progress-changed-base':sweepAction({status,opted,behind,main});
    if(!reason&&opted&&status?.state==='pending'&&status.creator?.login==='github-actions[bot]'&&
       /^https:\/\/github\.com\//.test(status.target_url||'')&&status.target_url.startsWith('https://github.com/'+repo+'/actions/runs/')&&
       (/^tested OK merged with main, but the branch is [0-9]+ behind main: enable auto-merge/.test(status.description)||
        (!p.draft&&/^draft: mark ready for review to release/.test(status.description))||
        (ownerReleaseIntent(p,repo)&&/^explicit owner PR hold:/.test(status.description))))reason='explicit-opt-in-changed';
    if(!reason&&opted&&status?.state==='pending'&&status.description?.startsWith(WAIT_LIVE)){
      baselineReady??=await verify({api,repo,main});
      if(baselineReady)reason='previous-live-verified';
    }
    if(!reason){log('#'+n+' at '+sha+' gate state '+(status?.state||'none')+'; no new eligible evidence');continue;}
    if(!ownerRevertIntent(p,repo)){
      baselineReady??=await verify({api,repo,main});
      if(!baselineReady){log('Previous main '+main+' is not live-verified; no speculative checks started');continue;}
    }
    // An unchanged failed head may legitimately become eligible on a new
    // base, but must not jump ahead of independent work on every deployment.
    // Defer only these terminal retries; a new head, explicit hold resolution,
    // prior successful receipt and owner rollback retain ordinary ordering.
    if(reason==='changed-base'&&['failure','error'].includes(status?.state)&&!ownerRevertIntent(p,repo)){
      deferredRetry??={n,sha,reason};
      log('#'+n+' failed on a prior base; deferring retry until other eligible work is admitted');
      continue;
    }
    // No secrets, untrusted PR code, or dynamic commands; candidate
    // eligibility is checked again by the actual protected gate.
    if(!await dispatchGate({api,repo,pr:n,waiting:agedWaitingRuns,log}))return;
    dispatched.add(n);
    log('Dispatched gate for #'+n+' at '+sha+' ('+reason+')');
    return;
  }
  if(deferredRetry){
    const {n,sha,reason}=deferredRetry;
    if(await dispatchGate({api,repo,pr:n,waiting:agedWaitingRuns,log}))
      log('Dispatched gate for #'+n+' at '+sha+' ('+reason+'; no other eligible work)');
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
    const body=await r.text();return body?JSON.parse(body):null;
  };
  await sweep({api,repo,afterRun:process.env.AFTER_RUN||'',dispatchGate:observedDispatch});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
