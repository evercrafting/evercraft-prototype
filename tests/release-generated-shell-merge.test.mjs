import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {reconcileGeneratedShell} from '../.github/release/generated-shell-merge.mjs';
const hex=value=>createHash('sha256').update(value).digest('hex');
const pin=value=>'sha256-'+createHash('sha256').update(value).digest('base64');
function fixture(t,{conflict='none',unsafe=false}={}){
  const cwd=mkdtempSync(join(tmpdir(),'evercraft-test-shell-'));t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(...argv)=>execFileSync('git',argv,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const write=(path,value)=>writeFileSync(join(cwd,path),value);
  git('init','-q','-b','main');git('config','user.name','fixture');git('config','user.email','fixture@example.invalid');
  const make=(kind,app,extra)=>{
    const version='ec5.0.release-'+kind,appPin='app.js?v=5.0.release-'+hex(app)+'-diagnostics1-'+kind;
    const headMarkup=kind==='head'?'<p>head markup</p>':'<p>head original</p>';
    const mainMarkup=kind==='main'?'<p>main markup</p>':'<p>main original</p>';
    const html='<head>\n<meta name="evercraft-shell-version" content="'+version+'">\n'+headMarkup+'\n\n<script src="'+appPin+'"></script>\n\n'+mainMarkup+'\n</head>\n';
    const assets=['./','index.html',appPin,'shared.js',...(extra?[extra]:[])];
    const entries={'./':pin(html),'index.html':pin(html),[appPin]:pin(app),'shared.js':pin('shared')};
    if(extra)entries[extra]=pin(extra);
    let logic=conflict==='worker'&&kind!=='base'?'const logic="'+kind+'";':'const logic="stable";';
    // Deliberately executable text is never evaluated by trusted merge code.
    const worker="var V='"+version+"';\nconst SHELL=[\n"+assets.map((x,i)=>"  '"+x+"'"+(i<assets.length-1?',':'')).join('\n')+"\n];\n"+logic+"\nconst SHELL_INTEGRITY = "+JSON.stringify(entries,null,2)+";\nthrow Error('must not execute candidate');\n";
    write('index.html',html);write('sw.js',worker);write('app.js',app);write('shared.js','shared');if(extra&&!unsafe)write(extra,extra);
  };
  make('base','// A\n\n// B\n',null);git('add','.');git('commit','-qm','base');const base=git('rev-parse','HEAD');
  git('checkout','-qb','work/head');
  make('head',conflict==='app'?'// head\n\n// B\n':'// HEAD\n\n// B\n','head.js');git('add','.');git('commit','-qm','head');const head=git('rev-parse','HEAD');
  git('checkout','-q','main');
  make('main',conflict==='app'?'// main\n\n// B\n':'// A\n\n// MAIN\n',null);git('add','.');git('commit','-qm','main');const main=git('rev-parse','HEAD');
  return {cwd,git,base,head,main};
}
test('generated pin conflict preserves both sources and creates a two-parent candidate with exact integrity',t=>{
  const {cwd,git,head,main}=fixture(t);
  const result=reconcileGeneratedShell({cwd,head,main});assert.equal(result.ok,true,result.reason);
  assert.equal(git('show','-s','--format=%P',result.commit),head+' '+main);
  assert.equal(git('rev-parse','main'),main);assert.equal(git('rev-parse','work/head'),head);
  const app=git('show',result.commit+':app.js')+'\n';
  assert.equal(app,'// HEAD\n\n// MAIN\n');
  const html=git('show',result.commit+':index.html')+'\n';
  const sw=git('show',result.commit+':sw.js')+'\n';
  assert.match(html,/head markup/);assert.match(html,/main markup/);
  assert.match(sw,/head\.js/);assert.match(sw,/must not execute candidate/);
  const manifest=JSON.parse(sw.match(/const SHELL_INTEGRITY = (\{[\s\S]*?\});/)[1]);
  assert.equal(manifest['index.html'],pin(html));assert.equal(manifest['./'],pin(html));
  const appURL=html.match(/app\.js\?v=[^"]+/)[0];assert.equal(manifest[appURL],pin(app));
  assert.equal(manifest['head.js'],pin('head.js'));assert.equal(manifest['shared.js'],pin('shared'));
});
test('real source conflicts, missing assets and wrong commit identities never update a branch',t=>{
  for(const conflict of ['worker','app']){
    const {cwd,head,main,git}=fixture(t,{conflict});
    const result=reconcileGeneratedShell({cwd,head,main});assert.equal(result.ok,false);
    assert.equal(git('rev-parse','main'),main);assert.equal(git('rev-parse','work/head'),head);
  }
  const {cwd,head,main}=fixture(t,{unsafe:true});const missing=reconcileGeneratedShell({cwd,head,main});
  assert.equal(missing.ok,false);assert.match(missing.reason,/nonregular source asset/);
  assert.equal(reconcileGeneratedShell({cwd,head:'main',main}).ok,false);
});
test('normal release gate remains exact-head: branch reconciliation only dispatches fresh checks',()=>{
  // The real tests execute the object reconciler above. Verify the only
  // privileged caller does not approve, merge, or deploy inside this branch.
  const text=execFileSync('cat',['.github/release/gate.mjs'],{encoding:'utf8'});
  const part=text.slice(text.indexOf("if(process.env.CONFLICT==='yes')"),text.indexOf("if(process.env.TESTS_RESULT!=='success')"));
  assert.match(part,/!optedIn\|\|p\.draft\|\|sens\.length/);
  assert.match(part,/fresh\.head\.sha!==head/);
  assert.match(part,/pushReconciledHead/);assert.match(part,/await redispatch\(\);return;/);
  assert.doesNotMatch(part,/\/merge['"]|\/reviews['"]|status\('success'/);
});
