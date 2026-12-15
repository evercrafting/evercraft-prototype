// Production verification for one main commit on GitHub Pages (legacy build from main).
import {createHash} from 'node:crypto';
const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN,sha=process.env.SHA;
const site='https://evercrafting.github.io/evercraft-prototype/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const h=b=>createHash('sha256').update(b).digest('hex');
const api=async(path,opt={})=>{
  const r=await fetch('https://api.github.com/'+path,{...opt,headers:{Authorization:'Bearer '+token,
    Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-release-verify'}});
  const t=await r.text(); if(!r.ok)throw Error(path+' '+r.status+' '+t.slice(0,200)); return t?JSON.parse(t):null;
};
const status=(state,d)=>api('repos/'+repo+'/statuses/'+sha,{method:'POST',body:JSON.stringify({state,context:'evercraft/production-verify',description:d.slice(0,140),target_url:process.env.RUN_URL})});
async function main(){
  if(!/^[0-9a-f]{40}$/.test(sha||''))throw Error('bad sha');
  await status('pending','waiting for the Pages build of '+sha.slice(0,12));
  let build=null;
  for(let i=0;i<60;i++){
    const head=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
    const b=await api('repos/'+repo+'/pages/builds?per_page=10');
    build=b.find(x=>x.commit===sha);
    if(build&&build.status==='built')break;
    if(build&&build.status==='errored')throw Error('Pages build errored: '+(build.error?.message||''));
    if(head!==sha&&!build&&i>8){await status('success','superseded by '+head.slice(0,12)+' before its own build');console.log('superseded');return;}
    await sleep(15000);
  }
  if(!build||build.status!=='built')throw Error('no completed Pages build for '+sha);
  console.log('Pages build '+build.url+' '+build.status+' '+build.updated_at);
  const c=await api('repos/'+repo+'/commits/'+sha);
  const changed=(c.files||[]).filter(f=>!/^(\.|tests\/|_)/.test(f.filename)).slice(0,40);
  const want=new Map();
  for(const p of ['index.html','app.js','sw.js','manifest.webmanifest','styles.css'])want.set(p,'present');
  for(const f of changed)want.set(f.filename,f.status==='removed'?'removed':'present');
  const results=[];
  for(const [path,kind] of want){
    let ok=false,detail='';
    for(let i=0;i<40&&!ok;i++){
      const live=await fetch(site+path.split('/').map(encodeURIComponent).join('/')+'?verify='+sha+'-'+i,{headers:{'Cache-Control':'no-cache'}});
      if(kind==='removed'){ok=live.status===404;detail='HTTP '+live.status;}
      else{
        const blob=await fetch('https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path);
        const a=Buffer.from(await live.arrayBuffer()),b=Buffer.from(await blob.arrayBuffer());
        ok=live.status===200&&blob.status===200&&h(a)===h(b);detail='HTTP '+live.status+' sha256 '+h(a).slice(0,12)+(ok?' = ':' != ')+h(b).slice(0,12);
      }
      if(!ok)await sleep(15000);
    }
    results.push((ok?'PASS ':'FAIL ')+kind.padEnd(8)+path+'  '+detail);
  }
  console.log('## Production verification for '+sha+'\n~~~text\n'+results.join('\n')+'\n~~~');
  const bad=results.filter(r=>r.startsWith('FAIL'));
  if(bad.length){
    await status('failure',bad.length+' live file(s) do not match '+sha.slice(0,12));
    await api('repos/'+repo+'/issues',{method:'POST',body:JSON.stringify({title:'Production verification failed for '+sha.slice(0,12),
      body:'The live build does not serve '+sha+'.\n\n'+results.join('\n')+'\n\nRollback: any authorized worker runs .github/release/rollback.sh '+sha+' (revert PR through the same release gate).\nRun: '+process.env.RUN_URL})});
    process.exit(1);
  }
  await status('success','live build serves '+sha.slice(0,12)+' ('+results.length+' files verified)');
}
main().catch(async e=>{console.error(e.message);try{await status('error',e.message);}catch{}process.exit(1);});
