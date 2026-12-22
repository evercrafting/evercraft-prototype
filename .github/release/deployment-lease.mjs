// #235: shared deployment coordinator. Provider operations must be fenced by
// this single durable ref; this module never deploys or touches customer data.
import {randomUUID} from 'node:crypto';
const SHA=/^[a-f0-9]{40}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const TYPES=['normal','recovery'];
const keys=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===ks.slice().sort().join(',');
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
export function validateState(s){
 need(keys(s,['version','fence','frozen','holder'])&&s.version===1&&Number.isSafeInteger(s.fence)&&s.fence>=0&&typeof s.frozen==='boolean','invalid coordinator state');
 if(s.holder!==null){
  const h=s.holder;
  need(keys(h,['id','kind','fence'])&&UUID.test(h.id)&&TYPES.includes(h.kind)&&h.fence===s.fence&&s.fence>0,'invalid coordinator holder');
  need(h.kind==='recovery'?s.frozen:!s.frozen,'invalid coordinator admission');
 }
 return s;
}
export const initialState=()=>({version:1,fence:0,frozen:true,holder:null});
function readSnapshot(r){
 need(r&&SHA.test(r.revision),'missing coordinator revision');
 validateState(r.state);return r;
}
export function createDeploymentLease(store){
 const read=async()=>readSnapshot(await store.read());
 async function change(r,state){
  validateState(state);
  // No retry on uncertain acknowledgement: the holder must remain in place
  // until inspected, rather than risk an overlapping provider mutation.
  const updated=readSnapshot(await store.compareAndSwap(r.revision,state));
  need(updated.revision!==r.revision&&JSON.stringify(updated.state)===JSON.stringify(state),'coordinator write not verified');
  return updated;
 }
 async function assertLease(lease){
  const r=await read(),h=r.state.holder;
  need(h&&lease&&h.id===lease.id&&h.fence===lease.fence&&h.kind===lease.kind,'lost or stale deployment lease');
  return r;
 }
 return {
  async acquire(kind){
   need(TYPES.includes(kind),'invalid lease kind');
   const r=await read(),s=r.state;
   need(!s.holder,'deployment already in progress');
   need(kind==='recovery'||!s.frozen,'promotions frozen');
   const lease={id:randomUUID(),kind,fence:s.fence+1};
   await change(r,{version:1,fence:lease.fence,frozen:kind==='recovery',holder:lease});
   await assertLease(lease);return lease;
  },
  assertLease,
  async release(lease){
   const r=await assertLease(lease);
   await change(r,{...r.state,holder:null});
   // Recovery acquisition froze promotion atomically. Releasing the holder
   // does NOT lift the freeze. A separate reviewed resumption is required.
  },
  async freezePromotions(lease){
   const r=await assertLease(lease);
   need(lease.kind==='recovery'&&r.state.frozen,'recovery must already own frozen lease');
  }
 };
}
// GitHub REST adapter. A dedicated protected coordinator ref must be provisioned
// once. Normal and recovery jobs in BOTH repos use the same exact ref and path.
// Callers supply authenticated API function which throws on non-2xx.
// Non-force fast-forward of a single-parent commit is the compare-and-swap:
// only one child of the observed head can win. Never rebase/retry a stale write.
export function githubLeaseStore({api,repository,branch,path='release/lease.json'}){
 need(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)&&/^[A-Za-z0-9._/-]+$/.test(branch)&&!branch.includes('..')&&/^[A-Za-z0-9._/-]+$/.test(path)&&!path.includes('..'),'invalid coordinator scope');
 const root='repos/'+repository,ref=root+'/git/ref/heads/'+branch,update=root+'/git/refs/heads/'+branch;
 const statePath=root+'/contents/'+path;
 async function at(revision){
  need(SHA.test(revision),'invalid coordinator revision');
  const f=await api(statePath+'?ref='+revision);
  need(f?.type==='file'&&f.encoding==='base64'&&typeof f.content==='string','missing coordinator state');
  return {revision,state:validateState(JSON.parse(Buffer.from(f.content,'base64').toString('utf8')))};
 }
 async function read(){return at((await api(ref))?.object?.sha)}
 const post=(url,body)=>api(url,{method:'POST',body:JSON.stringify(body)});
 return {read,async compareAndSwap(revision,state){
  validateState(state);
  need((await read()).revision===revision,'stale coordinator revision');
  const base=await api(root+'/git/commits/'+revision);
  need(base?.sha===revision&&SHA.test(base?.tree?.sha),'invalid coordinator commit');
  const tree=await post(root+'/git/trees',{base_tree:base.tree.sha,tree:[{path,mode:'100644',type:'blob',content:JSON.stringify(state)+'\n'}]});
  need(SHA.test(tree?.sha),'invalid coordinator tree');
  const commit=await post(root+'/git/commits',{message:'Advance deployment coordinator fence '+state.fence,tree:tree.sha,parents:[revision]});
  need(SHA.test(commit?.sha),'invalid coordinator commit result');
  const result=await api(update,{method:'PATCH',body:JSON.stringify({sha:commit.sha,force:false})});
  need(result?.object?.sha===commit.sha,'unverified coordinator ref update');
  const current=await read();
  need(current.revision===commit.sha,'coordinator changed before verification');
  return current;
 }};
}
