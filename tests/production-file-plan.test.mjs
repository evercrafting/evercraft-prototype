import test from 'node:test';
import assert from 'node:assert/strict';
import {productionFilePlan} from '../.github/release/production-file-plan.mjs';
import {criticalAssets} from '../.github/release/verify-assets.mjs';
const sha='a'.repeat(40),repo='example/repo';
test('checks all files beyond the old forty-file cap and all pages, including renamed old path',async()=>{
  const pages=[Array.from({length:100},(_,i)=>({filename:'assets/'+i+'.css',status:'modified'})),[{filename:'new.css',previous_filename:'old.css',status:'renamed'},{filename:'tests/a.test.mjs',status:'modified'}]];
  const plan=await productionFilePlan({repo,sha,api:async path=>({sha,files:pages[Number(path.match(/page=(\d+)$/)[1])-1]})});
  assert.equal(plan.get('assets/99.css'),'present');assert.equal(plan.get('new.css'),'present');assert.equal(plan.get('old.css'),'removed');assert.equal(plan.has('tests/a.test.mjs'),false);
  for(const path of criticalAssets)assert.equal(plan.get(path),'present');
});
test('missing commit listing, wrong SHA, critical removal or capped list fails closed',async()=>{
  for(const api of [async()=>({sha}),async()=>({sha:'b'.repeat(40),files:[]}),async()=>({sha,files:[{filename:'app.js',status:'removed'}]}),async()=>({sha,files:Array.from({length:100},(_,i)=>({filename:'assets/'+i,status:'added'}))})]){
    await assert.rejects(productionFilePlan({repo,sha,api}));
  }
});
