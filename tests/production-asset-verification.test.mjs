import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {sites,criticalAssets,checkAsset,ordinaryShellPlan,loadOrdinaryShellPlan,checkOrdinaryShellPin} from '../.github/release/verify-assets.mjs';
const args={repo:'evercrafting/evercraft-prototype',sha:'a'.repeat(40),path:'app.js',kind:'present'};
const response=(s,status=200)=>new Response(s,{status});
test('a stale branded shell is a failure even when legacy matches exactly',async()=>{
  const out=await checkAsset({...args,fetcher:async url=>response(url.startsWith(sites[0])?'stale':'exact')});
  assert.deepEqual(out.map(x=>x.ok),[false,true]);
});
test('both live origins and the exact artifact must match',async()=>{
  assert((await checkAsset({...args,fetcher:async()=>response('exact')})).every(x=>x.ok));
  assert((await checkAsset({...args,fetcher:async url=>url.includes('raw.githubusercontent.com')?response('missing',404):response('exact')})).every(x=>!x.ok));
});
test('removed public assets must be absent on both origins',async()=>{
  const out=await checkAsset({...args,kind:'removed',fetcher:async url=>response('gone',url.startsWith(sites[0])?200:404)});
  assert.deepEqual(out.map(x=>x.ok),[false,true]);
});
test('network failures fail closed and critical artwork data is always verified',async()=>{
  assert((await checkAsset({...args,fetcher:async()=>{throw Error('offline')}})).every(x=>!x.ok));
  assert(criticalAssets.includes('data/commander-artwork.json'));
  assert(criticalAssets.includes('data/commander-artwork-rights.json'));
  assert(criticalAssets.includes('installed-dock-viewport.css'));
});

const integrity=s=>'sha256-'+createHash('sha256').update(s).digest('base64');
const pin='styles.css?v=next-build';
const shell=extra=>'const SHELL_INTEGRITY = '+JSON.stringify({'./':integrity('html'),'index.html':integrity('html'),[pin]:integrity('next css'),'app.js?v=next-build':integrity('app'),...extra})+';';
test('known-bad branded normal CSS URL fails despite passing cache-busted readback',async()=>{
  const expected=integrity('next css'), requests=[];
  const fetcher=async(url,options)=>{
    requests.push({url,options});
    return response(url===sites[0]+pin?'prior css':'next css');
  };
  assert((await checkAsset({...args,path:'styles.css',fetcher})).every(x=>x.ok));
  const pins=ordinaryShellPlan(shell());
  assert.equal(pins.get(pin),expected);
  const out=await checkOrdinaryShellPin({path:pin,expected,fetcher});
  assert.deepEqual(out.map(x=>x.ok),[false,true]);
  assert.deepEqual(requests.slice(-2).map(x=>x.url),sites.map(site=>site+pin));
  assert(requests.slice(-2).every(x=>!x.options.headers&&!x.options.cache));
});
test('exact ordinary shell map includes the worker and each distinct pinned query',async()=>{
  const source=shell({'styles.css?v=alternate':integrity('next css')});
  const plan=await loadOrdinaryShellPlan({...args,fetcher:async(url)=>{assert.equal(url,'https://raw.githubusercontent.com/'+args.repo+'/'+args.sha+'/sw.js');return response(source);}});
  assert.equal(plan.get('sw.js'),integrity(source));
  assert.equal(plan.get('styles.css?v=alternate'),plan.get(pin));
  const out=await checkOrdinaryShellPin({path:pin,expected:plan.get(pin),fetcher:async()=>response('next css')});
  assert(out.every(x=>x.ok));
});
test('invalid or escaping pin, invalid digest, missing metadata and redirect fail closed',async()=>{
  for(const source of [shell({'../steal':integrity('x')}),shell({'https://elsewhere.invalid/x':integrity('x')}),shell({'x.js': 'bad'}),'const SHELL_INTEGRITY = {};','no map']){
    assert.throws(()=>ordinaryShellPlan(source));
  }
  assert((await checkOrdinaryShellPin({path:pin,expected:integrity('x'),fetcher:async()=>{throw Error('redirect')}})).every(x=>!x.ok));
});
