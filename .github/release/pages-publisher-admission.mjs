// #235: normal publisher admission must run on the exact current protected main.
// No provider write is performed here.
import {admitActionsPublisher} from './pages-source-admission.mjs';
const token=process.env.GH_TOKEN;
if(!token)throw Error('Missing Pages inspection credential');
const api=async path=>{
 const r=await fetch('https://api.github.com/'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Pages admission provider read failed: HTTP '+r.status);
 return await r.json();
};
await admitActionsPublisher({api,repo:process.env.GITHUB_REPOSITORY,sha:process.env.GITHUB_SHA,workflowSha:process.env.GITHUB_WORKFLOW_SHA,enabled:process.env.COORDINATED_PAGES_ENABLED==='true'&&process.env.GITHUB_REF==='refs/heads/main'});
console.log('Exact current-main Actions-mode Pages publisher admission passed');
