import {strict as assert} from "node:assert";
import {test} from "node:test";
import {sampleRoleFromAnalysis, validRoleSample, reserveRoleSample, prioritizeRoleEvidence} from "../score-lab/role-evidence.mjs";
const cards = Array.from({length:24},(_,i)=>({key:`card-${i}`,oracleId:`00000000-0000-4000-a000-${String(i).padStart(12,"0")}`}));
const evidence = Object.fromEntries(cards.map((c,i)=>[c.key,{roles:["draw","ramp","private garbage","draw"],note:"private note"}]));
const sample = {cards,evidence,model:"plan-3.0.0",plan:"tokens",manual:true,incomplete:false};
test("emits one fixed shape without player, deck, card names or source evidence",()=>{
  const result=sampleRoleFromAnalysis(sample,()=>0);
  assert.deepEqual(result,{card:cards[0].oracleId,model:"plan-3.0.0",plan:"tokens",role:"draw"});
  assert(validRoleSample(result));
  assert(!validRoleSample({...result,decklist:"private"}));
  assert(!validRoleSample({...result,card:{"toString":()=>result.card}}));
});
test("skips incomplete, unattended, unknown model and narrow data",()=>{
  for(const change of [{manual:false},{incomplete:true},{model:"unseen"},{cards:cards.slice(0,19)}])
    assert.equal(sampleRoleFromAnalysis({...sample,...change},()=>0),null);
});
test("ignores commander records, basics and invalid public ids",()=>{
  const excluded=cards.map((c,i)=>i===0?{...c,commander:true}:i===1?{...c,basic:true}:i===2?{...c,oracleId:"private"}:c);
  assert.equal(sampleRoleFromAnalysis({...sample,cards:excluded},()=>0).card,cards[3].oracleId);
});
test("stores only a local time budget, honors GPC and fails closed",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  assert(!reserveRoleSample(storage,{now:0,globalPrivacyControl:true}));
  assert(reserveRoleSample(storage,{now:0}));
  assert(!reserveRoleSample(storage,{now:1000}));
  assert(reserveRoleSample(storage,{now:7*24*60*60*1000}));
  assert.deepEqual([...map.values()],["1"]);
  assert(!reserveRoleSample({getItem:()=>{throw Error("denied")}}));
});
test("suppresses sparse roles; never emits a score or a model change",()=>{
  const p={card:cards[0].oracleId,model:"plan-3.0.0",plan:"tokens"};
  const rows=[{...p,role:"draw",total:72},{...p,role:"protection",total:32},{...p,role:"ramp",total:5},
    {...p,plan:"combat",role:"draw",total:1}];
  assert.deepEqual(prioritizeRoleEvidence(rows),[{...p,observedRoles:[{role:"draw",total:72},{role:"protection",total:32}],interpretation:"Multiple model-assigned roles; review against independent examples."}]);
});
