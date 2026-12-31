// Trusted, read-only observation of other exact-head checks. Shared by the
// approval-readiness check and the final release writer; neither trusts a PR
// status alone. Ignore action_required only as the existing gate does: its
// own independent standard jobs must still pass.
export async function waitForOtherHeadChecks({api,repo,head,runId,log=console.log,
  isCurrent=async()=>true,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms)),maxWaitMs=30*60000}){
  if(!/^[a-f0-9]{40}$/.test(head||'')||!/^\d+$/.test(String(runId||'')))throw Error('Invalid exact check scope');
  const deadline=now()+maxWaitMs;
  for(;;){
    if(!await isCurrent())return {ok:false,stale:true,reason:'candidate superseded while awaiting checks'};
    const all=[];
    for(let page=1;page<=20;page++){
      const result=await api('repos/'+repo+'/commits/'+head+'/check-runs?per_page=100&page='+page);
      if(!Array.isArray(result?.check_runs))throw Error('Invalid exact-head check results');
      all.push(...result.check_runs);
      if(result.check_runs.length<100)break;
      if(page===20)throw Error('Exact-head check list exceeds safe bound');
    }
    if(!await isCurrent())return {ok:false,stale:true,reason:'candidate superseded while awaiting checks'};
    const runs=all.filter(c=>!String(c.details_url||'').includes('/runs/'+runId+'/'));
    const open=runs.filter(c=>c.status!=='completed');
    const unapproved=runs.filter(c=>c.conclusion==='action_required');
    const names=items=>items.map(c=>String(c.name||'unnamed check').replace(/[\r\n]/g,' ')).join(', ');
    if(unapproved.length)log('PR runs awaiting approval (not counted; the gate runs the standard checks itself): '+names(unapproved));
    const failed=runs.filter(c=>c.status==='completed'&&!['success','skipped','neutral','action_required'].includes(c.conclusion));
    if(failed.length)return {ok:false,reason:'check failed: '+names(failed)};
    if(!open.length){log('other checks on head: '+runs.length+' complete, none failed');return {ok:true};}
    if(now()>=deadline)return {ok:false,reason:'other checks still running after 30 min: '+names(open)};
    await sleep(20000);
  }
}
