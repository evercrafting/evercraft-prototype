import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {buildCommanderIntelligence} from "../commander-intelligence/v1.mjs";

// Actual existing rules/eligibility/partner parser; no duplicated rule engine.
const app=fs.readFileSync(new URL("../app.js",import.meta.url),"utf8");
const take=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const now=Date.parse("2026-12-25T16:00:00Z");
const env={currentCommanderRuntime:()=>null,releaseDay:v=>Date.parse(v),todayReleaseDay:()=>Date.parse("2026-12-25")};
vm.createContext(env);
vm.runInContext(take("function commanderLegalFor","function currentCommanderPlayProfile")+
  take("function we(e)","function er(e)")+
  take("function Nt(e)","function ea(e)")+
  take("function yt(e)","function Ft(e)")+
  take("const commanderSamples=","function commanderLocalPool"),env);
const classify={eligibility:env.commanderEligibility,tags:env.commanderTags,tribes:env.commanderTribeTerms,potential:env.commanderPotential,pair:env.nr};
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const card=(n,name,oracle_text,color_identity=["W"],extra={})=>({oracle_id:uid(n),name,type_line:"Legendary Creature — Human",legal_commander:"legal",color_identity,oracle_text,keywords:[],...extra});
const cards=[
  card(1,"Generic One","Partner",["W"]),card(2,"Generic Two","Partner",["U"]),
  card(3,"Named Alpha","Partner with Named Beta"),card(4,"Named Beta","Partner with Named Alpha",["G"]),
  card(5,"The Test Doctor","",["U"],{type_line:"Legendary Creature — Time Lord Doctor"}),
  card(6,"The Companion","Doctor's companion",["R"]),
  card(7,"Test Background","",["G"],{type_line:"Legendary Enchantment — Background"}),
  card(8,"Background Chooser","Choose a Background"),
  card(9,"Friend One","Friends forever"),card(10,"Friend Two","Friends forever",["B"]),
  card(11,"Not Exact Doctor","",["U"],{type_line:"Legendary Creature — Human Time Lord Doctor"}),
  card(12,"Banned Partner","Partner",["W"],{legal_commander:"banned"}),
  card(13,"Named Maven // Mirror","Partner with Wrong Face",["W"],{
    type_line:"Legendary Creature — Human // Legendary Creature — Human",faces:[
     {name:"Named Maven",type_line:"Legendary Creature — Human",oracle_text:"Partner with Named Ally"},
     {name:"Mirror",type_line:"Legendary Creature — Human",oracle_text:"Partner with Wrong Face"}
    ]}),
  card(14,"Named Ally","Partner with Named Maven",["G"]),
  card(15,"Wrong Face","Partner with Mirror",["W"]),
  card(16,"Generic Reverse // Back","Partner",["W"],{faces:[
    {name:"Generic Reverse",type_line:"Legendary Creature — Human",oracle_text:""},
    {name:"Back",type_line:"Legendary Creature — Human",oracle_text:"Partner"}
  ]}),
  card(17,"Colorless Partner","Partner",[])
];
const full=[...cards,...Array.from({length:20000-cards.length},(_,i)=>card(100+i,"Noncommander "+i,"",[],{type_line:"Artifact"}))];
// The banned row is excluded by the real publisher before admission into its
// Commander-legal Oracle catalog. Keep a separate fixture for partial coverage.
const legal=full.filter(x=>x.legal_commander==="legal");
legal.push(card(30000,"Extra Noncommander","",[],{type_line:"Artifact"}));
const publishedFeed=(n,preview,released)=>({n:"Release "+n,oid:uid(n),tl:"Legendary Creature — Human",legal:preview?"pending_release":"legal",ci:["R"],kw:[],ot:"Partner",preview,relState:"confirmed",reprint:false,released});
const args={catalogCards:legal,catalogRevision:"20261225100203",releaseAsOf:"2026-12-25",rulesVerifiedAt:"2026-12-25T10:00:00Z",now,classify,releaseCards:[publishedFeed(20,true,"2027-01-09"),publishedFeed(21,false,"2026-12-25")]};
const model=buildCommanderIntelligence(args);
const query=(m,n,opts={})=>m.partnerCandidates(uid(n),{isCurrent:()=>true,clock:()=>now,...opts});
const ids=result=>result.candidates.map(x=>x.oracleId).sort();

