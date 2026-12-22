// Read-only fixed-origin candidate acquisition. The staged subtree is not
// a publication: the ordinary Commander loader ignores it completely.
import {isCommanderPublisherRun,resolvePublishedCommanderSource} from './commander-publication-source-v1.mjs';
const repo='evercrafting/evercraft-prototype',api='https://api.github.com/repos/'+repo,raw='https://raw.githubusercontent.com/'+repo;
const git=/^[a-f0-9]{40}$/,sha=/^[a-f0-9]{64}$/;
const need=(ok,why)=>{if(!ok)throw new Error(why)};
const hex=async(algo,b)=>Array.from(new Uint8Array(await crypto.subtle.digest(algo,b)),x=>x.toString(16).padStart(2,'0')).join('');
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const files=Object.freeze({'candidate-receipt.json':65536,'registry.json':524288,'comprehensive.json':5242880,'successor-anchor.json':65536,'exact-oracle-identities.json':65536});
async function blob(b){const p=new TextEncoder().encode('blob '+b.length+'\0'),v=new Uint8Array(p.length+b.length);v.set(p);v.set(b,p.length);return hex('SHA-1',v)}
export async function readStagedCommanderCandidate({fetcher=globalThis.fetch,now=new Date().toISOString(),signal,allowActive=false}={}){
 need(Number.isFinite(Date.parse(now))&&typeof fetcher==='function','Invalid read context');
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000),abort=()=>ctl.abort();
 if(signal?.aborted)ctl.abort();signal?.addEventListener('abort',abort,{once:true});
 const req=async(url,max,accept='application/json')=>{
  const response=await fetcher(url,{cache:'no-store',credentials:'omit',redirect:'manual',signal:ctl.signal,headers:{Accept:accept,'User-Agent':'EverCraft-Commander-Candidate/1.0'}});
  need(response?.ok&&!response.redirected,'Candidate source unavailable');
  const reader=response.body?.getReader();
  let chunks=[],size=0;
  need(reader,'Expected bounded stream');
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;need(size<=max,'Candidate source exceeds bound');chunks.push(value);}}
  finally{try{await reader.cancel()}catch{}reader.releaseLock()}
  need(size>0,'Missing candidate source');
  const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length;}return bytes;
 };
 const json=async p=>parse(await req(api+p,524288));
 const ref=async()=>{const r=await json('/git/ref/heads/rules-data');need(r?.ref==='refs/heads/rules-data'&&r.object?.type==='commit'&&git.test(r.object.sha),'Invalid generated ref');return r.object.sha;};
 const tree=async rev=>{const commit=await json('/git/commits/'+rev);need(commit.sha===rev&&git.test(commit.tree?.sha),'Invalid candidate commit');const t=await json('/git/trees/'+commit.tree.sha+'?recursive=1');need(t.truncated===false&&Array.isArray(t.tree),'Incomplete candidate tree');return t.tree;};
 const exact=(t,path,type='blob')=>{const rows=t.filter(x=>x.path===path);need(rows.length===1&&rows[0].type===type&&rows[0].mode===(type==='blob'?'100644':'040000')&&git.test(rows[0].sha),'Incorrect immutable candidate path');return rows[0].sha;};
 const rawFile=async(rev,t,path,max)=>{const bytes=await req(raw+'/'+rev+'/'+path,max,'application/octet-stream');need(await blob(bytes)===exact(t,path),'Candidate Git blob mismatch');return bytes;};
 try{
  const tip=await ref(),current=await tree(tip);
  const root=current.find(x=>x.path==='commander-candidate');
  let active=null,origin;
  if(!root){
   if(!allowActive)return null;
   const publishedSeal=await rawFile(tip,current,'commander/seal.json',65536),peek=parse(publishedSeal);
   if(!peek.proof?.successorReference)return null;
   // Authenticate the actual current protected seal and source independently
   // before using its immutable staged-candidate pointer.
   const verified=await resolvePublishedCommanderSource({fetcher,now,signal:ctl.signal});
   need(verified.status==='verified-source'&&verified.tip===tip&&await hex('SHA-256',verified.payload.seal)===await hex('SHA-256',publishedSeal),'Active successor is not independently verified');
   active=peek;
   need(git.test(active.proof.candidateOrigin)&&sha.test(active.proof.candidateReceiptSha256),'Active successor has no immutable candidate provenance');
   origin=await json('/commits/'+active.proof.candidateOrigin);
   need(origin.sha===active.proof.candidateOrigin,'Wrong active candidate origin');
  }else{
   const history=await json('/commits?sha='+tip+'&path=commander-candidate%2Fcandidate-receipt.json&per_page=1');
   need(Array.isArray(history)&&history.length===1,'Missing candidate origin');origin=history[0];
  }
  const names=Object.keys(files);
  need(git.test(origin?.sha)&&origin.parents?.length===1&&git.test(origin.parents[0].sha),'Invalid candidate origin');
  const source=origin.sha===tip?current:await tree(origin.sha);
  need(source.filter(x=>x.path==='commander-candidate'||x.path.startsWith('commander-candidate/')).length===names.length+1,'Unexpected candidate subtree shape');
  if(!active)need(exact(source,'commander-candidate','tree')===exact(current,'commander-candidate','tree'),'Candidate changed without receipt');
  const payload=Object.fromEntries(await Promise.all(names.map(async n=>[n,await rawFile(origin.sha,source,'commander-candidate/'+n,files[n])])));
  const receipt=parse(payload['candidate-receipt.json']);
  need(receipt.schemaVersion===1&&receipt.kind==='candidate-not-admitted'&&receipt.predecessor===origin.parents[0].sha&&git.test(receipt.producerRevision)&&/^\d+$/.test(receipt.producerRunId),'Invalid candidate provenance');
  const run=await json('/actions/runs/'+receipt.producerRunId);
  const a=Date.parse(receipt.stagedAt),commit=Date.parse(origin.commit?.committer?.date),start=Date.parse(run.run_started_at),end=Date.parse(run.updated_at),clock=Date.parse(now);
  need(isCommanderPublisherRun(run,receipt)&&run.event==='schedule'&&[a,commit,start,end,clock].every(Number.isFinite)&&start<=a&&a<=commit+999&&commit<=end&&end<=clock&&(active||clock-a<=86400000),'Candidate producer is not a fresh successful protected schedule');
  for(const [name,key] of [['registry.json','registrySha256'],['comprehensive.json','comprehensiveSha256'],['successor-anchor.json','successorAnchorSha256'],['exact-oracle-identities.json','identitiesSha256']])
   need(sha.test(receipt[key]??'')&&await hex('SHA-256',payload[name])===receipt[key],'Candidate digest mismatch');
  // Anchor the candidate against the unchanged active immutable policy at
  // both staging origin and current tip. A newer publication wins.
  const paths=['commander/registry.json','commander/seal.json','commander/comprehensive.json'];
  if(active){
   need(active.status.commander.artifactSha256===receipt.registrySha256&&active.status.comprehensive.artifactSha256===receipt.comprehensiveSha256&&
    active.proof.candidateReceiptSha256===await hex('SHA-256',payload['candidate-receipt.json']),'Active successor differs from original staged bytes');
  }else for(const path of paths)need(exact(current,path)===exact(source,path),'Active policy changed after candidate was staged');
  const priorRef=active?origin.sha:tip,priorTree=active?source:current;
  const [priorBytes,sealBytes,priorCr]=await Promise.all(paths.map((p,i)=>rawFile(priorRef,priorTree,p,[524288,65536,5242880][i])));
  const seal=parse(sealBytes);
  need(await hex('SHA-256',priorBytes)===receipt.baselineSha256&&await hex('SHA-256',sealBytes)===receipt.previousSealSha256&&await hex('SHA-256',priorCr)===receipt.comprehensiveSha256&&seal.status.commander.artifactSha256===receipt.baselineSha256&&seal.status.comprehensive.artifactSha256===receipt.comprehensiveSha256,'Staged candidate no longer binds active predecessor');
  need(await ref()===tip,'Generated ref changed during staged candidate read');
  return {originRevision:origin.sha,tip,active:!!active,activeQuarantined:active?.proof?.verificationKind==='quarantined-successor-policy',activeConsumerRevisions:active?{pages:active.proof.consumers.pages.revision,hosted:active.proof.consumers.hosted.revision}:null,stagedAt:receipt.stagedAt,priorBytes,candidateBytes:payload['registry.json'],receiptBytes:payload['candidate-receipt.json'],comprehensiveBytes:payload['comprehensive.json'],anchorBytes:payload['successor-anchor.json'],identityBytes:payload['exact-oracle-identities.json']};
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
