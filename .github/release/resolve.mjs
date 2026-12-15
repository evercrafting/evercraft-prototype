// Resolves the PR (from a dispatch input or the trigger's head SHA), its head and current main.
// No PR code runs here. The tests job builds the merge with main itself.
import {appendFileSync} from 'node:fs';
const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN;
const api=async p=>{const r=await fetch('https://api.github.com/'+p,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'evercraft-release-gate'}});if(!r.ok)throw Error(p+' '+r.status);return r.json();};
const out=(k,v)=>appendFileSync(process.env.GITHUB_OUTPUT,k+'='+v+'\n');
let pr=Number(process.env.PR||0);
if(!pr){
  const sha=process.env.WR_SHA||'';
  if(!/^[0-9a-f]{40}$/.test(sha)||process.env.WR_REPO!==repo){console.log('trigger is not a same-repository PR head; nothing to do');out('pr','');process.exit(0);}
  const prs=(await api('repos/'+repo+'/commits/'+sha+'/pulls').catch(e=>{console.log('lookup: '+e.message);return [];})).filter(p=>p.state==='open'&&p.base.ref==='main'&&p.head.sha===sha&&p.head.repo?.full_name===repo);
  if(!prs.length){console.log('no open PR to main has head '+sha+'; nothing to do');out('pr','');process.exit(0);}
  pr=prs[0].number;
}
if(!Number.isSafeInteger(pr)||pr<=0)throw Error('bad PR');
const p=await api('repos/'+repo+'/pulls/'+pr);
if(p.head.repo?.full_name!==repo)throw Error('head must be a branch of this repository');
if(p.state!=='open'||p.base.ref!=='main'){console.log('PR #'+pr+' is not an open PR to main; nothing to do');out('pr','');process.exit(0);}
const main=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
const behind=(await api('repos/'+repo+'/compare/'+main+'...'+p.head.sha)).behind_by;
out('pr',String(pr));out('head',p.head.sha);out('main',main);out('behind',String(behind));
console.log('PR #'+pr+' head '+p.head.sha+' main '+main);
