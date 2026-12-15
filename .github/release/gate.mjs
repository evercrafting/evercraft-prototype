// Trusted release gate logic (always loaded from main). Never runs PR code.
// Approves only the exact tested head SHA, as github-actions[bot]. No worker's personal approval is used.
const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN,pr=Number(process.env.PR);
const api=async(path,opt={})=>{
  const r=await fetch('https://api.github.com/'+path,{...opt,headers:{Authorization:'Bearer '+token,
    Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-release-gate'}});
  const t=await r.text();
  if(!r.ok)throw Error(path+' '+r.status+' '+t.slice(0,200));
  return t?JSON.parse(t):null;
};
const CONTEXT='evercraft/release-gate';
const SENSITIVE=[/^\.github\//,/^CNAME$/,/^\.nojekyll$/,/^\.well-known\//];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let head=null;
const status=async(state,description)=>{
  if(!head)return;
  await api('repos/'+repo+'/statuses/'+head,{method:'POST',body:JSON.stringify({state,context:CONTEXT,
    description:description.slice(0,140),target_url:process.env.RUN_URL})});
};
const hold=async(why,state='failure')=>{console.log('HOLD: '+why);await status(state,why);process.exit(state==='failure'?1:0);};
async function main(){
  if(!Number.isSafeInteger(pr)||pr<=0)throw Error('bad PR');
  let p=await api('repos/'+repo+'/pulls/'+pr);
  head=p.head.sha;
  console.log('PR #'+pr+' head '+head+' by '+p.user.login+' ('+p.head.ref+' -> '+p.base.ref+')');
  if(p.state!=='open')return hold('PR is not open','error');
  if(p.base.ref!=='main')return hold('gate covers main only','error');
  if(p.head.repo?.full_name!==repo)return hold('head must be a branch of this repository');
  if(pr===504||p.head.ref.startsWith('qa/'))return hold('QA class (#504, qa/*) is never released');
  if(p.draft)return hold('draft: mark ready for review to release','pending');
  if(process.env.TESTED_HEAD!==head)return hold('head moved after tests; re-running on the new head','pending');
  await status('pending','checking policy, tests and other checks');
  const files=[];
  for(let page=1;page<=30;page++){const f=await api('repos/'+repo+'/pulls/'+pr+'/files?per_page=100&page='+page);files.push(...f);if(f.length<100)break;}
  const sens=files.map(f=>f.filename).concat(files.map(f=>f.previous_filename).filter(Boolean)).filter(n=>SENSITIVE.some(r=>r.test(n)));
  if(sens.length)return hold('owner approval required: sensitive path '+sens[0]);
  const cmp=await api('repos/'+repo+'/compare/main...'+head);
  if(cmp.behind_by!==0)return hold('branch is '+cmp.behind_by+' commit(s) behind main: update the branch');
  if(process.env.TESTS_RESULT!=='success')return hold('unit suites failed or regressed (see run)');
  const deadline=Date.now()+30*60000;
  for(;;){
    const runs=(await api('repos/'+repo+'/commits/'+head+'/check-runs?per_page=100')).check_runs
      .filter(c=>!String(c.details_url||'').includes('/runs/'+process.env.RUN_ID+'/'));
    const open=runs.filter(c=>c.status!=='completed');
    const failed=runs.filter(c=>c.status==='completed'&&!['success','skipped','neutral'].includes(c.conclusion));
    if(failed.length)return hold('check failed: '+failed.map(c=>c.name).join(', '));
    if(!open.length){console.log('other checks: '+runs.length+' complete, none failed');break;}
    if(Date.now()>deadline)return hold('other checks still running after 30 min: '+open.map(c=>c.name).join(', '));
    await sleep(20000);
  }
  p=await api('repos/'+repo+'/pulls/'+pr);
  if(p.head.sha!==head||p.state!=='open'||p.draft)return hold('PR changed during evaluation','pending');
  const again=await api('repos/'+repo+'/compare/main...'+head);
  if(again.behind_by!==0)return hold('main moved during evaluation: update the branch');
  await status('success','policy, unit suites and all checks passed on '+head.slice(0,12));
  const reviews=await api('repos/'+repo+'/pulls/'+pr+'/reviews?per_page=100');
  if(reviews.some(r=>r.user?.login==='github-actions[bot]'&&r.state==='APPROVED'&&r.commit_id===head)){console.log('already approved at this head');return;}
  await api('repos/'+repo+'/pulls/'+pr+'/reviews',{method:'POST',body:JSON.stringify({commit_id:head,event:'APPROVE',
    body:'Automated release gate passed on '+head+': same-repository head, no sensitive paths, up to date with main, no unit-suite regressions, all other checks green. Run: '+process.env.RUN_URL})});
  console.log('APPROVED '+head);
}
main().catch(async e=>{console.error(e.message);try{await status('error','gate error: '+e.message);}catch{}process.exit(1);});
