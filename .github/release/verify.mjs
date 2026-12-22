// Production verification for one exact main commit on GitHub Pages; legacy or fenced Actions publisher.
import {sites,checkAsset,loadOrdinaryShellPlan,checkOrdinaryShellPin} from './verify-assets.mjs';
import {productionFilePlan} from './production-file-plan.mjs';
import {pagesSource,readProviderAcceptance} from './pages-source-admission.mjs';
import {COORDINATOR,apiClient,leaseCommand} from './deployment-lease-cli.mjs';
import {githubLeaseStore} from './deployment-lease.mjs';
const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN,sha=process.env.SHA;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const api=async(path,opt={})=>{
  const r=await fetch('https://api.github.com/'+path,{...opt,headers:{Authorization:'Bearer '+token,
    Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-release-verify'}});
  const t=await r.text(); if(!r.ok)throw Error(path+' '+r.status+' '+t.slice(0,200)); return t?JSON.parse(t):null;
};
const status=(state,d)=>api('repos/'+repo+'/statuses/'+sha,{method:'POST',body:JSON.stringify({state,context:'evercraft/production-verify',description:d.slice(0,140),target_url:process.env.RUN_URL})});
const coordinated=process.env.COORDINATED_PAGES_VERIFY==='true';
async function assertPublisher(){
 if(!coordinated)return;
 const store=githubLeaseStore({...COORDINATOR,api:apiClient(process.env.EVERCRAFT_COORDINATOR_TOKEN)});
 await leaseCommand({command:'assert',env:process.env,store});
}
async function main(){
  if(!/^[0-9a-f]{40}$/.test(sha||''))throw Error('bad sha');
  const mode=await pagesSource({api,repo});
  if(!coordinated&&mode==='workflow'){
    console.log('Legacy verifier does not certify Actions-mode deployments; fenced publisher owns verification.');
    return;
  }
  if(coordinated&&mode!=='workflow')throw Error('coordinated verification requires Actions Pages source');
  await assertPublisher();
  await status('pending','waiting for the Pages build of '+sha.slice(0,12));
  if(coordinated){
    if(!await readProviderAcceptance({api,repo,sha,mode}))throw Error('No accepted exact Pages Actions deployment');
    console.log('Exact Pages Actions deployment provider status passed');
  }else{
  let build=null;
  for(let i=0;i<60;i++){
    const head=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
    const b=await api('repos/'+repo+'/pages/builds?per_page=10');
    build=b.find(x=>x.commit===sha);
    if(build&&build.status==='built')break;
    if(build&&build.status==='errored')throw Error('Pages build errored: '+(build.error?.message||''));
    if(head!==sha&&!build&&i>8){await status('error','superseded by '+head.slice(0,12)+'; not verified');console.log('superseded, no production acceptance');process.exitCode=1;return;}
    await sleep(15000);
  }
  if(!build||build.status!=='built')throw Error('no completed Pages build for '+sha);
  console.log('Pages build '+build.url+' '+build.status+' '+build.updated_at);
  }
  const want=await productionFilePlan({api,repo,sha});
  // A single bounded retry budget for the whole set, rather than ten minutes
  // per file. All requested origins must match the exact candidate.
  const results=[];
  let pending=[...want];
  const last=new Map();
  for(let attempt=0;attempt<8&&pending.length;attempt++){
    const failed=[];
    for(let i=0;i<pending.length;i+=6){
      const batch=pending.slice(i,i+6);
      const checked=await Promise.all(batch.map(async ([path,kind])=>({
        path,kind,checks:await checkAsset({repo,sha,path,kind,attempt})
      })));
      for(const row of checked){
        last.set(row.path,row);
        if(!row.checks.every(check=>check.ok))failed.push([row.path,row.kind]);
      }
    }
    pending=failed;
    if(pending.length&&attempt<7)await sleep(10000);
  }
  for(const {path,kind,checks} of last.values()){
    for(const check of checks)results.push((check.ok?'PASS ':'FAIL ')+kind.padEnd(8)+check.site+path+'  '+check.detail);
  }
  // Only test the ordinary cache keys after the candidate's exact source
  // bytes have reached both origins. Never warm new keys while the origin is
  // known to be stale. A cache-busted PASS cannot certify an installed shell.
  if(!results.some(r=>r.startsWith('FAIL'))){
    await assertPublisher();
    if(!await readProviderAcceptance({api,repo,sha,mode})){
      await status('error','superseded or unmatched live revision; not verified');
      console.log('superseded before ordinary cache-key readback');process.exitCode=1;return;
    }
    let remaining=[...await loadOrdinaryShellPlan({repo,sha})];
    const ordinaryDeadline=Date.now()+180000;
    const ordinaryLast=new Map(remaining.map(([path])=>[path,{
      path,checks:sites.map(site=>({site,ok:false,detail:'ordinary readback budget exhausted'}))
    }]));
    for(let attempt=0;attempt<8&&remaining.length&&Date.now()<ordinaryDeadline;attempt++){
      const failed=[];
      for(let i=0;i<remaining.length&&Date.now()<ordinaryDeadline;i+=6){
        const batch=remaining.slice(i,i+6);
        const checked=await Promise.all(batch.map(async ([path,expected])=>({
          path,expected,checks:await checkOrdinaryShellPin({path,expected})
        })));
        for(const row of checked){
          ordinaryLast.set(row.path,row);
          if(!row.checks.every(check=>check.ok))failed.push([row.path,row.expected]);
        }
      }
      remaining=failed;
      if(remaining.length&&attempt<7&&Date.now()<ordinaryDeadline)await sleep(Math.min(10000,ordinaryDeadline-Date.now()));
    }
    for(const {path,checks} of ordinaryLast.values()){
      for(const check of checks)results.push((check.ok?'PASS ':'FAIL ')+'ordinary '+check.site+path+'  '+check.detail);
    }
  }
  console.log('## Production verification for '+sha+'\n~~~text\n'+results.join('\n')+'\n~~~');
  // A newer main or Pages build invalidates acceptance even when bytes happen
  // to match. Verify the exact live revision again immediately before PASS.
  await assertPublisher();
  if(!await readProviderAcceptance({api,repo,sha,mode})){
    await status('error','superseded or unmatched live revision; not verified');
    console.log('superseded or unmatched live revision; no production acceptance');process.exitCode=1;return;
  }
  const bad=results.filter(r=>r.startsWith('FAIL'));
  if(bad.length){
    // A newer completed build owns its own verification. Do not request a revert
    // for a superseded revision or misrepresent it as accepted.
    if(!await readProviderAcceptance({api,repo,sha,mode})){
      await status('error','superseded or unmatched; not verified');
      console.log('superseded, no production acceptance');
      process.exitCode=1;
      return;
    }
    await status('failure',bad.length+' live origin/file checks do not match '+sha.slice(0,12));
    await api('repos/'+repo+'/issues',{method:'POST',body:JSON.stringify({title:'Production verification failed for '+sha.slice(0,12),
      body:'The live build does not serve '+sha+'.\n\n'+results.join('\n')+'\n\nRollback: any authorized worker runs .github/release/rollback.sh '+sha+' (revert PR through the same release gate).\nRun: '+process.env.RUN_URL})});
    process.exit(1);
  }
  await assertPublisher();
  await status('success','live build serves '+sha.slice(0,12)+' ('+results.length+' origin/file checks verified)');
}
main().catch(async e=>{console.error(e.message);try{await status('error',e.message);}catch{}process.exit(1);});
