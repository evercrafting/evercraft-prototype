import assert from "node:assert/strict";
import {test} from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {gzipSync,gunzipSync} from "node:zlib";
import {buildCommanderIntelligence, buildCommanderIntelligenceAsync, COLOR_IDENTITIES, colorIdentity} from "../commander-intelligence/v1.mjs";

// Use the actual existing eligibility, pairing, strategy and potential engine,
// not a second implementation or a mocked "legal" bit.
const app=fs.readFileSync(new URL("../app.js",import.meta.url),"utf8");
const take=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const env={currentCommanderRuntime:()=>null,releaseDay:v=>Date.parse(v),todayReleaseDay:()=>Date.parse("2026-12-25")};
vm.createContext(env);
vm.runInContext(take("function commanderLegalFor","function currentCommanderPlayProfile")+
  take("function we(e)","function er(e)")+
  take("function yt(e)","function Ft(e)")+
  take("const commanderSamples=","function commanderLocalPool"),env);
const classify={eligibility:env.commanderEligibility,tags:env.commanderTags,tribes:env.commanderTribeTerms,potential:env.commanderPotential,pair:env.nr};
const clock=Date.parse("2026-12-25T16:00:00Z");
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const oracle=(n,overrides={})=>({name:`Card ${n}`,oracle_id:uuid(n),type_line:"Legendary Creature — Time Lord Doctor",legal_commander:"legal",color_identity:["U","R"],oracle_text:"Whenever this creature attacks, draw a card.",keywords:["Flying"],cmc:3, ...overrides});
const feed=(n,overrides={})=>({n:`Card ${n}`,oid:uuid(n),tl:"Legendary Creature — Human",legal:"pending_release",ci:["W"],kw:[],ot:"",preview:true,relState:"confirmed",reprint:false,released:"2027-01-09",...overrides});
const full=(rows)=>[...rows,...Array.from({length:20000-rows.length},(_,i)=>oracle(100+i,{type_line:"Artifact",name:"Other "+i}))];
const build=(catalogCards,releaseCards=[],overrides={})=>buildCommanderIntelligence({catalogCards,releaseCards,
    catalogRevision:"20261225100203",releaseAsOf:"2026-12-25",rulesVerifiedAt:"2026-12-25T10:00:00Z",now:clock,classify,...overrides});
