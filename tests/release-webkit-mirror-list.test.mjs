import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {makeFallbackSources,prepareWebKit} from '../.github/release/prepare-webkit.mjs';
function fixture(t, uri='mirror+file:/etc/apt/apt-mirrors.txt', mirrors='http://azure.archive.ubuntu.com/ubuntu/\nhttps://archive.ubuntu.com/ubuntu/\n'){
  const root=mkdtempSync(join(tmpdir(),'ec-apt-fixture-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const src=join(root,'apt'),dest=join(root,'out');
  mkdirSync(join(src,'sources.list.d'),{recursive:true});
  writeFileSync(join(src,'apt-mirrors.txt'),mirrors);
  const ubuntu='Types: deb\nURIs: '+uri+'\nSuites: noble noble-updates noble-security\nComponents: main universe\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n';
  const third='deb [signed-by=/usr/share/keyrings/vendor.gpg] https://packages.microsoft.com/ubuntu/24.04/prod noble main\n';
  writeFileSync(join(src,'sources.list.d','ubuntu.sources'),ubuntu);
  writeFileSync(join(src,'sources.list.d','vendor.list'),third);
  return {root,src,dest,ubuntu,third};
}
test('hosted mirror-list fallback retains suites, components, signing keys and unrelated sources',t=>{
  for(const uri of ['mirror+file:/etc/apt/apt-mirrors.txt','mirror+file:///etc/apt/apt-mirrors.txt','http://azure.archive.ubuntu.com/ubuntu']){
    const {src,dest,ubuntu,third}=fixture(t,uri);
    const options=makeFallbackSources(src,dest);
    assert.equal(readFileSync(join(dest,'sources.list.d','ubuntu.sources'),'utf8'),ubuntu.replace(uri,'https://archive.ubuntu.com/ubuntu'));
    assert.equal(readFileSync(join(dest,'sources.list.d','vendor.list'),'utf8'),third);
    assert.equal(readFileSync(join(src,'sources.list.d','ubuntu.sources'),'utf8'),ubuntu);
    assert.equal(options.length,4);
  }
});
test('reject arbitrary mirror-list locations and unrecognized Azure lookalikes',t=>{
  for(const [uri,mirrors] of [
    ['mirror+file:/etc/apt/other.txt','http://azure.archive.ubuntu.com/ubuntu/\n'],
    ['mirror+file:/etc/apt/apt-mirrors.txt','https://azure.archive.ubuntu.com.evil.invalid/ubuntu/\n'],
    ['mirror+file:/etc/apt/apt-mirrors.txt','https://example.com/ubuntu/\n']
  ]){
    const {src,dest}=fixture(t,uri,mirrors);
    assert.throws(()=>makeFallbackSources(src,dest),/No official Azure Ubuntu source/);
  }
});
test('APT timeout retries signed acquisition exactly once, installs offline and runs pinned WebKit',t=>{
  const {root,src}=fixture(t);const calls=[];
  const packages=Array.from({length:10},(_,i)=>'libtest'+i).join(' ');
  prepareWebKit({cli:'/pinned/playwright',temp:root,sourceRoot:src,log:()=>{},run:(cmd,args)=>{
    calls.push([cmd,args]);
    if(args.includes('--dry-run'))return 'apt-get update && apt-get install -y --no-install-recommends '+packages;
    if(args.includes('update')&&!args.some(a=>a.startsWith('Dir::Etc::sourcelist=')))throw Error('sudo exited 124');
    return '';
  }});
  const updates=calls.filter(([,a])=>a.includes('update'));
  assert.equal(updates.length,2);
  assert(updates[1][1].includes('Acquire::Languages=none'));
  assert(updates[1][1].includes('APT::Update::Error-Mode=any'));
  assert.equal(calls.filter(([,a])=>a.includes('--download-only')).length,1);
  const install=calls.filter(([,a])=>a.includes('--no-download'));
  assert.equal(install.length,1);assert.equal(install[0][1][0],'apt-get');
  assert.equal(calls.at(-1)[0],'timeout');assert.deepEqual(calls.at(-1)[1].slice(-3),['/pinned/playwright','install','webkit']);
});
test('alternate acquisition failure never installs packages or launches browser',t=>{
  const {root,src}=fixture(t);const calls=[];
  const packages=Array.from({length:10},(_,i)=>'libtest'+i).join(' ');
  assert.throws(()=>prepareWebKit({cli:'/pinned/playwright',temp:root,sourceRoot:src,log:()=>{},run:(cmd,args)=>{
    calls.push([cmd,args]);
    if(args.includes('--dry-run'))return 'apt-get update && apt-get install -y --no-install-recommends '+packages;
    throw Error('signed acquisition unavailable');
  }}),/signed acquisition unavailable/);
  assert.equal(calls.length,3);
});
