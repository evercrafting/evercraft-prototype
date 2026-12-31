// Trusted Git-object reconciliation of generated shell metadata only.
// Never check out or execute candidate code. Any remaining source conflict,
// unsupported manifest/control syntax, or missing object fails closed.
// The caller may update only an already opted-in same-repo PR head and must
// rerun every exact-head release check before approval/merge.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const SHA=/^[a-f0-9]{40}$/;
const APP=/app\.js\?v=5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?/g;
const VERSION=/^ec5\.0\.release-[a-z0-9.-]+$/i;
const PIN='__EVERCRAFT_GENERATED_APP_PIN__', VER='__EVERCRAFT_GENERATED_VERSION__', INTEGRITY='__EVERCRAFT_GENERATED_INTEGRITY__';
const permitted=new Set(['index.html','sw.js']);
const hex=data=>createHash('sha256').update(data).digest('hex');
const digest=data=>'sha256-'+createHash('sha256').update(data).digest('base64');
const stop=reason=>{throw Error(reason);};
function only(text,regex,replace){
  let count=0;
  const result=text.replace(regex,(...args)=>{count++;return typeof replace==='function'?replace(...args):replace;});
  if(count!==1)stop('Unsupported generated shell field');
  return result;
}
function normalize(path,text){
  if([PIN,VER,INTEGRITY].some(marker=>text.includes(marker)))stop('Reserved generated marker');
  if(path==='index.html'){
    text=only(text,/<meta name="evercraft-shell-version" content="([^"]+)">/g,(_,v)=>{
      if(!VERSION.test(v)||v.length>2050)stop('Invalid shell version');
      return '<meta name="evercraft-shell-version" content="'+VER+'">';
    });
  }else{
    text=only(text,/^var V='([^']+)';$/gm,(_,v)=>{
      if(!VERSION.test(v)||v.length>2050)stop('Invalid worker version');
      return "var V='"+VER+"';";
    });
    text=only(text,/^const SHELL_INTEGRITY = (\{[\s\S]*?\});$/gm,(_,block)=>{
      const value=JSON.parse(block);
      if(!value||Array.isArray(value)||Object.values(value).some(x=>typeof x!=='string'||!/^sha256-[a-zA-Z0-9+/]{43}=$/.test(x)))stop('Invalid worker integrity block');
      return 'const SHELL_INTEGRITY = '+INTEGRITY+';';
    });
  }
  return only(text,APP,PIN);
}
function parseManifest(worker){
  const groups=[...worker.matchAll(/^const SHELL=\[\n([\s\S]*?)\n\];$/gm)];
  if(groups.length!==1)stop('Unsupported worker asset manifest');
  const lines=groups[0][1].split('\n');
  const names=lines.map((line,index)=>{
    const m=/^  '([^'\\\r\n]+)'(,?)$/.exec(line);
    if(!m||(index!==lines.length-1&&!m[2]))stop('Unsupported worker asset syntax');
    const pin=m[1], path=pin.split('?')[0];
    if(path!=='./'&&(!/^[a-zA-Z0-9_.\/-]+$/.test(path)||path.startsWith('/')||path.split('/').some(x=>!x||x==='.'||x==='..')))stop('Unsafe shell asset path');
    if(pin.includes('#')||pin.split('?').length>2)stop('Invalid asset pin');
    return pin;
  });
  if(new Set(names).size!==names.length||!names.includes('./')||!names.includes('index.html'))stop('Incomplete or duplicate shell manifest');
  return names;
}
function run(cwd,args,{input,env={},ok=[0]}={}){
  const r=spawnSync('git',['-c','core.hooksPath=/dev/null',...args],{cwd,input,env:{...process.env,...env},maxBuffer:32*1024*1024,encoding:null});
  if(r.error||!ok.includes(r.status))stop('Git operation refused: '+args[0]);
  return {status:r.status,out:r.stdout};
}
const str=value=>value.toString('utf8');
function regular(cwd,tree,path){
  const row=str(run(cwd,['ls-tree',tree,'--',path]).out);
  if(!/^100(?:644|755) blob [a-f0-9]{40}\t/.test(row)||row.split('\n').filter(Boolean).length!==1)stop('Missing or nonregular source asset: '+path);
  return run(cwd,['show',tree+':'+path]).out;
}
function mergedText(cwd,dir,path,base,head,main){
  const files=[head,base,main].map((sha,i)=>{
    const file=join(dir,'stage-'+i);
    writeFileSync(file,normalize(path,str(regular(cwd,sha,path))));
    return file;
  });
  const result=run(cwd,['merge-file','-p',...files],{ok:[0,1]});
  if(result.status!==0)stop('Genuine source conflict remains in '+path);
  return str(result.out);
}
export function reconcileGeneratedShell({cwd,head,main}){
  if(!SHA.test(head)||!SHA.test(main)||head===main)return {ok:false,reason:'Invalid commit identities'};
  const dir=mkdtempSync(join(tmpdir(),'evercraft-shell-merge-'));
  try{
    const bases=str(run(cwd,['merge-base','--all',head,main]).out).trim().split('\n');
    if(bases.length!==1||!SHA.test(bases[0]))stop('Unsupported merge ancestry');
    const base=bases[0];
    for(const tip of [head,main]){
      const changed=str(run(cwd,['diff','--name-only','-z',base,tip]).out).split('\0');
      if(changed.some(p=>/(^|\/)\.gitattributes$|(^|\/)\.gitmodules$/.test(p)))stop('Repository merge attributes changed');
    }
    const r=run(cwd,['merge-tree','--write-tree','--name-only','-z','--no-messages',head,main],{ok:[0,1]});
    if(r.status!==1)stop('No generated conflict to reconcile');
    const [tree,...conflicts]=str(r.out).split('\0').filter(Boolean);
    if(!SHA.test(tree)||!conflicts.length||conflicts.some(p=>!permitted.has(p)))stop('Conflict includes non-generated source files');
    // Normalize both shell files, even if only one conflicted. This preserves
    // clean source changes in both and makes the generated release ID unique.
    let html=mergedText(cwd,dir,'index.html',base,head,main);
    let worker=mergedText(cwd,dir,'sw.js',base,head,main);
    const appHash=hex(regular(cwd,tree,'app.js'));
    const version='ec5.0.release-'+main.slice(0,12)+'-'+head.slice(0,12)+'-'+appHash.slice(0,16)+'-integrated1';
    const app='app.js?v=5.0.release-'+appHash+'-diagnostics1-integrated1';
    for(const marker of [PIN,VER])if(!html.includes(marker)||!worker.includes(marker))stop('Merged shell fields missing');
    html=only(html,new RegExp(PIN,'g'),app);
    html=only(html,new RegExp(VER,'g'),version);
    worker=only(worker,new RegExp(PIN,'g'),app);
    worker=only(worker,new RegExp(VER,'g'),version);
    const entries={'./':digest(html),'index.html':digest(html)};
    const assets=parseManifest(worker);
    if(assets.filter(x=>x===app).length!==1)stop('Missing merged app pin');
    for(const pin of assets.filter(asset=>asset==='privacy.html'||/^data\/commander-artwork(?:-rights)?\.json\?v=commander-art-v1-[a-f0-9]{24}$/.test(asset)||/\.(?:m?js|css)(?:\?|$)/.test(asset))){
      entries[pin]=digest(regular(cwd,tree,pin.split('?')[0]));
    }
    worker=only(worker,new RegExp(INTEGRITY,'g'),JSON.stringify(entries,null,2));
    if([PIN,VER,INTEGRITY].some(x=>html.includes(x)||worker.includes(x)))stop('Incomplete generated metadata');
    const env={GIT_INDEX_FILE:join(dir,'index')};
    run(cwd,['read-tree',tree],{env});
    for(const [path,content] of [['index.html',html],['sw.js',worker]]){
      const blob=str(run(cwd,['hash-object','-w','--stdin'],{input:content}).out).trim();
      if(!SHA.test(blob))stop('Invalid generated blob');
      run(cwd,['update-index','--cacheinfo','100644,'+blob+','+path],{env});
    }
    const finalTree=str(run(cwd,['write-tree'],{env}).out).trim();
    if(!SHA.test(finalTree))stop('Invalid merged tree');
    const commit=str(run(cwd,['-c','user.name=EverCraft release gate','-c','user.email=github-actions[bot]@users.noreply.github.com','commit-tree',finalTree,'-p',head,'-p',main,'-m','Reconcile generated EverCraft shell metadata against current main'],{env}).out).trim();
    if(!SHA.test(commit))stop('Invalid reconciled commit');
    return {ok:true,commit,tree:finalTree,conflicts};
  }catch(error){return {ok:false,reason:error.message};}
  finally{rmSync(dir,{recursive:true,force:true});}
}
// Do not force-update or use a candidate-supplied remote. A competing agent's
// commit makes the push a non-fast-forward and the caller must re-evaluate.
export function pushReconciledHead({cwd,repo,branch,commit,token}){
  if(!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)||!SHA.test(commit)||!token||branch==='main'||branch.startsWith('qa/'))stop('Unsafe PR update target');
  run(cwd,['check-ref-format','refs/heads/'+branch]);
  const header='AUTHORIZATION: basic '+Buffer.from('x-access-token:'+token).toString('base64');
  run(cwd,['push','--no-verify','https://github.com/'+repo+'.git',commit+':refs/heads/'+branch],{
    env:{GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_0:header,GIT_TERMINAL_PROMPT:'0'}
  });
}
