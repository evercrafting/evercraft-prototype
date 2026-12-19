const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,appendFileSync,rmSync,existsSync,symlinkSync}=require('node:fs');
const {join,dirname,resolve}=require('node:path');
const {tmpdir}=require('node:os');
const {spawnSync}=require('node:child_process');
const script=resolve(__dirname,'../.github/release/artifact.py');
const required=['index.html','app.js','sw.js','manifest.webmanifest','styles.css','installed-dock-viewport.css','data/commander-artwork.json','data/commander-artwork-rights.json'];
function call(bin,args,cwd){
  const r=spawnSync(bin,args,{cwd,encoding:'utf8',timeout:20000,env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null'}});
  return {status:r.status,text:r.stdout+'\n'+r.stderr,stdout:r.stdout};
}
function run(args){return call('python3',[script,...args]);}
function setup(t,opts={}){
  const root=mkdtempSync(join(tmpdir(),'evercraft-release-artifact-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const repo=join(root,'repo');mkdirSync(repo);
  const git=(...args)=>{
    const r=call('git',args,repo);assert.equal(r.status,0,r.text);return r.stdout.trim();
  };
  git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
  for(const path of required.filter(p=>p!==opts.missing)){
    const file=join(repo,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,'pinned '+path);
  }
  mkdirSync(join(repo,'assets'),{recursive:true});
  writeFileSync(join(repo,'assets/space ü.txt'),'pinned unicode');
  if(opts.symlink)symlinkSync('app.js',join(repo,'link.js'));
  if(opts.exportIgnore)writeFileSync(join(repo,'.gitattributes'),'app.js export-ignore\n');
  git('add','.');git('commit','-qm','pinned fixture');
  return {root,repo,sha:git('rev-parse','HEAD'),git};
}
function packageFixture(f,name='bundle'){
  const bundle=join(f.root,name);const r=run(['pack',f.repo,f.sha,bundle]);assert.equal(r.status,0,r.text);return {bundle,...JSON.parse(r.stdout)};
}
test('pinned bundle ignores dirty checkout, is deterministic, and restores exact bytes',t=>{
  const f=setup(t);
  writeFileSync(join(f.repo,'app.js'),'uncommitted corruption');
  writeFileSync(join(f.repo,'local-untracked'),'not in artifact');
  const a=packageFixture(f,'a'),b=packageFixture(f,'b');
  assert.equal(a.archive_sha256,b.archive_sha256);assert.equal(a.manifest_sha256,b.manifest_sha256);
  const out=join(f.root,'isolated');
  const r=run(['unpack',a.bundle,f.sha,a.manifest_sha256,out]);assert.equal(r.status,0,r.text);
  assert.equal(readFileSync(join(out,'app.js'),'utf8'),'pinned app.js');
  assert.equal(readFileSync(join(out,'assets/space ü.txt'),'utf8'),'pinned unicode');
  assert.equal(existsSync(join(out,'local-untracked')),false);
  assert.equal(existsSync(join(out,'.git')),false);
});
test('tampered archive fails before any extracted data is exposed',t=>{
  const f=setup(t),a=packageFixture(f);appendFileSync(join(a.bundle,'artifact.tar'),'corruption');
  const out=join(f.root,'isolated'),r=run(['unpack',a.bundle,f.sha,a.manifest_sha256,out]);
  assert.equal(r.status,1,r.text);assert.match(r.text,/archive digest mismatch/);assert.equal(existsSync(out),false);
});
test('tampered manifest, wrong commit, and existing destination cannot be accepted',t=>{
  const f=setup(t),a=packageFixture(f);const out=join(f.root,'isolated');
  const wrong=run(['unpack',a.bundle,'a'.repeat(40),a.manifest_sha256,out]);assert.equal(wrong.status,1,wrong.text);
  mkdirSync(out);const present=run(['unpack',a.bundle,f.sha,a.manifest_sha256,out]);assert.equal(present.status,1,present.text);
  assert.match(present.text,/destination must be new/);
  appendFileSync(join(a.bundle,'manifest.json'),' ');
  const changed=run(['unpack',a.bundle,f.sha,a.manifest_sha256,join(f.root,'other')]);assert.equal(changed.status,1,changed.text);
  assert.match(changed.text,/manifest digest mismatch/);
});
test('missing runtime asset, symlink, export omission, non-pinned ref fail closed',t=>{
  for(const opts of [{missing:'app.js'},{symlink:true},{exportIgnore:true}]){
    const f=setup(t,opts),out=join(f.root,'bundle');
    const r=run(['pack',f.repo,f.sha,out]);assert.equal(r.status,1,r.text);assert.equal(existsSync(out),false);
  }
  const f=setup(t),r=run(['pack',f.repo,'HEAD',join(f.root,'bundle')]);assert.equal(r.status,1,r.text);
  assert.match(r.text,/complete pinned commit/);
});

test('historical artifact can lack later-introduced catalog, but cannot pass as a current candidate',t=>{
  const f=setup(t,{missing:'data/commander-artwork.json'});
  const rejected=run(['pack',f.repo,f.sha,join(f.root,'candidate')]);assert.equal(rejected.status,1,rejected.text);
  const bundle=join(f.root,'prior');
  const packed=run(['pack',f.repo,f.sha,bundle,'--role','prior']);assert.equal(packed.status,0,packed.text);
  const {manifest_sha256}=JSON.parse(packed.stdout);
  const wrongRole=run(['unpack',bundle,f.sha,manifest_sha256,join(f.root,'candidate-out')]);
  assert.equal(wrongRole.status,1,wrongRole.text);
  const correct=run(['unpack',bundle,f.sha,manifest_sha256,join(f.root,'prior-out'),'--role','prior']);
  assert.equal(correct.status,0,correct.text);
});