const plain=x=>JSON.parse(JSON.stringify(x));
test("all 32 exact identities, including colorless, and no malformed colors",()=>{
  assert.equal(new Set(COLOR_IDENTITIES).size,32);
  assert.equal(colorIdentity([]),"C");
  assert.equal(colorIdentity(["R","W","G","B","U"]),"WUBRG");
  for(const colors of [["WU"],[""],["C"],["W","W"],null])assert.equal(colorIdentity(colors),null);
  assert.equal(Object.keys(build([]).index.colorIdentity).length,32);
});
test("actual eligibility, oracle identity, all observed subtype and keyword facets; never a universal bracket or rank",()=>{
  const model=build([oracle(1),oracle(2,{type_line:"Legendary Artifact"}),oracle(3,{type_line:"Legendary Artifact — Vehicle",power:"4",toughness:"4"}),oracle(4,{type_line:"Legendary Enchantment — Background"}),oracle(5,{legal_commander:"banned"}),oracle(6,{type_line:"Legendary Creature — Sliver",color_identity:[],keywords:["Changeling","Myriad"]})]);
  assert.deepEqual(model.rows.map(r=>r.oracleId),[uuid(1),uuid(3),uuid(4),uuid(6)]);
  const card=model.rows[0];assert.deepEqual(card.creatureTypes,["Doctor","Time Lord"]);
  assert.deepEqual(card.strategies,["Card draw","Combat"]);
  assert.deepEqual(model.index.creatureType.Sliver,[uuid(6)]);
  assert.deepEqual(model.index.mechanic.Myriad,[uuid(6)]);
  assert.deepEqual(model.index.colorIdentity.C,[uuid(6)]);
  assert.equal(card.commanderPopularity,null);assert.equal(card.overallCardPopularity,null);
  assert(!Object.hasOwn(card,"bracket"));assert.equal(model.external.competitiveMeta.data,null);
  assert.equal(model.sources.catalog.coverage,"partial");
});
test("duplicates and invalid identity do not invent complete coverage",()=>{
  const m=build([oracle(1),oracle(1,{name:"conflict"}),oracle(2,{oracle_id:"bad"}),oracle(3)]);
  assert.deepEqual(m.rows.map(r=>r.oracleId),[uuid(3)]);
  assert.equal(m.sources.catalog.coverage,"partial");
});
test("confirmed non-reprint previews and new releases: no reprint date, future promotion, or duplicate identity",()=>{
  const m=build([oracle(1),oracle(2)],[
    feed(1,{preview:false,legal:"legal",released:"2026-12-23",reprint:false}),
    feed(2,{preview:false,legal:"legal",released:"2026-12-24",reprint:true}),
    feed(3),feed(4,{relState:"unconfirmed"}),feed(5,{preview:false,legal:"legal",released:"2026-12-25"}),
    feed(6,{released:"2026-12-22"}),feed(7),feed(7,{released:"2027-01-11"}),
    feed(1)
  ]);
  assert.deepEqual(m.recent,[uuid(5),uuid(1)]);
  assert.deepEqual(m.upcoming,[uuid(3)]);
  assert.equal(m.rows.find(r=>r.oracleId===uuid(2)).firstReleaseDate,null);
  assert(!m.rows.find(r=>r.oracleId===uuid(6)));
});
test("last verified snapshots retain rows with honest outdated timestamp; unknown revision is not current",()=>{
  let m=build([oracle(1)],[],{catalogRevision:"20261220100203",rulesVerifiedAt:"2026-12-20T10:00:00Z"});
  assert.equal(m.rows.length,1);assert.equal(m.sources.catalog.status,"stale");
  assert.equal(m.sources.rules.status,"stale");
  assert.equal(m.pairing(uuid(1),uuid(2)).valid,null);
  m=build([oracle(1)],[],{catalogRevision:"20261325100203"});
  assert.equal(m.sources.catalog.status,"unavailable");assert.equal(m.rows.length,0);
});
test("legal pairs re-use real rules on-demand; no preview, duplicate or unverified policy admission",()=>{
  const rows=full([oracle(1,{oracle_text:"Partner"}),oracle(2,{oracle_text:"Partner",color_identity:["G"]}),oracle(3)]);
  const m=build(rows);
  assert.equal(m.sources.catalog.coverage,"complete");
  assert.equal(m.pairing(uuid(1),uuid(2)).valid,true);
  assert.equal(m.pairing(uuid(1),uuid(2)).colorIdentity,"URG");
  assert.equal(m.pairing(uuid(1),uuid(3)).valid,false);
  assert.equal(m.pairing(uuid(1),uuid(1)).valid,false);
  const unverified=build(rows,[],{rulesVerifiedAt:null});
  assert.equal(unverified.pairing(uuid(1),uuid(2)).valid,null);
});
test("same public input always yields same output; private contextual keys ignored and source rank never leaked",()=>{
  const input=[oracle(1,{edhrec_rank:1,score:100,bracket:5})];
  const a=build(input),b=build(input,[],{privateDecks:[{commander:uuid(1),count:90000}]});
  assert.deepEqual(plain(a),plain(b));
  assert.equal(JSON.stringify(a).includes("edhrec_rank"),true); // reason explains exclusion
  assert.equal(a.rows[0].overallCardPopularity,null);
  assert.equal(a.external.commanderPopularity.status,"authorization-required");
});
test("known source revocation wins over cached data and emits no public rows",()=>{
  for(const source of ["scryfall","wizards"]){
    const m=build([oracle(1)], [feed(2)], {revokedSources:[source]});
    assert.equal(m.rows.length,0);
    assert.equal(m.sources.catalog.status,"revoked");
    assert.equal(m.sources.releases.status,"revoked");
    assert.equal(m.sources.catalog.revision,null);
    assert.deepEqual(m.recent,[]);assert.deepEqual(m.upcoming,[]);
  }
  assert.throws(()=>build([],[],{revokedSources:["unknown"]}));
});

