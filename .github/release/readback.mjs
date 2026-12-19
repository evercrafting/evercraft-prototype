// Read-only public baseline receipt. Does not mutate any GitHub status or deploy.
import {criticalAssets,checkAsset} from './verify-assets.mjs';
const sha=process.env.BASELINE_SHA,repo=process.env.GITHUB_REPOSITORY;
if(!/^[a-f0-9]{40}$/.test(sha||'')||repo!=='evercrafting/evercraft-prototype')throw Error('missing pinned EverCraft baseline');
let bad=0;
for(const path of criticalAssets){
  const checks=await checkAsset({repo,sha,path,kind:'present'});
  for(const check of checks){
    console.log((check.ok?'PASS ':'FAIL ')+check.site+path+' '+check.detail);
    if(!check.ok)bad++;
  }
}
console.log(bad?'BASELINE NOT VERIFIED: '+bad+' asset/origin failures':'BASELINE EXACT BYTES VERIFIED on both public origins');
process.exitCode=bad?1:0;
