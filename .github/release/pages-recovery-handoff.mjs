// #235: one-time public Pages child admission under the same durable PRIVATE
// recovery holder. Public data only: exact immutable public artifact pins and
// opaque job/lease identifiers. Never carries account, schema contents or secrets.
// Parent dispatches via repository_dispatch (existing Contents write), not broad Actions access.
// A timeout/failed child is ambiguous: retain the recovery holder, never retry blindly.
import {randomUUID} from 'node:crypto';
import {COORDINATOR} from './deployment-lease-cli.mjs';
import {validateState} from './deployment-lease.mjs';
const SHA=/^[a-f0-9]{40}$/,HASH=/^[a-f0-9]{64}$/,ID=/^[1-9][0-9]*$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const EVENT='evercraft-recover-pages-v1',REQUEST_PATH='release/pages-recovery-request.json';
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const match=(regexp,v)=>typeof v==='string'&&regexp.test(v);
const exact=(v,fields)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===fields.slice().sort().join(',');
function pins(p){
 need(exact(p,['current','target','setId','releaseId','assetId','archive','index','worker','tar'])&&match(SHA,p.current)&&match(SHA,p.target)&&p.current!==p.target&&[p.setId,p.archive,p.index,p.worker,p.tar].every(v=>match(HASH,v))&&match(ID,p.releaseId)&&match(ID,p.assetId),'invalid exact public restore pins');
 return p;
}
function session(s,lease){
 const h=validateState(s).holder;
 need(s.frozen&&h?.kind==='recovery'&&lease?.kind==='recovery'&&h.id===lease.id&&h.fence===lease.fence,'not the active frozen recovery holder');
}
export function validateRequest(value){
 need(exact(value,['version','request'])&&value.version===1,'malformed request envelope');
 const r=value.request;
 if(r===null)return value;
 need(exact(r,['id','holder','fence','parent','pins','phase','child','receipt'])&&match(UUID,r.id)&&match(UUID,r.holder)&&Number.isSafeInteger(r.fence)&&r.fence>0&&match(ID,r.parent)&&['requested','claimed','verified'].includes(r.phase),'invalid handoff request');
 pins(r.pins);
 need((r.phase==='requested'&&r.child===null&&r.receipt===null)||(r.phase==='claimed'&&match(ID,r.child)&&r.receipt===null)||(r.phase==='verified'&&match(ID,r.child)&&match(HASH,r.receipt)),'invalid handoff phase');
 return value;
}
export const initialRequest=()=>({version:1,request:null});
// Atomic store reads both files at one ref and CAS writes ONLY request file.
export function createHandoff(store){
 async function read(lease){
  const s=await store.read();
  need(SHA.test(s?.revision),'invalid handoff revision');
  session(s.state,lease);validateRequest(s.request);return s;
 }
 function matches(r,lease,id){return r&&r.holder===lease.id&&r.fence===lease.fence&&r.id===id;}
 async function change(before,request,lease){
  const after=await store.compareAndSwap(before.revision,{version:1,request});
  session(after.state,lease);validateRequest(after.request);
  need(after.revision!==before.revision&&JSON.stringify(after.request.request)===JSON.stringify(request),'unverified handoff write');
  return request;
 }
 return {
  async request(lease,parent,artifact){
   need(match(ID,parent),'invalid protected parent run id');pins(artifact);
   const before=await read(lease),old=before.request.request;
   // A previous-fence request may be replaced ONLY by an exactly acquired
   // new recovery holder. A duplicate/same-fence request is never overwritten.
   need(!old||old.fence<lease.fence,'handoff already exists for this recovery fence');
   return change(before,{id:randomUUID(),holder:lease.id,fence:lease.fence,parent,pins:artifact,phase:'requested',child:null,receipt:null},lease);
  },
  async assertRequested(lease,id){
   const before=await read(lease),r=before.request.request;
   need(matches(r,lease,id)&&r.phase==='requested','handoff unavailable or already claimed');
   return r;
  },
  async claim(lease,id,child){
   need(match(ID,child),'invalid protected child run id');
   const before=await read(lease),r=before.request.request;
   need(matches(r,lease,id)&&r.phase==='requested','handoff unavailable or already claimed');
   return change(before,{...r,phase:'claimed',child},lease);
  },
  async assertClaim(lease,id,child){
   const before=await read(lease),r=before.request.request;
   need(matches(r,lease,id)&&r.phase==='claimed'&&r.child===child,'lost or wrong recovery child claim');
   return r;
  },
  async complete(lease,id,child,receipt){
   need(match(HASH,receipt),'invalid exact verification receipt digest');
   const before=await read(lease),r=before.request.request;
   need(matches(r,lease,id)&&r.phase==='claimed'&&r.child===child,'wrong recovery child/claim');
   return change(before,{...r,phase:'verified',receipt},lease);
  },
  async verified(lease,id){
   const before=await read(lease),r=before.request.request;
   need(matches(r,lease,id)&&r.phase==='verified','Pages recovery not verified; holder stays frozen');
   return r;
  }
 };
}
export function githubHandoffStore(api){
 const root='repos/'+COORDINATOR.repository, ref=root+'/git/ref/heads/'+COORDINATOR.branch,update=root+'/git/refs/heads/'+COORDINATOR.branch;
 const post=(url,body)=>api(url,{method:'POST',body:JSON.stringify(body)});
 async function file(path,sha){
  const f=await api(root+'/contents/'+path+'?ref='+sha);
  need(f?.type==='file'&&f.encoding==='base64'&&typeof f.content==='string','missing protected handoff file');
  return JSON.parse(Buffer.from(f.content,'base64').toString('utf8'));
 }
 async function read(){
  const revision=(await api(ref))?.object?.sha;
  need(SHA.test(revision),'invalid coordinator ref');
  const [state,request]=await Promise.all([file(COORDINATOR.path,revision),file(REQUEST_PATH,revision)]);
  return {revision,state:validateState(state),request:validateRequest(request)};
 }
 return {read,async compareAndSwap(revision,request){
  validateRequest(request);
  need((await read()).revision===revision,'stale handoff ref');
  const base=await api(root+'/git/commits/'+revision);
  need(base?.sha===revision&&SHA.test(base?.tree?.sha),'invalid coordinator commit');
  const tree=await post(root+'/git/trees',{base_tree:base.tree.sha,tree:[{path:REQUEST_PATH,mode:'100644',type:'blob',content:JSON.stringify(request)+'\n'}]});
  need(SHA.test(tree?.sha),'invalid handoff tree');
  const commit=await post(root+'/git/commits',{message:'Record one-time Pages recovery handoff',tree:tree.sha,parents:[revision]});
  need(SHA.test(commit?.sha),'invalid handoff commit');
  const result=await api(update,{method:'PATCH',body:JSON.stringify({sha:commit.sha,force:false})});
  need(result?.object?.sha===commit.sha,'unverified handoff ref update');
  const current=await read();need(current.revision===commit.sha,'handoff changed before verification');
  return current;
 }};
}
// No repeat request on timeout. Child validates the protected durable request,
// identity, exact artifacts and lease; the event payload never provides pins.
export async function dispatchPagesChild({handoff,lease,id,fetchImpl=fetch,token}){
 const request=await handoff.assertRequested(lease,id);
 validateRequest({version:1,request});
 need(request.phase==='requested'&&typeof token==='string'&&token.length>0,'invalid protected dispatch');
 const r=await fetchImpl('https://api.github.com/repos/'+COORDINATOR.repository+'/dispatches',{
  method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},body:JSON.stringify({event_type:EVENT,client_payload:{id:request.id,fence:request.fence}}),signal:AbortSignal.timeout(20000)
 });
 need(r.status===204,'Pages dispatch not acknowledged; retain holder');
}
