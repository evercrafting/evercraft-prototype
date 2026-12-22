// Protected child only. Events carry opaque IDs, not artifacts or authority.
// This workflow code must exist on protected main and remain default off.
import {readFile,appendFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {apiClient,COORDINATOR} from './deployment-lease-cli.mjs';
import {createHandoff,githubHandoffStore,EVENT} from './pages-recovery-handoff.mjs';
import {pagesSource} from './pages-source-admission.mjs';
import {loadOrdinaryShellPlan,checkOrdinaryShellPin,sites} from './verify-assets.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
const env=process.env;
const command=process.argv[2];
need(env.GITHUB_REPOSITORY===COORDINATOR.repository&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='repository_dispatch'&&env.GITHUB_WORKFLOW_REF===COORDINATOR.repository+'/.github/workflows/pages-emergency-child.yml@refs/heads/main'&&env.EVERCRAFT_EMERGENCY_RESTORE_ENABLED==='true','protected Pages recovery child disabled or wrong workflow');
const event=JSON.parse(await readFile(env.GITHUB_EVENT_PATH,'utf8'));
const payload=event?.client_payload;
need(event?.action===EVENT&&event?.sender?.login==='evercrafting-recovery-coordinator[bot]'&&env.GITHUB_ACTOR===event.sender.login&&event?.repository?.full_name===COORDINATOR.repository&&payload&&Object.keys(payload).sort().join(',')==='fence,id','untrusted event sender or payload');
const store=githubHandoffStore(apiClient(env.EVERCRAFT_COORDINATOR_TOKEN));
const handoff=createHandoff(store);
const state=await store.read();
const lease=state.state.holder;
need(lease?.kind==='recovery'&&lease.fence===payload.fence,'parent recovery lease unavailable');
const child=env.GITHUB_RUN_ID;
need(/^[1-9][0-9]*$/.test(child||''),'missing protected run id');
const publicApi=async path=>{
 need(env.GH_TOKEN,'Pages provider read credential missing');
 const r=await fetch('https://api.github.com/'+path,{headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
 need(r.ok,'Pages provider inspection unavailable');return r.json();
};
async function source(){need(await pagesSource({api:publicApi,repo:COORDINATOR.repository})==='workflow','Pages source is not Actions');}
const plan=sha=>loadOrdinaryShellPlan({repo:COORDINATOR.repository,sha});
const hex=pin=>Buffer.from(pin.slice('sha256-'.length),'base64').toString('hex');
async function readback(sha,expected,allowRetry){
 const pins=await plan(sha);
 if(expected)need(hex(pins.get('index.html'))===expected.index&&hex(pins.get('sw.js'))===expected.worker,'archive and reviewed target shell mismatch');
 let pending=[...pins.entries()];const until=Date.now()+(allowRetry?180000:30000);
 for(let round=0;pending.length&&round<(allowRetry?8:1)&&Date.now()<until;round++){
  const failed=[];
  for(let i=0;i<pending.length;i+=8){
   need(Date.now()<until,'ordinary readback deadline exceeded');
   const batch=pending.slice(i,i+8);
   await Promise.all(batch.map(async ([path,expected])=>{
    const checks=await checkOrdinaryShellPin({path,expected});
    if(checks.length!==sites.length||!checks.every(c=>c.ok))failed.push([path,expected]);
   }));
  }
  pending=failed;
  if(pending.length&&allowRetry&&Date.now()<until)await new Promise(r=>setTimeout(r,5000));
 }
 need(pending.length===0,'exact ordinary live shell readback failed');
 return pins.size;
}
const file=resolve(env.RUNNER_TEMP,'pages-recovery-child-receipt.json');
if(command==='claim'){
 await source();
 const r=await handoff.claim(lease,payload.id,child);
 for(const [k,v] of Object.entries(r.pins))await appendFile(env.GITHUB_OUTPUT,k+'='+v+'\n');
 console.log('One fenced recovery child claim established; no publish.');
}else if(command==='before'){
 await source();
 const r=await handoff.assertClaim(lease,payload.id,child);
 await readback(r.pins.current,null,false);
 // Check target source pins BEFORE any provider deployment.
 const target=await plan(r.pins.target);
 need(hex(target.get('index.html'))===r.pins.index&&hex(target.get('sw.js'))===r.pins.worker,'verified archive and reviewed target source differ');
 await handoff.assertClaim(lease,payload.id,child);
 console.log('Exact prior shell, target pins, source and child claim verified.');
}else if(command==='verify'){
 await source();
 const r=await handoff.assertClaim(lease,payload.id,child);
 const count=await readback(r.pins.target,r.pins,true);
 await handoff.assertClaim(lease,payload.id,child);
 const receipt={version:1,request:r.id,fence:r.fence,child:r.child,target:r.pins.target,archive:r.pins.archive,tar:r.pins.tar,ordinaryPins:count,origins:sites};
 await writeFile(file,JSON.stringify(receipt)+'\n',{flag:'wx',mode:0o600});
 console.log('Both origins exact ordinary shell verified, '+count+' pins.');
}else if(command==='complete'){
 await source();
 const r=await handoff.assertClaim(lease,payload.id,child);
 const bytes=await readFile(file),receipt=JSON.parse(bytes);
 need(receipt.request===r.id&&receipt.fence===r.fence&&receipt.child===r.child&&receipt.target===r.pins.target&&receipt.archive===r.pins.archive&&receipt.tar===r.pins.tar,'wrong recovery readback proof');
 await handoff.complete(lease,payload.id,child,createHash('sha256').update(bytes).digest('hex'));
 console.log('Bound child result recorded; parent still owns frozen recovery lock.');
}else throw Error('Unknown protected recovery child command');
