import test from 'node:test';
import assert from 'node:assert/strict';
import {sites,criticalAssets,checkAsset} from '../.github/release/verify-assets.mjs';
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
