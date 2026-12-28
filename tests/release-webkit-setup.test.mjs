import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseWebKitPlan,makeFallbackSources,prepareWebKit} from '../.github/release/prepare-webkit.mjs';

const packages = ['liba','libb','libc','libd','libe','libf','libg','libh','libi','libj','fonts-test'];
const plan = 'sudo -- sh -c "apt-get update&& apt-get install -y --no-install-recommends '+packages.join(' ')+'"\n';
function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'webkit-setup-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const sources=join(root,'apt');
  mkdirSync(join(sources,'sources.list.d'),{recursive:true});
  const raw='Types: deb\nURIs: http://azure.archive.ubuntu.com/ubuntu/\nSuites: noble noble-updates\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n';
  writeFileSync(join(sources,'sources.list.d','ubuntu.sources'),raw);
  writeFileSync(join(sources,'sources.list.d','other.list'),'deb https://example.org/repo stable main\n');
  return {root,sources,raw};
}
test('extract exact pinned CLI plan without evaluating shell or accepting injected flags',()=>{
  assert.deepEqual(parseWebKitPlan(plan),packages);
  for (const bogus of [plan.replace('liba','--allow-unauthenticated'), plan.replace('libj','liba'),plan.replace('libj','libj; evil'),plan+plan,'unknown'])
    assert.throws(()=>parseWebKitPlan(bogus));
});
test('mirror substitution is scoped to disposable official Ubuntu URI; trust and original files untouched',t=>{
  const {root,sources,raw}=fixture(t);
  const target=join(root,'alternate');
  makeFallbackSources(sources,target);
  const after=readFileSync(join(target,'sources.list.d','ubuntu.sources'),'utf8');
  assert.equal(after,raw.replace('http://azure.archive.ubuntu.com','https://archive.ubuntu.com'));
  assert.equal(readFileSync(join(sources,'sources.list.d','ubuntu.sources'),'utf8'),raw);
  assert.equal(readFileSync(join(target,'sources.list.d','other.list'),'utf8'),'deb https://example.org/repo stable main\n');
  assert.throws(()=>makeFallbackSources(target,join(root,'not-another-mirror')),/No official Azure/);
});
function scenario(t, fail) {
  const {root,sources}=fixture(t);
  const calls=[];
  const run=(command,args)=>{
    calls.push({command,args});
    if(args.includes('--dry-run')) return plan;
    if(fail?.(calls,calls.at(-1))) throw Error('simulated failure');
    return '';
  };
  return {calls,invoke:()=>prepareWebKit({cli:'/example/playwright',temp:root,sourceRoot:sources,run,log:()=>{}})};
}
test('healthy acquisition uses original mirror and one exact offline package installation',t=>{
  const {calls,invoke}=scenario(t); invoke();
  assert.equal(calls.length,5);
  assert.ok(calls[1].args.includes('45s'));
  assert.ok(calls[2].args.includes('120s'));
  assert.ok(calls[2].args.includes('--download-only'));
  assert.deepEqual(calls[2].args.slice(-packages.length),packages);
  assert.ok(calls[3].args.includes('--no-download'));
  assert.deepEqual(calls[3].args.slice(-packages.length),packages);
  assert.deepEqual(calls[4].args.slice(-2),['install','webkit']);
});
test('timed-out acquisition fails over once before any installation',t=>{
  const {calls,invoke}=scenario(t,(calls,c)=>c.args.includes('--download-only')&&calls.length===3);
  invoke();
  assert.equal(calls.length,7);
  assert.ok(calls[3].args.some(x=>x.startsWith('Dir::Etc::sourcelist=')));
  assert.ok(calls[4].args.includes('--download-only'));
  assert.equal(calls.filter(c=>c.args.includes('--no-download')).length,1);
});
test('failed alternate download, package installation or browser acquisition is never accepted',t=>{
  for (const predicate of [(_,c)=>c.args.includes('--download-only'),(_,c)=>c.args.includes('--no-download'),(_,c)=>c.command==='timeout']) {
    const {calls,invoke}=scenario(t,predicate);
    assert.throws(invoke,/simulated failure/);
    assert.ok(calls.filter(c=>c.args.includes('--download-only')).length<=2);
    assert.ok(calls.filter(c=>c.args.includes('--no-download')).length<=1);
  }
});
test('all three isolated mobile runners use the same bounded helper before mandatory journeys',()=>{
  const yaml=readFileSync('.github/workflows/installed-username-onboarding.yml','utf8');
  assert.equal((yaml.match(/node \.github\/release\/prepare-webkit\.mjs/g)||[]).length,3);
  assert.equal((yaml.match(/playwright@1\.56\.1/g)||[]).length,3);
  assert.equal((yaml.match(/timeout-minutes: 18/g)||[]).length,3);
  assert.doesNotMatch(yaml,/install --with-deps webkit/);
  for(const journey of ['installed-social-full-screen','installed-signout-brand']){
    const start=yaml.lastIndexOf('node .github/release/prepare-webkit.mjs',yaml.indexOf('node tests/'+journey+'.browser.cjs'));
    assert.ok(start>=0);
  }
  const registry=yaml.split('  additive-browser-regressions:\n')[1].split('  mobile:\n')[0];
  assert.match(registry,/export EVERCRAFT_QA_ENGINE=webkit[\s\S]*?registry_budget=720s[\s\S]*?else[\s\S]*?export EVERCRAFT_QA_ENGINE=chromium[\s\S]*?registry_budget=360s/);
  assert.equal((registry.match(/registry_budget=/g)||[]).length,2);
  assert.match(registry,/prepare-webkit\.mjs[\s\S]*?timeout --signal=TERM --kill-after=5s "\$registry_budget" node \.github\/release\/run-mobile-regressions\.mjs/);
});