test("on-demand exact legal partners across all supported pairing mechanics, including solo Doctor and pair-only Background",async()=>{
 assert.equal(model.rows.find(r=>r.oracleId===uid(5)).eligibility,"solo");
 assert.deepEqual(ids(await query(model,1)),[uid(2),uid(17),uid(21)]);
 assert.deepEqual(ids(await query(model,3)),[uid(4)]);
 assert.deepEqual(ids(await query(model,5)),[uid(6)]);
 assert.deepEqual(ids(await query(model,6)),[uid(5)]);
 assert.deepEqual(ids(await query(model,7)),[uid(8)]);
 assert.deepEqual(ids(await query(model,8)),[uid(7)]);
 assert.deepEqual(ids(await query(model,9)),[uid(10)]);
 assert.deepEqual(ids(await query(model,11)),[]);
 const result=await query(model,8);
 assert.equal(result.status,"current");
 assert.equal(result.candidates[0].rule,"702.124k");
 assert.equal(result.candidates[0].label,"Choose a Background");
 assert.equal(result.candidates[0].combinedColorIdentity,"WG");
 assert.deepEqual((await query(model,20)).candidates,null);
});
test("front-face named partner works, back-face ability and combined display name cannot authorize pairing",async()=>{
 assert.equal(model.pairing(uid(13),uid(14)).valid,true);
 assert.equal(model.pairing(uid(13),uid(15)).valid,false);
 assert.equal(model.pairing(uid(16),uid(1)).valid,false);
 assert.deepEqual(ids(await query(model,13)),[uid(14)]);
 assert.deepEqual(ids(await query(model,16)),[]);
 assert.equal(model.rows.find(r=>r.oracleId===uid(13)).name,"Named Maven // Mirror");
});
test("exact combined color identity, deterministic ordering, no popularity score, and parity with the existing pair callback",async()=>{
 const all=await query(model,1);
 assert.equal(all.status,"current");
 assert.deepEqual(ids(await query(model,1,{combinedColorIdentity:"WU"})),[uid(2)]);
 assert.deepEqual(ids(await query(model,1,{combinedColorIdentity:"W"})),[uid(17)]);
 assert.deepEqual(ids(await query(model,1,{combinedColorIdentity:"WR"})),[uid(21)]);
 for(const c of all.candidates){
  const p=model.pairing(uid(1),c.oracleId);
  assert.equal(p.valid,true);
  assert.equal(p.rule,c.rule);
  assert.equal(p.colorIdentity,c.combinedColorIdentity);
  assert.equal(Object.hasOwn(c,"score"),false);
 }
 assert.deepEqual(all.candidates.map(c=>c.name),all.candidates.map(c=>c.name).sort((a,b)=>a.localeCompare(b,"en")));
 await assert.rejects(query(model,1,{combinedColorIdentity:"UW"}),TypeError);
});
test("trusted current generation, partial catalog, expired rules and withdrawn sources withhold options instead of false empty results",async()=>{
 assert.equal((await model.partnerCandidates(uid(1))).candidates,null);
 assert.equal((await query(model,1,{isCurrent:()=>false})).status,"unavailable");
 assert.equal((await query(model,1,{clock:()=>now+2*86400000})).candidates,null);
 const partial=buildCommanderIntelligence({...args,catalogCards:legal.slice(0,17)});
 assert.equal((await query(partial,1)).candidates,null);
 const revoked=buildCommanderIntelligence({...args,revokedSources:["scryfall"]});
 assert.equal((await query(revoked,1)).candidates,null);
 const stale=buildCommanderIntelligence({...args,releaseAsOf:"2026-12-22"});
 const result=await query(stale,1);
 assert.equal(result.status,"partial");
 assert.deepEqual(ids(result),[uid(2),uid(17)]);
 assert.equal((await query(stale,21)).candidates,null);
});
test("cancel stale route mid-scan and invalidate source generation on a cooperative yield",async()=>{
 let current=true,yields=0;
 const stale=await query(model,1,{isCurrent:()=>current,sliceMs:.00001,yieldControl:async()=>{yields++;current=false;}});
 assert(yields>0);
 assert.equal(stale.status,"unavailable");assert.equal(stale.candidates,null);
 const controller=new AbortController();
 await assert.rejects(query(model,1,{signal:controller.signal,sliceMs:.00001,yieldControl:async()=>controller.abort()}),{name:"AbortError"});
});
