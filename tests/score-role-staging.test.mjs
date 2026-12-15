import {strict as assert} from "node:assert";
import {test} from "node:test";
import {submitStageRole} from "../score-lab/role-stage-client.mjs";
import {stageRoleHandler} from "../supabase/functions/score-role-stage/intake.mjs";
const origin="https://evercrafting.github.io";
const id=i=>`00000000-0000-4000-a000-${String(i).padStart(12,"0")}`;
const deck={name:"private",owner:"private",cmd:["k0"],cards:Object.fromEntries(Array.from({length:25},(_,i)=>["k"+i,1]))};
const run={manual:true,inputsKey:"private fingerprint",engine:{scoreEvidence:{version:"plan-3.0.0"},plan:{id:"combat"}},
  evidence:{cards:Object.fromEntries(Object.keys(deck.cards).map(key=>[key,{roles:["draw"],evidence:"private text"}]))}};
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
const args={deck,run,oracleCardLookup:key=>({oracle_id:id(Number(key.slice(1))),type_line:key==="k1"?"Basic Land — Forest":"Creature"}),
  randomIndex:()=>0,enabled:true,now:0};
const request=(row,headers={})=>new Request("https://example.invalid",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json",...headers},body:JSON.stringify(row)});
test("maps saved-analysis fields to one aggregate write",async()=>{
  const rows=[];
  const handle=stageRoleHandler({origin,record:async row=>(rows.push(row),true)});
  const opts={...args,storage:storage(),send:async row=>(await handle(request(row))).status===204};
  assert.equal(await submitStageRole(opts),true);
  assert.equal(await submitStageRole(opts),false);
  assert.deepEqual(rows,[{card:id(2),plan:"combat",role:"draw",model:"plan-3.0.0"}]);
});
test("privacy, disabled build, sample decks and storage failure block transport",async()=>{
  for(const params of [{enabled:false},{globalPrivacyControl:true},{deck:{...deck,kind:"sample"}},{storage:{getItem:()=>{throw Error()}}}])
    assert.equal(await submitStageRole({...args,storage:storage(),send:()=>assert.fail(),...params}),false);
});
test("server rejects identity and malformed fields and respects GPC",async()=>{
  const rows=[], handle=stageRoleHandler({origin,record:async row=>(rows.push(row),true)});
  const row={card:id(2),plan:"combat",role:"draw",model:"plan-3.0.0"};
  for(const extra of [{decklist:"forbidden"},{account:"forbidden"},{role:"fabricated"}])
    assert.equal((await handle(request({...row,...extra}))).status,400);
  assert.equal((await handle(request(row,{Cookie:"session=private"}))).status,400);
  assert.equal((await handle(request(row,{Origin:"https://denied.invalid"}))).status,403);
  assert.equal((await handle(request(row,{"Sec-GPC":"1"}))).status,204);
  assert.equal((await handle(request({...row,notes:"x".repeat(280)}))).status,413);
  assert.deepEqual(rows,[]);
});
