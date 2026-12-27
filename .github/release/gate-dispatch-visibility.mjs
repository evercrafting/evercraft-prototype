// Protect the existing sweep concurrency lock across GitHub's asynchronous
// dispatch visibility gap. This module cannot approve, merge or cancel runs.
const REPO='evercrafting/evercraft-prototype',WORKFLOW=454769454;
const active=new Set(['queued','in_progress','waiting','requested','pending']);
const trusted=(r,repo)=>Number.isSafeInteger(r?.id)&&r.id>0&&r.workflow_id===WORKFLOW&&
  r.path==='.github/workflows/release-gate.yml'&&r.head_branch==='main'&&
  r.event==='workflow_dispatch'&&r.repository?.full_name===repo&&r.head_repository?.full_name===repo;
async function recent(api,repo){
  if(repo!==REPO)throw Error('Unexpected release repository');
  const data=await api('repos/'+repo+'/actions/workflows/release-gate.yml/runs?event=workflow_dispatch&branch=main&per_page=100');
  if(!Array.isArray(data?.workflow_runs)||data.workflow_runs.some(r=>!Number.isSafeInteger(r?.id)||r.id<=0)||new Set(data.workflow_runs.map(r=>r.id)).size!==data.workflow_runs.length)
    throw Error('Unverified recent gate inventory');
  return data.workflow_runs;
}
// Final pre-dispatch read from one unfiltered list, in addition to the
// original status-class queries. Only reviews already granted their bounded
// wait window may be ignored; never ignore a now-queued/running review.
export async function prepareDispatch({api,repo,waiting=[],log=console.log}){
  const rows=await recent(api,repo),allowed=new Set(waiting);
  if(rows.some(r=>r.status!=='completed'&&!trusted(r,repo)))throw Error('Unverified active gate inventory');
  const occupied=rows.find(r=>r.status!=='completed'&&!(r.status==='waiting'&&allowed.has(r.id)));
  if(occupied){log('Recent gate '+occupied.id+' occupies the lane; no dispatch');return null;}
  return new Set(rows.map(r=>r.id));
}
export async function observeDispatch({api,repo,pr,seen,log=console.log,
  sleep=ms=>new Promise(r=>setTimeout(r,ms)),attempts=18}){
  if(repo!==REPO||!Number.isSafeInteger(pr)||pr<=0||!(seen instanceof Set))throw Error('Invalid observation scope');
  for(let i=0;i<attempts;i++){
    try{
      const rows=await recent(api,repo);
      const r=rows.find(r=>trusted(r,repo)&&!seen.has(r.id)&&r.display_title==='Gate PR '+pr&&(active.has(r.status)||r.status==='completed'));
      if(r){log('New gate '+r.id+' visible; dispatch handoff complete');return true;}
    }catch(e){log('Gate visibility read failed: '+e.message);}
    if(i+1<attempts)await sleep(5000);
  }
  log('Dispatch accepted but not visible within bounded window; no second dispatch. Existing backstop remains.');
  return false;
}

export async function observedDispatch({api,repo,pr,waiting=[],log=console.log,observe=observeDispatch}){
  const seen=await prepareDispatch({api,repo,waiting,log});
  if(seen===null)return false;
  await api('repos/'+repo+'/actions/workflows/release-gate.yml/dispatches',{
    method:'POST',body:JSON.stringify({ref:'main',inputs:{pr:String(pr)}})
  });
  await observe({api,repo,pr,seen,log});
  return true; // dispatch accepted; never repeat because observation timed out
}
