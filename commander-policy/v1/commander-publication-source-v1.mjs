// Reads the existing protected public rules-data ref. A moving ref is not
// the activation pointer: resolve the last seal-changing immutable commit,
// verify its bytes by Git blob identity, and independently check the
// protected publisher's successful protected workflow run.
import {bindCommanderPublication} from './commander-publication-binding-v1.mjs';
import {inspectFormatMonitoring,compatibleFormatMonitoring} from './format-monitoring-v1.mjs';

const repo='evercrafting/evercraft-prototype';
const api='https://api.github.com/repos/'+repo;
const raw='https://raw.githubusercontent.com/'+repo;
const git=/^[a-f0-9]{40}$/;
const sha=/^[a-f0-9]{64}$/;
const paths=Object.freeze({
 seal:['commander/seal.json',64*1024],
 commander:['commander/registry.json',512*1024],
 comprehensive:['commander/comprehensive.json',5*1024*1024],
});
const validRevision=x=>typeof x==='string'&&git.test(x);
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const digest=async(algorithm,bytes)=>Array.from(new Uint8Array(await crypto.subtle.digest(algorithm,bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const unavailable=reason=>({status:'unavailable',reason,reader:null,policy:null,canApplyCurrent:false});
const parse=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
function need(ok,reason){if(!ok)throw new Error(reason);}
async function gitBlob(bytes){
 const prefix=new TextEncoder().encode('blob '+bytes.length+'\0');
 const object=new Uint8Array(prefix.length+bytes.length);
 object.set(prefix);object.set(bytes,prefix.length);
 return digest('SHA-1',object);
}
function indexTree(document){
 need(document?.truncated===false&&Array.isArray(document.tree),'incomplete-protected-tree');
 const rows=document.tree.filter(x=>x?.path==='commander'||typeof x?.path==='string'&&x.path.startsWith('commander/'));
 if(!rows.length)return null;
 const root=rows.find(x=>x.path==='commander');
 need(rows.length===4&&root?.type==='tree'&&root.mode==='040000'&&validRevision(root.sha),'invalid-commander-subtree');
 const files={};
 for(const [key,[path]] of Object.entries(paths)){
  const matches=rows.filter(x=>x.path===path);
  const f=matches[0];
  need(matches.length===1&&f?.type==='blob'&&f.mode==='100644'&&validRevision(f.sha),'invalid-commander-subtree');
  files[key]=f.sha;
 }
 const rootFiles={};
 for(const [key,path] of [['observation','format-observation.json'],['status','status.json']]){
  const matches=document.tree.filter(row=>row.path===path);const f=matches[0];
  need(matches.length===1&&f?.type==='blob'&&f.mode==='100644'&&validRevision(f.sha),'missing-root-rules-receipt');
  rootFiles[key]=f.sha;
 }
 return {sha:root.sha,files,rootFiles};
}
// An approved manifest push can publish immediately. Scheduled refresh and
// explicit dispatch use the same protected release job and validation.
export function isCommanderPublisherRun(run, proof) {
 return Boolean(run && proof && String(run.id)===proof.producerRunId &&
   run.repository?.full_name===repo && run.head_repository?.full_name===repo &&
   run.path==='.github/workflows/rules-sync.yml' && run.head_branch==='main' &&
   ['schedule','workflow_dispatch','push'].includes(run.event) &&
   run.status==='completed' && run.conclusion==='success' &&
   validRevision(proof.producerRevision) && run.head_sha===proof.producerRevision);
}
export async function resolvePublishedCommanderSource({fetcher=globalThis.fetch,now,signal}={}){
 if(typeof fetcher!=='function'||!instant(now))throw new TypeError('Expected a fetch implementation and current clock');
 // A short bounded request lifetime, no credentials, redirects, arbitrary host
 // or cache as a source of publication authority.
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),12000);
 const forward=()=>controller.abort();
 if(signal?.aborted)controller.abort();
 signal?.addEventListener('abort',forward,{once:true});
 const request=async(url,max,accept='application/json')=>{
  const response=await fetcher(url,{cache:'no-store',credentials:'omit',redirect:'error',headers:{Accept:accept},signal:controller.signal});
  need(response?.ok,'protected-source-unavailable');
  const length=Number(response.headers?.get?.('content-length')??0);
  need(!Number.isFinite(length)||length<=max,'oversized-protected-source');
  // Respect the bound even when a response omits or lies about Content-Length.
  let bytes;
  if(response.body?.getReader){
   const reader=response.body.getReader(),chunks=[];
   let count=0;
   try{
    while(true){
     const {done,value}=await reader.read();
     if(done)break;
     count+=value.byteLength;
     if(count>max){await reader.cancel();throw new Error('oversized-protected-source');}
     chunks.push(value);
    }
   }finally{reader.releaseLock();}
   bytes=new Uint8Array(count);
   let offset=0;
   for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  }else bytes=new Uint8Array(await response.arrayBuffer());
  need(bytes.length>0&&bytes.length<=max,'oversized-protected-source');
  return bytes;
 };
 const json=async path=>parse(await request(api+path,512*1024));
 const treeAt=async revision=>{
  const commit=await json('/git/commits/'+revision);
  need(commit?.sha===revision&&validRevision(commit.tree?.sha),'invalid-publication-history');
  return indexTree(await json('/git/trees/'+commit.tree.sha+'?recursive=1'));
 };
 try{
  const ref=await json('/git/ref/heads/rules-data');
  const tip=ref?.object?.sha;
  need(ref?.ref==='refs/heads/rules-data'&&ref.object.type==='commit'&&validRevision(tip),'invalid-protected-ref');
  const current=await treeAt(tip);
  if(!current)return unavailable('no-commander-publication');
  const history=await json('/commits?sha='+tip+'&path=commander%2Fseal.json&per_page=1');
  const origin=Array.isArray(history)&&history.length===1?history[0]:null;
  need(validRevision(origin?.sha)&&origin.parents?.length===1&&validRevision(origin.parents[0].sha),'invalid-publication-history');
  const publicationRevision=origin.sha;
  const tree=publicationRevision===tip?current:await treeAt(publicationRevision);
  need(tree?.sha===current.sha&&Object.keys(paths).every(key=>tree.files[key]===current.files[key]),'changed-commander-publication');
  const data=Object.fromEntries(await Promise.all(Object.entries(paths).map(async([key,[path,limit]])=>{
   const bytes=await request(raw+'/'+publicationRevision+'/'+path,limit,'application/octet-stream');
   need(await gitBlob(bytes)===tree.files[key],'publication-git-blob-mismatch');
   return [key,bytes];
  })));
  const seal=parse(data.seal);
  const proof=seal?.proof;
  need(seal?.schemaVersion===1&&proof?.predecessor===origin.parents[0].sha&&validRevision(proof.producerRevision)&&
       typeof proof.producerRunId==='string'&&/^\d+$/.test(proof.producerRunId)&&sha.test(seal.status?.commander?.artifactSha256??'')&&
       sha.test(seal.status?.comprehensive?.artifactSha256??''),'invalid-publisher-seal');
  // A later ordinary protected CR/observer refresh may retain the exact
  // Commander seal. Verify its root receipts independently so a newly
  // observed rule change cannot keep producing a falsely current verdict.
  const receipts=Object.fromEntries(await Promise.all([
   ['observation','format-observation.json',512*1024],['status','status.json',64*1024]
  ].map(async([key,path,limit])=>{
   const bytes=await request(raw+'/'+tip+'/'+path,limit,'application/octet-stream');
   need(await gitBlob(bytes)===current.rootFiles[key],'publication-git-blob-mismatch');
   return [key,parse(bytes)];
  })));
  const registry=parse(data.commander);
  const accepted=registry.sources.filter(s=>s.kind==='format-announcement').map(s=>s.url).sort();
  need(Array.isArray(proof.monitoring?.acceptedAnnouncements)&&JSON.stringify(accepted)===JSON.stringify(proof.monitoring.acceptedAnnouncements),
   'invalid-monitoring-proof');
  const monitor=inspectFormatMonitoring(receipts.observation,accepted,now);
  need(monitor.status!=='pending-review','official-policy-review-pending');
  need(monitor.status==='verified','official-monitoring-unavailable');
  need(compatibleFormatMonitoring(proof.monitoring,monitor.proof),'official-policy-review-pending');
  const currentCR=receipts.status,checked=Date.parse(currentCR.checkedAt);
  need(sha.test(currentCR.artifactSha256??'')&&Number.isFinite(checked)&&checked<=Date.parse(now)&&Date.parse(now)-checked<=24*60*60*1000,
   'official-monitoring-unavailable');
  need(currentCR.sha256===seal.status.comprehensive.sourceSha256&&currentCR.effective===seal.status.comprehensive.effectiveLabel,
   'comprehensive-rules-review-pending');
  const run=await json('/actions/runs/'+proof.producerRunId);
  const commitAt=Date.parse(origin.commit?.committer?.date);
  const start=Date.parse(run.run_started_at),end=Date.parse(run.updated_at),published=Date.parse(seal.status.publishedAt),clock=Date.parse(now);
  need(isCommanderPublisherRun(run,proof)&&
       [commitAt,start,end,published,clock].every(Number.isFinite)&&start<=published&&published<=commitAt+999&&commitAt<=end&&end<=clock,
       'unverified-scheduled-publisher-run');
  return {status:'verified-source',reason:null,tip,consumerProof:proof.consumers,
   trustedPointer:{publicationRevision,producerRevision:run.head_sha,producerRunId:String(run.id),sealSha256:await digest('SHA-256',data.seal)},
   payload:{publicationRevision,...data}};
 }catch(error){
  const message=error?.message;
  const known=new Set(['incomplete-protected-tree','invalid-commander-subtree','protected-source-unavailable','oversized-protected-source',
   'invalid-protected-ref','invalid-publication-history','changed-commander-publication','publication-git-blob-mismatch',
   'invalid-publisher-seal','unverified-scheduled-publisher-run','missing-root-rules-receipt','invalid-monitoring-proof',
   'official-policy-review-pending','official-monitoring-unavailable','comprehensive-rules-review-pending']);
  return unavailable(known.has(message)?message:'protected-source-unavailable');
 }finally{
  clearTimeout(timer);signal?.removeEventListener('abort',forward);
 }
}

/** Existing protected boot contract remains the only route to a live reader. */
export async function loadPublishedCommanderPolicy({surface,consumerRevision,now,maxAgeMs,fetcher,signal}={}){
 const source=await resolvePublishedCommanderSource({fetcher,now,signal});
 if(source.status!=='verified-source'||!source.trustedPointer||!source.payload)return unavailable(source.reason??'protected-source-unavailable');
 return bindCommanderPublication({trustedPointer:source.trustedPointer,payload:source.payload,surface,consumerRevision,now,maxAgeMs});
}
