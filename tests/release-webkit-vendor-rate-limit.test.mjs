import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {microsoftFeedRateLimited,makeFallbackSources,prepareWebKit} from '../.github/release/prepare-webkit.mjs';
const vendor='https://packages.microsoft.com/ubuntu/24.04/prod';
const rateLimit='E: Failed to fetch '+vendor+'/dists/noble/InRelease  429  Too Many Requests [IP: 13.107.213.41 443]';
const failure=Object.assign(Error('sudo exited 100'),{aptUpdateOutput:rateLimit});
const ubuntu='Types: deb\nURIs: https://azure.archive.ubuntu.com/ubuntu/\nSuites: noble noble-updates noble-security\nComponents: main universe\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n';
const ms='deb [arch=amd64 signed-by=/usr/share/keyrings/microsoft-prod.gpg] '+vendor+' noble main\n';
const other='deb [signed-by=/usr/share/keyrings/other.gpg] https://example.org/other stable main\n';
const packages=Array.from({length:10},(_,i)=>'libtest'+i);
const plan='apt-get update && apt-get install -y --no-install-recommends '+packages.join(' ');
function fixture(t, name='vendor.list', content=ms+other){
 const root=mkdtempSync(join(tmpdir(),'ec-vendor-429-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const src=join(root,'apt'),dest=join(root,'out');mkdirSync(join(src,'sources.list.d'),{recursive:true});
 writeFileSync(join(src,'sources.list.d','ubuntu.sources'),ubuntu);
 writeFileSync(join(src,'sources.list.d',name),content);
 return {root,src,dest,name,content};
}
test('only the actual Microsoft noble InRelease 429 is eligible for source isolation',()=>{
 assert(microsoftFeedRateLimited(failure));
 for(const output of [
   rateLimit.replace('429','403'),rateLimit.replace('429','503'),rateLimit.replace('packages.microsoft.com','packages.microsoft.com.evil.invalid'),
   rateLimit.replace('/24.04/','/22.04/'),rateLimit.replace('/noble/','/jammy/'),rateLimit.replace('E: Failed to fetch','W: Ignoring'),
   '429 Too Many Requests', 'E: The repository is not signed'
 ])assert.equal(microsoftFeedRateLimited({aptUpdateOutput:output}),false,output);
});
test('exact source isolation preserves unrelated sources, official signing and original files',t=>{
 const {src,dest,name,content}=fixture(t);
 makeFallbackSources(src,dest,{omitRateLimitedMicrosoftFeed:true});
 assert.equal(readFileSync(join(dest,'sources.list.d',name),'utf8'),other);
 assert.equal(readFileSync(join(src,'sources.list.d',name),'utf8'),content);
 assert.equal(readFileSync(join(dest,'sources.list.d','ubuntu.sources'),'utf8'),ubuntu.replace('https://azure.archive.ubuntu.com','https://archive.ubuntu.com'));
});
test('deb822 source isolation removes only an exact standalone Microsoft stanza',t=>{
 const vendorStanza='Types: deb\nURIs: '+vendor+'\nSuites: noble\nComponents: main\nSigned-By: /usr/share/keyrings/microsoft-prod.gpg\n';
 const otherStanza='Types: deb\nURIs: https://example.org/other\nSuites: stable\nComponents: main\nSigned-By: /usr/share/keyrings/other.gpg\n';
 const {src,dest,name,content}=fixture(t,'vendor.sources',vendorStanza+'\n'+otherStanza);
 makeFallbackSources(src,dest,{omitRateLimitedMicrosoftFeed:true});
 assert.equal(readFileSync(join(dest,'sources.list.d',name),'utf8'),'\n\n'+otherStanza);
 assert.equal(readFileSync(join(src,'sources.list.d',name),'utf8'),content);
});
test('unknown, mixed, and lookalike source variations do not authorize removal',t=>{
 for(const [name,content] of [
  ['vendor.list',ms.replace('packages.microsoft.com','packages.microsoft.com.evil.invalid')],
  ['vendor.list',ms.replace(' noble main',' jammy main')],
  ['vendor.sources','Types: deb\nURIs: '+vendor+' https://example.org/other\nSuites: noble\nComponents: main\n'],
  ['vendor.sources','Types: deb\nURIs: '+vendor+'\n https://example.org/other\nSuites: noble\nComponents: main\n']
 ]){
  const {src,dest}=fixture(t,name,content);
  assert.throws(()=>makeFallbackSources(src,dest,{omitRateLimitedMicrosoftFeed:true}),/could not be identified exactly/);
 }
});
test('diagnosed vendor 429 uses one strict fallback acquisition, one offline installation and pinned browser',t=>{
 const {root,src}=fixture(t);const calls=[];
 prepareWebKit({cli:'/pinned/playwright',temp:root,sourceRoot:src,log:()=>{},run:(command,args)=>{
  calls.push({command,args});
  if(args.includes('--dry-run'))return plan;
  if(args.includes('update')&&!args.some(a=>a.startsWith('Dir::Etc::sourcelist=')))throw failure;
  if(args.includes('apt-get')&&args.some(a=>a.startsWith('Dir::Etc::sourceparts='))){
   const parts=args.find(a=>a.startsWith('Dir::Etc::sourceparts=')).split('=')[1];
   assert.equal(readFileSync(join(parts,'vendor.list'),'utf8'),other);
   assert(args.includes('APT::Update::Error-Mode=any'));
   assert(!args.includes('--allow-unauthenticated'));
  }
  return '';
 }});
 assert.equal(calls.filter(c=>c.args.includes('update')).length,2);
 assert.equal(calls.filter(c=>c.args.includes('--download-only')).length,1);
 assert.equal(calls.filter(c=>c.args.includes('--no-download')).length,1);
 assert.deepEqual(calls.at(-1).args.slice(-2),['install','webkit']);
});
test('failure from remaining trusted acquisition or offline install still fails closed',t=>{
 for(const fail of ['update','--download-only','--no-download']){
  const {root,src}=fixture(t);const calls=[];
  assert.throws(()=>prepareWebKit({cli:'/pinned/playwright',temp:root,sourceRoot:src,log:()=>{},run:(command,args)=>{
   calls.push({command,args});if(args.includes('--dry-run'))return plan;
   if(args.includes('update')&&!args.some(a=>a.startsWith('Dir::Etc::sourcelist=')))throw failure;
   if(args.includes(fail))throw Error('remaining required acquisition or installation failed');
   return '';
  }}),/remaining required acquisition or installation failed/);
  assert.equal(calls.filter(c=>c.args.includes('update')).length,2);
  assert.ok(calls.filter(c=>c.args.includes('--no-download')).length<=1);
  assert.ok(!calls.some(c=>c.command==='timeout'));
 }
});

test('real subprocess wrapper preserves and diagnoses APT stderr before the isolated fallback',t=>{
 const {root,src}=fixture(t);const bin=join(root,'bin'),trace=join(root,'calls');mkdirSync(bin);
 const fakeSudo=`#!/usr/bin/env node
 const fs=require('node:fs'),args=process.argv.slice(2);
 fs.appendFileSync(process.env.TRACE,JSON.stringify(args)+'\\n');
 const parts=args.find(x=>x.startsWith('Dir::Etc::sourceparts='));
 if(args.at(-1)==='update'&&!parts){console.error(${JSON.stringify(rateLimit)});process.exit(100);}
 if(!parts||fs.readFileSync(parts.split('=')[1]+'/vendor.list','utf8')!==${JSON.stringify(other)})process.exit(27);
 if(!args.includes('APT::Update::Error-Mode=any')||args.includes('--allow-unauthenticated'))process.exit(28);
 `;
 const cli=join(bin,'playwright');
 writeFileSync(join(bin,'sudo'),fakeSudo,{mode:0o755});
 writeFileSync(cli,`#!/usr/bin/env node
 if(process.argv.includes('--dry-run'))console.log(${JSON.stringify(plan)});
 else if(process.argv.slice(-2).join(' ')!=='install webkit')process.exit(29);
 `,{mode:0o755});
 const mod=pathToFileURL(join(process.cwd(),'.github/release/prepare-webkit.mjs')).href;
 const command='import {prepareWebKit} from '+JSON.stringify(mod)+';prepareWebKit('+JSON.stringify({cli,temp:root,sourceRoot:src})+');';
 const r=spawnSync(process.execPath,['--input-type=module','-e',command],{encoding:'utf8',timeout:15000,
   env:{...process.env,PATH:bin+':'+process.env.PATH,TRACE:trace}});
 assert.equal(r.status,0,r.stdout+r.stderr);assert(r.stderr.includes(rateLimit));
 assert(r.stdout.includes('isolate the rate-limited unrelated Microsoft feed'));
 const calls=readFileSync(trace,'utf8').trim().split('\n').map(JSON.parse);
 assert.equal(calls.length,4);assert.equal(calls.filter(a=>a.at(-1)==='update').length,2);
 assert.equal(calls.filter(a=>a.includes('--download-only')).length,1);
 assert.equal(calls.filter(a=>a.includes('--no-download')).length,1);
});