test("foreground projection yields bounded work and cancels stale route generations",async()=>{
  const inputs={catalogCards:full([oracle(1)]),catalogRevision:"20261225100203",releaseAsOf:"2026-12-25",now:clock,classify};
  let yields=0;
  const asyncModel=await buildCommanderIntelligenceAsync(inputs,{sliceMs:1,yieldControl:async()=>{yields++;}});
  assert(yields>0);assert.deepEqual(plain(asyncModel),plain(buildCommanderIntelligence(inputs)));
  const controller=new AbortController();
  await assert.rejects(buildCommanderIntelligenceAsync(inputs,{sliceMs:1,signal:controller.signal,yieldControl:async()=>controller.abort()}),{name:"AbortError"});
});

test("existing publishers preserve P/T and their previous artifact shapes without another request",()=>{
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),"evercraft-intelligence-"));
  try{
    const cards=Array.from({length:20000},(_,i)=>({
      name:"Synthetic "+i,oracle_id:uuid(i),type_line:"Legendary Artifact — Vehicle",
      games:["paper"],legalities:{commander:"legal"},color_identity:["W"],keywords:[],
      ...(i===1?{power:"*",toughness:"4",edhrec_rank:999}:{}),
      ...(i===2?{card_faces:[{name:"Face A",type_line:"Legendary Artifact — Vehicle",power:"3",toughness:"5",oracle_text:""},{name:"Face B",type_line:"Land"}]}:{})
    }));
    const input=path.join(scratch,"input.jsonl.gz");
    fs.writeFileSync(input,gzipSync(cards.map(c=>JSON.stringify(c)).join("\n")));
    const output=path.join(scratch,"catalog");
    execFileSync("python3",["scripts/build-upgrade-catalog.py",input,output]);
    const shards=Array.from({length:6},(_,i)=>JSON.parse(gunzipSync(fs.readFileSync(path.join(output,"upgrade-catalog-"+i+".bin"))))).flat();
    assert.equal(shards.length,20000);
    const one=shards.find(r=>r.oracle_id===uuid(1)),two=shards.find(r=>r.oracle_id===uuid(2));
    assert.equal(one.power,"*");assert.equal(one.toughness,"4");assert.equal(one.edhrec_rank,999);
    assert.equal(two.faces[0].power,"3");assert(!Object.hasOwn(two.faces[1],"power"));
    const preview={...cards[2],id:uuid(50000),set:"tst",set_name:"Synthetic set",layout:"transform",collector_number:"1",
      released_at:"2027-01-09",preview:{previewed_at:"2026-12-24"},scryfall_uri:"https://scryfall.com/card/tst/1",reprint:false};
    const fixture=path.join(scratch,"preview.json");fs.writeFileSync(fixture,JSON.stringify([preview]));
    const feedOutput=path.join(scratch,"release");
    execFileSync("python3",["scripts/sync-card-data.py",feedOutput,"--fixture",fixture,"--date","2026-12-25"]);
    const feed=JSON.parse(fs.readFileSync(path.join(feedOutput,"releases.json")));
    assert.equal(feed.schema,1);assert.equal(feed.previews[0].card.pt,"3/5");
    assert.equal(feed.previews[0].card.faces[0].pt,"3/5");
    assert(!Object.hasOwn(feed.previews[0].card.faces[1],"pt"));
  }finally{fs.rmSync(scratch,{recursive:true,force:true});}
});
