// Resolves the PR (from a dispatch input or the trigger's head SHA), its head and current main.
// No PR code runs here. The tests job builds the merge with main itself.
import {appendFileSync} from 'node:fs';
import {changedPaths,sensitivePaths,requiresResponsiveLayout} from './sensitive-review.mjs';
import {unchangedAutomaticFailure,queuedBeforeFailure} from './gate-receipt.mjs';
import {redirectDirectRelease} from './direct-dispatch-admission.mjs';
const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN;
const api=async p=>{const r=await fetch('https://api.github.com/'+p,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'evercraft-release-gate'}});if(!r.ok)throw Error(p+' '+r.status);return r.json();};
const out=(k,v)=>appendFileSync(process.env.GITHUB_OUTPUT,k+'='+v+'\n');
let pr=Number(process.env.PR||0);
let automaticHead=null;
if(!pr){
  const sha=process.env.WR_SHA||'';
  if(!/^[0-9a-f]{40}$/.test(sha)||process.env.WR_REPO!==repo){console.log('trigger is not a same-repository PR head; nothing to do');out('pr','');process.exit(0);}
  const prs=(await api('repos/'+repo+'/commits/'+sha+'/pulls').catch(e=>{console.log('lookup: '+e.message);return [];})).filter(p=>p.state==='open'&&p.base.ref==='main'&&p.head.sha===sha&&p.head.repo?.full_name===repo);
  if(!prs.length){console.log('no open PR to main has head '+sha+'; nothing to do');out('pr','');process.exit(0);}
  pr=prs[0].number;
  automaticHead=sha;
}
if(!Number.isSafeInteger(pr)||pr<=0)throw Error('bad PR');
const p=await api('repos/'+repo+'/pulls/'+pr);
if(p.head.repo?.full_name!==repo)throw Error('head must be a branch of this repository');
if(p.state!=='open'||p.base.ref!=='main'){console.log('PR #'+pr+' is not an open PR to main; nothing to do');out('pr','');process.exit(0);}
if(automaticHead&&p.head.sha!==automaticHead){
  console.log('Outdated automatic signal; the new head has its own trigger and sweep');
  out('pr','');process.exit(0);
}
// Ordinary draft updates are not release requests. Explicit diagnostics
// and the existing worker-App draft policy remain available.
if(automaticHead&&p.draft===true&&!(p.user?.id===368116457&&p.user?.type==='Bot')){
  console.log('Draft has not been marked ready; no automatic release candidate');
  out('pr','');process.exit(0);
}
const main=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
// A queued dispatch may still carry the reusable workflow definitions of an
// older main. Never spend exact-current-base jobs on superseded gate YAML.
if(/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA||'')&&process.env.GITHUB_SHA!==main){
  console.log('Trusted gate workflow revision superseded; current-main sweep will re-evaluate');
  out('pr','');process.exit(0);
}
// Inspect the exact current head; a manual dispatch queued before a known
// failure is not a deliberate retry after diagnosis. New heads or bases,
// post-failure dispatches, reruns, and unavailable evidence remain eligible.
const combined=await api('repos/'+repo+'/commits/'+p.head.sha+'/status').catch(()=>null);
const previous=Array.isArray(combined?.statuses)?
  combined.statuses.find(s=>s.context==='evercraft/release-gate'):null;
const runId=process.env.GITHUB_RUN_ID||'';
const run=!automaticHead&&/^[1-9][0-9]*$/.test(runId)?
  await api('repos/'+repo+'/actions/runs/'+runId).catch(()=>null):null;
if(!automaticHead&&redirectDirectRelease({repo,pr,p,main,runId,run,statuses:combined?.statuses})){
  console.log('Fresh or stale-base ordinary direct release request: yielding to the existing serialized sweep; no candidate checks or owner review started');
  out('pr','');process.exit(0);
}
if(unchangedAutomaticFailure({status:previous,repo,main})){
  if(automaticHead||queuedBeforeFailure({status:previous,repo,main,runId,run})){
    console.log(automaticHead?'Unchanged automatic failed candidate; no expensive checks restarted. A deliberate post-failure incident dispatch remains available.':'Unchanged failed candidate: dispatch queued before failure; no expensive checks restarted. A deliberate post-failure incident dispatch remains available.');
    out('pr','');process.exit(0);
  }
}

const behind=(await api('repos/'+repo+'/compare/'+main+'...'+p.head.sha)).behind_by;
const files=await changedPaths(api,repo,pr,p.changed_files);
const sensitive=sensitivePaths(files);
out('responsive-layout',requiresResponsiveLayout(files)?'yes':'no');
out('pr',String(pr));out('head',p.head.sha);out('main',main);out('behind',String(behind));out('sensitive',sensitive.length?'yes':'no');
// The existing Actions run is the durable, exact-candidate handoff record.
const opened=Date.parse(p.created_at||''),resolved=Date.now();
const evidence={repository:repo,pr,head:p.head.sha,base:main,behind,prAuthor:p.user?.login??null,
  runId:process.env.GITHUB_RUN_ID??null,prOpenedAt:p.created_at??null,resolvedAt:new Date(resolved).toISOString(),
  prAgeAtResolveMs:Number.isFinite(opened)&&opened<=resolved?resolved-opened:null,
  classification:sensitive.length?'sensitive':'routine',sensitivePaths:sensitive,
  mode:behind===0?'exact-head validation':'integration only'};
appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Release candidate scope\n\n~~~json\n'+JSON.stringify(evidence,null,2)+'\n~~~\n');
if(sensitive.length){
  const summary='## Owner review scope\nPR #'+pr+'\n\nHead: '+p.head.sha+'\n\nBase: '+main+'\n\nSensitive paths:\n\n~~~json\n'+JSON.stringify(sensitive,null,2)+'\n~~~\n';
  // Paths are JSON-escaped and never passed to a shell or interpreted as code.
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
}
console.log('PR #'+pr+' head '+p.head.sha+' main '+main);
