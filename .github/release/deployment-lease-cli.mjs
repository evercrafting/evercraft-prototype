// #235. Fixed coordinator scope; no user-supplied remote or credential output.
// A lease file is temporary, runner/job-bound and never uploaded. A failing or
// cancelled publisher keeps its durable holder; no TTL or blind unlock.
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDeploymentLease,githubLeaseStore} from './deployment-lease.mjs';
export const COORDINATOR=Object.freeze({repository:'evercrafting/evercraft-prototype',branch:'release-coordinator',path:'release/lease.json'});
const fail=msg=>{throw Error(msg)};
const jobIdentity=(env)=>{
 const id=env.GITHUB_RUN_ID,attempt=env.GITHUB_RUN_ATTEMPT,job=env.GITHUB_JOB;
 if(!/^\d+$/.test(id??'')||!/^\d+$/.test(attempt??'')||!/^[-_a-zA-Z0-9]+$/.test(job??''))fail('Missing trusted runner identity');
 return {id,attempt,job};
};
export async function leaseCommand({command,env,store,fs={readFile,writeFile,unlink},sleep=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now}){
 const identity=jobIdentity(env);
 if(!env.RUNNER_TEMP)fail('Missing runner temporary directory');
 const file=resolve(env.RUNNER_TEMP,'evercraft-deployment-lease-'+identity.job+'.json');
 const c=createDeploymentLease(store);
 if(command==='acquire'){
  // Existing file is evidence of an earlier admission, never overwrite.
  try{await fs.readFile(file,'utf8');fail('Lease file already exists')}catch(e){if(e.code!=='ENOENT')throw e}
  const deadline=now()+600000;let lease;
  for(;;){
   try{lease=await c.acquire('normal');break}catch(e){
    // Retry only a positively observed existing holder before any write.
    if(e.message!=='deployment already in progress'||now()>=deadline)throw e;
    await sleep(10000);
   }
  }
  await fs.writeFile(file,JSON.stringify({identity,lease}),{flag:'wx',mode:0o600});
  return;
 }
 if(!['assert','release'].includes(command))fail('Unknown deployment lease command');
 const record=JSON.parse(await fs.readFile(file,'utf8'));
 if(JSON.stringify(record.identity)!==JSON.stringify(identity))fail('Lease belongs to another runner job');
 await c.assertLease(record.lease);
 if(command==='release'){
  await c.release(record.lease);
  await fs.unlink(file);
 }
}
export function apiClient(token){
 if(typeof token!=='string'||!token)fail('Coordinator credential unavailable; deployment refused');
 return async(path,opt={})=>{
  const r=await fetch('https://api.github.com/'+path,{...opt,
   headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-deployment-coordinator'},
   signal:AbortSignal.timeout(20000)});
  if(!r.ok)fail('Coordinator API refused request: HTTP '+r.status);
  return await r.json();
 };
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const store=githubLeaseStore({...COORDINATOR,api:apiClient(process.env.EVERCRAFT_COORDINATOR_TOKEN)});
  await leaseCommand({command:process.argv[2],env:process.env,store});
  console.log('Deployment coordinator '+process.argv[2]+' verified');
 }catch(e){console.error('Deployment coordinator refused operation: '+e.message);process.exitCode=1}
}
