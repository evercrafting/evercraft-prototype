// #235: distinguish legacy branch publication from coordinated Actions.
// Read-only: never change source mode, CNAME, DNS, permissions or deploy.
const PUBLIC='evercrafting/evercraft-prototype';
const SHA=/^[a-f0-9]{40}$/;
const requireThat=(v,why)=>{if(!v)throw Error(why)};
export async function pagesSource({api,repo}){
 requireThat(repo===PUBLIC,'unexpected Pages repository');
 const site=await api('repos/'+repo+'/pages');
 requireThat(site?.build_type==='legacy'||site?.build_type==='workflow','unverified Pages source mode');
 if(site.build_type==='legacy')requireThat(site.source?.branch==='main'&&site.source?.path==='/','unexpected legacy Pages source');
 return site.build_type;
}
// In the regular workflow, the release is always the exact current main
// commit. Never reuse this for emergency restoration of older artifact bytes;
// such a workflow has its own artifact-bound recovery receipt.
export async function admitActionsPublisher({api,repo,sha,workflowSha,enabled}){
 requireThat(enabled===true,'coordinated Pages publisher is disabled');
 requireThat(SHA.test(sha||'')&&sha===workflowSha,'workflow revision does not match candidate');
 requireThat(await pagesSource({api,repo})==='workflow','Pages still uses legacy branch publication');
 const current=await api('repos/'+repo+'/git/ref/heads/main');
 requireThat(current?.object?.sha===sha,'superseded Pages publication candidate');
 return {sha,mode:'workflow'};
}
export async function readProviderAcceptance({api,repo,sha,mode}){
 requireThat(SHA.test(sha||'')&&['legacy','workflow'].includes(mode),'invalid provider readback input');
 requireThat(await pagesSource({api,repo})===mode,'Pages source mode changed');
 const head=await api('repos/'+repo+'/git/ref/heads/main');
 requireThat(head?.object?.sha===sha,'Pages candidate superseded');
 if(mode==='legacy'){
  const builds=await api('repos/'+repo+'/pages/builds?per_page=10');
  return Array.isArray(builds)&&builds.find(x=>x.status==='built')?.commit===sha;
 }
 const deployment=await api('repos/'+repo+'/pages/deployments/'+sha);
 // Provider status is necessary, not sufficient. Exact ordinary asset
 // readback on both origins must also pass WHILE the publisher lease is held.
 return deployment?.status==='succeed';
}
