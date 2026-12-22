// Read-only rules-data health and durable engineering intake.
// Runs inside the existing public live monitor, not in the publisher.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {inspectFormatMonitoring,compatibleFormatMonitoring} from '../../commander-policy/v1/format-monitoring-v1.mjs';

const repo='evercrafting/evercraft-prototype';
const marker='<!-- evercraft-rules-intake-v1 -->';
const hex=/^[a-f0-9]{64}$/;
const git=/^[a-f0-9]{40}$/;
const DAY=86400000;
const digest=value=>createHash('sha256').update(value).digest('hex');
const fresh=(value,now)=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=Date.parse(now)&&Date.parse(now)-Date.parse(value)<=DAY;
const related=/commander|game-changers?|brackets?|banned|restricted|(?:^|-)rules(?:-|$)|format-update/i;
const official=/^https:\/\/magic\.wizards\.com\/en\/news\/(?:announcements|feature)\/[a-z0-9-]+$/;

// Input is the exact protected ref readback; no policy decisions or writes.
export function findings({observation,seal,status,registryBytes,now}){
 const result=new Set();
 const s=seal?.status,p=seal?.proof;
 const validSeal=seal?.schemaVersion===1&&s?.schemaVersion===1&&
  hex.test(s.commander?.artifactSha256??'')&&hex.test(s.comprehensive?.sourceSha256??'')&&
  hex.test(s.comprehensive?.artifactSha256??'')&&Buffer.isBuffer(registryBytes)&&
  digest(registryBytes)===s.commander.artifactSha256&&Array.isArray(p?.monitoring?.acceptedAnnouncements);
 if(!validSeal)result.add('Commander policy seal or registry cannot be verified');
 if(!status||!hex.test(status.sha256??'')||!hex.test(status.artifactSha256??'')||!fresh(status.checkedAt,now))
  result.add('Comprehensive Rules verification missing, invalid or older than 24 hours');
 if(status?.interactionReviewNeeded===true)result.add('New Comprehensive Rules require interaction compatibility review');
 const accepted=validSeal?p.monitoring.acceptedAnnouncements:[];
 const observationState=inspectFormatMonitoring(observation,accepted,now);
 if(observationState.status==='unavailable')result.add('Official source observation unavailable, invalid or older than 24 hours');
 if(observationState.status==='pending-review'){
  for(const row of observation.pendingAnnouncements){
   if(official.test(row.url)&&related.test(row.url.split('/').at(-1))&&!accepted.includes(row.url))
    result.add('Unreviewed official announcement: '+row.url);
  }
 }
 if(validSeal){
  if(!fresh(s.commander?.check?.verifiedAt,now)||s.commander?.check?.outcome!=='verified')
   result.add('Commander policy has not been re-verified within 24 hours');
  if(!fresh(s.comprehensive?.check?.verifiedAt,now)||s.comprehensive?.check?.outcome!=='verified')
   result.add('Sealed Comprehensive Rules have not been re-verified within 24 hours');
  if(hex.test(status?.sha256??'')&&status.sha256!==s.comprehensive.sourceSha256)
   result.add('New Comprehensive Rules source differs from sealed policy');
  if(observationState.status==='verified'&&!compatibleFormatMonitoring(p.monitoring,observationState.proof))
   result.add('Official format source fingerprints differ from admitted policy');
 }
 return [...result].sort();
}

export function issuePlan(existing,problems,revision){
 const signature=digest(JSON.stringify(problems));
 const prior=existing?.body??'';
 if(!problems.length&&!existing)return null;
 if(!problems.length&&existing.state==='closed')return null;
 if(prior.includes('<!-- rules-intake-signature: '+signature+' -->')&&
    (!problems.length||existing.state==='open'))return null;
 const body=[
  marker,'<!-- rules-intake-signature: '+signature+' -->','',
  '**Owner: Rules & Format Intelligence engineering lane.** This is automated evidence, not an authorization to publish.',
  '',problems.length?'### Requires review':'### Last check recovered',
  ...(problems.length?problems.map(x=>'- '+x):['No outstanding findings in the protected data snapshot. Keep open until the engineering owner reconciles any outstanding work.']),
  '',git.test(revision??'')?'Protected rules-data revision: `'+revision+'`':'Protected rules-data revision unavailable.',
  '', 'Use the existing versioned registry, official-source validation, cross-surface compatibility tests and protected publication process. Do not activate unknown semantics, alter saved decks, or bypass release checks.',
  '', 'The monitor makes no policy edits or production writes. Unchanged findings do not create another issue or comment.'
 ].join('\n');
 return existing?{method:'PATCH',path:'/issues/'+existing.number,payload:{body,...(problems.length&&existing.state==='closed'?{state:'open'}:{})}}:
  {method:'POST',path:'/issues',payload:{title:'Rules & Format Intelligence: automatic review intake',body,labels:['live-monitor']}};
}

async function main(){
 if(process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!=='refs/heads/main')throw Error('Expected protected main monitor');
 const token=process.env.GH_TOKEN;if(!token)throw Error('Missing workflow token');
 async function api(method,path,payload){
  const response=await fetch('https://api.github.com/repos/'+repo+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','user-agent':'evercraft-rules-intake','content-type':'application/json'},
   body:payload?JSON.stringify(payload):undefined});
  if(!response.ok)throw Error('GitHub API '+method+' returned '+response.status);
  return response.json();
 }
 let revision,problems;
 try{
  const ref=await api('GET','/git/ref/heads/rules-data');revision=ref?.object?.sha;
  if(!git.test(revision??'')||ref.ref!=='refs/heads/rules-data'||ref.object.type!=='commit')throw Error('Invalid protected ref');
  async function file(name,max){
   const item=await api('GET','/contents/'+name+'?ref='+revision);
   if(item?.type!=='file'||item.encoding!=='base64'||!Number.isSafeInteger(item.size)||item.size<=0||item.size>max||
      typeof item.content!=='string'||item.content.length>Math.ceil(max*1.5))throw Error('Invalid protected file');
   const raw=Buffer.from(item.content,'base64');
   if(raw.length!==item.size)throw Error('Invalid protected file length');
   return raw;
  }
  const [ob,sl,st,registryBytes]=await Promise.all([
   file('format-observation.json',512*1024),file('commander/seal.json',64*1024),
   file('status.json',64*1024),file('commander/registry.json',512*1024)]);
  const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
  problems=findings({observation:parse(ob),seal:parse(sl),status:parse(st),registryBytes,now:new Date().toISOString()});
 }catch{problems=['Protected rules-data snapshot could not be read or parsed'];}
 let existing=null;
 // List all states so a previously closed issue is reused, not duplicated.
 for(let page=1;page<=50;page++){
  const items=await api('GET','/issues?state=all&per_page=100&page='+page);
  if(!Array.isArray(items))throw Error('Invalid issue listing');
  for(const i of items)if(!i.pull_request&&typeof i.body==='string'&&i.body.startsWith(marker)){
   if(!existing||i.number<existing.number)existing=i;
  }
  if(items.length<100)break;
  if(page===50)throw Error('Issue scan exceeded safe bound; refusing to create duplicate');
 }
 const plan=issuePlan(existing,problems,revision);
 if(plan){const result=await api(plan.method,plan.path,plan.payload);console.log('Rules intake updated: #'+result.number);}
 else console.log(problems.length?'Existing rules intake unchanged':'Rules intake: no outstanding findings');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
