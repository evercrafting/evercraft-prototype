// Trusted release gate (always loaded from main). Never runs PR code.
import {priorRelease,releaseEnabled} from './prior-release.mjs';
// 1. Policy  2. tests on the merge with current main  3. all other checks on the exact head
// 4. evercraft/release-gate status + APPROVE by github-actions[bot] on that exact head
// 5. Behind main: opted-in PRs (Dot's worker App, auto-merge enabled, or a release/rollback-* PR) are updated
//    with main by the gate itself (update-branch as github-actions[bot]) and re-evaluated on the new head.
// 6. Release, serialized (concurrency group release-merge): all opted-in PRs use this same serialized path. Then Pages build, production verification and the
//    sweep (next queued PR) are triggered, because merges by GITHUB_TOKEN start no push workflows.
const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN,pr=Number(process.env.PR);
const WORKER_BOT=368116457,CONTEXT='evercraft/release-gate';
// Worker-App PRs that are not release work are never readied, approved or merged:
// - no draft is ever automatically readied or published; the author must explicitly mark it ready;
// - rehearsal, drill, disposable, do-not-merge or QA-only PRs are held even when ready;
// - a diff made only of rehearsal or marker files is held.
const ALWAYS_HOLD=/rehears|\bdrill\b|disposable|do not (merge|publish|deploy|release)|never merge|qa[ -]only|not for (merge|release|deploy)/i;
const MARKER_FILE=/(^|\/)[^\/]*(rehears|drill|marker|placeholder|dummy)[^\/]*$|(^|\/)release-info\.json$/i;
const held=p=>p.labels?.some(l=>['hold','do-not-merge','release-hold'].includes(String(l.name).toLowerCase()));
const STD_REQUIRED=['std-rules','std-calibration','std-contributions','std-role','std-mobile'];
const SENSITIVE=[/^\.github\//,/^CNAME$/,/^\.nojekyll$/,/^\.well-known\//];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DRY=process.env.DRY_RUN==='1';
const api=async(path,opt={})=>{
  if(DRY&&opt.method&&opt.method!=='GET'){console.log('[dry-run] '+opt.method+' '+path);return {merged:true,sha:'dry-run'};}
  const r=await fetch('https://api.github.com/'+path,{...opt,headers:{Authorization:'Bearer '+token,
    Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-release-gate'}});
  const t=await r.text();
  if(!r.ok)throw Error(path+' '+r.status+' '+t.slice(0,200));
  return t?JSON.parse(t):null;
};
let head=null;
const status=async(state,d)=>{if(head)await api('repos/'+repo+'/statuses/'+head,{method:'POST',body:JSON.stringify({state,context:CONTEXT,description:d.slice(0,140),target_url:process.env.RUN_URL})});};
const hold=async(why,state='failure')=>{console.log('HOLD: '+why);await status(state,why);process.exit(state==='failure'?1:0);};
const redispatch=()=>api('repos/'+repo+'/actions/workflows/release-gate.yml/dispatches',{method:'POST',body:JSON.stringify({ref:'main',inputs:{pr:String(pr)}})});
async function main(){
  if(!Number.isSafeInteger(pr)||pr<=0)throw Error('bad PR');
  let p=await api('repos/'+repo+'/pulls/'+pr);
  head=p.head.sha;
  const worker=p.user?.id===WORKER_BOT&&p.user?.type==='Bot';
  const rollback=/^release\/rollback-[0-9a-f]{12}$/.test(p.head.ref)&&/^Roll back [0-9a-f]{12}$/.test(p.title);
  const optedIn=worker||rollback||!!p.auto_merge;
  console.log('PR #'+pr+' head '+head+' by '+p.user.login+(worker?' (Dot worker App)':'')+' '+p.head.ref+' -> '+p.base.ref);
  if(p.state!=='open')return hold('PR is not open','error');
  if(p.base.ref!=='main')return hold('gate covers main only','error');
  if(p.head.repo?.full_name!==repo)return hold('head must be a branch of this repository');
  if(pr===504||p.head.ref.startsWith('qa/'))return hold('QA class (#504, qa/*) is never released');
  if(!releaseEnabled(process.env.RELEASES_ENABLED))return hold('global production hold: owner has not enabled releases','pending');
  if(p.draft)return hold('draft: mark ready for review to release','pending');
  if(held(p))return hold('PR release hold label is active','pending');
  if(!optedIn)return hold('not opted in to release','pending');
  if(process.env.TESTED_HEAD!==head)return hold('head moved after tests; re-run on the new head','pending');
  await status('pending','checking policy, tests and other checks');
  const files=[];
  for(let page=1;page<=30;page++){const f=await api('repos/'+repo+'/pulls/'+pr+'/files?per_page=100&page='+page);files.push(...f);if(f.length<100)break;}
  const sens=files.flatMap(f=>[f.filename,f.previous_filename]).filter(n=>n&&SENSITIVE.some(r=>r.test(n)));
  if(sens.length)return hold('owner approval required: sensitive path '+sens[0]);
  if(worker){
    const text=[p.title,p.body||'',...(p.labels||[]).map(l=>l.name)].join('\n');
    const m=text.match(ALWAYS_HOLD);
    if(m)return hold('not release work: marked "'+m[0]+'"; the gate never merges it','pending');
    if(!files.length||files.every(f=>MARKER_FILE.test(f.filename)))return hold('not release work: the diff is only rehearsal or marker files','pending');
  }
  if(process.env.CONFLICT==='yes')return hold('conflicts with main: the author must resolve them');
  if(process.env.TESTS_RESULT!=='success')return hold('unit suites failed or regressed on the merge with main (see run)');
  const deadline=Date.now()+30*60000;
  for(;;){
    const runs=(await api('repos/'+repo+'/commits/'+head+'/check-runs?per_page=100')).check_runs
      .filter(c=>!String(c.details_url||'').includes('/runs/'+process.env.RUN_ID+'/'));
    const open=runs.filter(c=>c.status!=='completed');
    const unapproved=runs.filter(c=>c.conclusion==='action_required');
    if(unapproved.length)console.log('PR runs awaiting approval (not counted; the gate runs the standard checks itself): '+unapproved.map(c=>c.name).join(', '));
    const failed=runs.filter(c=>c.status==='completed'&&!['success','skipped','neutral','action_required'].includes(c.conclusion));
    if(failed.length)return hold('check failed: '+failed.map(c=>c.name).join(', '));
    if(!open.length){console.log('other checks on head: '+runs.length+' complete, none failed');break;}
    if(Date.now()>deadline)return hold('other checks still running after 30 min: '+open.map(c=>c.name).join(', '));
    await sleep(20000);
  }
  const mainNow=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
  const baton=await priorRelease({api,repo,main:mainNow,head,rollback});
  if(!baton.ok)return hold(baton.reason,'pending');
  console.log('Production release baton: '+baton.kind+' on '+mainNow.slice(0,12));
  const cmp=await api('repos/'+repo+'/compare/'+mainNow+'...'+head);
  if(cmp.behind_by>0){
    if(!optedIn)return hold('tested OK merged with main, but the branch is '+cmp.behind_by+' behind main: enable auto-merge to release','pending');
    if(mainNow!==process.env.TESTED_MAIN){await status('pending','main moved; re-evaluating');await redispatch();return;}
    await status('pending','tested OK merged with main; updating the branch with main');
    await api('repos/'+repo+'/pulls/'+pr+'/update-branch',{method:'PUT',body:JSON.stringify({expected_head_sha:head})});
    for(let i=0;i<30&&!DRY;i++){await sleep(5000);if((await api('repos/'+repo+'/pulls/'+pr)).head.sha!==head)break;}
    console.log('UPDATED branch with main '+mainNow.slice(0,12)+'; re-running the gate on the new head');
    await redispatch();return;
  }
  if(mainNow!==process.env.TESTED_MAIN){console.log('main moved during evaluation; re-running');await status('pending','main moved; re-evaluating');await redispatch();return;}
  const std=Object.fromEntries((process.env.STD_RESULTS||'').split(/\s+/).filter(Boolean).map(x=>x.split('=')));
  const stdBad=STD_REQUIRED.filter(k=>std[k]!=='success');
  if(stdBad.length)return hold('standard checks did not pass on this exact head: '+stdBad.map(k=>k+'='+(std[k]||'missing')).join(', '),stdBad.every(k=>std[k]==='skipped'||!std[k])?'pending':'failure');
  console.log('standard checks passed on '+head+': '+STD_REQUIRED.join(', '));
  p=await api('repos/'+repo+'/pulls/'+pr);
  if(p.head.sha!==head||p.state!=='open'||p.draft||held(p))return hold('PR changed or became draft during evaluation','pending');
  const finalMain=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
  if(finalMain!==mainNow){await status('pending','main moved; re-evaluating');await redispatch();return;}
  const finalBaton=await priorRelease({api,repo,main:finalMain,head,rollback});
  if(!finalBaton.ok)return hold(finalBaton.reason,'pending');
  await status('success','passed on '+head.slice(0,12)+' merged with main '+mainNow.slice(0,12));
  const reviews=await api('repos/'+repo+'/pulls/'+pr+'/reviews?per_page=100');
  if(!reviews.some(r=>r.user?.login==='github-actions[bot]'&&r.state==='APPROVED'&&r.commit_id===head)){
    await api('repos/'+repo+'/pulls/'+pr+'/reviews',{method:'POST',body:JSON.stringify({commit_id:head,event:'APPROVE',
      body:'Automated release gate passed on '+head+' merged with main '+mainNow+': same-repository head, no sensitive paths, no conflicts, no unit-suite regressions, standard checks (rules, calibration, contributions, role evidence, mobile iPhone 13 and Pixel 7) passed on this head, no other check failed. Run: '+process.env.RUN_URL})});
    console.log('APPROVED '+head);
  }
  // All opted-in releases stay in this serialized workflow through the exact merge.
  // GitHub may already have completed the author's auto-merge after approval.
  let merged=null;
  for(let i=0;i<12&&!merged;i++){
    const currentPR=await api('repos/'+repo+'/pulls/'+pr);
    if(currentPR.merged&&currentPR.head.sha===head){merged={merged:true,sha:currentPR.merge_commit_sha};break;}
    if(currentPR.state!=='open'||currentPR.draft||held(currentPR)||currentPR.head.sha!==head)return hold('PR changed during merge','pending');
    const mergeMain=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
    if(mergeMain!==mainNow)return hold('main moved before merge; re-evaluate on exact main','pending');
    try{merged=await api('repos/'+repo+'/pulls/'+pr+'/merge',{method:'PUT',body:JSON.stringify({sha:head,merge_method:'squash',
      commit_title:p.title+' (#'+pr+')',commit_message:'Released by the automated release gate. Author: '+p.user.login+'. Run: '+process.env.RUN_URL})});}
    catch(e){
      const latest=await api('repos/'+repo+'/pulls/'+pr);
      if(latest.merged&&latest.head.sha===head){merged={merged:true,sha:latest.merge_commit_sha};break;}
      if(latest.head.sha!==head||latest.draft||held(latest)||latest.state!=='open')return hold('PR changed during merge','pending');
      console.log('merge not yet accepted: '+e.message.slice(0,120));await sleep(10000);
    }
  }
  if(!merged?.merged||!/^[0-9a-f]{40}$/.test(merged.sha||''))return hold('approved but exact merged revision could not be verified');
  console.log('MERGED '+merged.sha);
  try{await api('repos/'+repo+'/pages/builds',{method:'POST'});console.log('Pages build requested');}catch(e){console.log('Pages build request: '+e.message.slice(0,120));}
  await api('repos/'+repo+'/actions/workflows/release-verify.yml/dispatches',{method:'POST',body:JSON.stringify({ref:'main',inputs:{sha:merged.sha}})});
  console.log('production verification dispatched for '+merged.sha);
  try{await api('repos/'+repo+'/actions/workflows/release-gate-sweep.yml/dispatches',{method:'POST',body:JSON.stringify({ref:'main'})});console.log('sweep dispatched for queued PRs');}catch(e){console.log('sweep dispatch: '+e.message.slice(0,120));}
}
main().catch(async e=>{console.error(e.message);try{await status('error','gate error: '+e.message);}catch{}process.exit(1);});
