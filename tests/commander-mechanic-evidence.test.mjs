import test from "node:test";
import assert from "node:assert/strict";
import {createCommanderEvidenceClassifier} from "../commander-intelligence/strategy-evidence.mjs";
import {buildCommanderIntelligence,buildCommanderIntelligenceAsync} from "../commander-intelligence/v1.mjs";

const catalogMechanics=["Flying","Cycling","Flashback","First strike","Cascade","Scry","Surveil","Connive","Venture into the dungeon","Investigate","Ward"];
const classify=createCommanderEvidenceClassifier([],catalogMechanics);
const support=ot=>classify({n:"Example",ot}).mechanicSupport;
test("actual controller-aware ability cost, mechanic buff, reward and ability grant clauses",()=>{
  const examples=[
    ["Cycling abilities you activate cost {1} less to activate.","Cycling","mechanic-cost"],
    ["Spells with flashback you cast cost {1} less to cast.","Flashback","mechanic-cost"],
    ["Spells you cast with cascade cost {1} less to cast.","Cascade","mechanic-cost"],
    ["Creatures you control with first strike get +1/+1.","First strike","mechanic-buff"],
    ["Creatures with flying you control gain vigilance.","Flying","mechanic-buff"],
    ["Whenever you activate a cycling ability, draw a card.","Cycling","mechanic-trigger"],
    ["Whenever you cast a spell for its flashback cost, create a Treasure token.","Flashback","mechanic-trigger"],
    ["Whenever you cycle a card, draw a card.","Cycling","mechanic-trigger"],
    ["Whenever you cast a spell with cascade, draw a card.","Cascade","mechanic-trigger"],
    ["Whenever a creature you control with flying attacks, draw a card.","Flying","mechanic-trigger"],
    ["Whenever one or more creatures with first strike you control deal combat damage to a player, draw a card.","First strike","mechanic-trigger"],
    ["Whenever you scry, you may draw a card.","Scry","mechanic-trigger"],
    ["Whenever you venture into the dungeon, create a Treasure token.","Venture into the dungeon","mechanic-trigger"],
    ["Other creatures you control have first strike.","First strike","mechanic-grant"],
    ["Creatures you control have flying.","Flying","mechanic-grant"]
  ];
  for(const [clause,mechanic,id] of examples)assert.deepEqual(support(clause),[{id,mechanic,face:"Example",index:0,clause}],clause);
});
test("self keyword, incidental mention, opposition, negative wording, unobserved keyword and ambiguous vocabulary are not support",()=>{
  for(const clause of [
    "Flying", "Flying (Creatures you control have flying.)",
    "Destroy target creature with flying.", "Creatures with flying can't block.",
    "Cycling abilities opponents activate cost {1} less to activate.",
    "Cycling abilities you activate cost {1} more to activate.",
    "Whenever an opponent cycles a card, draw a card.",
    "Whenever you cycle a card, target opponent draws a card.",
    "Whenever you surveil, you don't draw a card.",
    "Other creatures you control have flying until end of turn.",
    "Whenever you invent a new ability, draw a card.",
    "Whenever you cast a spell with flying-themed art, draw a card.",
    "Flashback-like abilities you activate cost {1} less to activate."
  ])assert.deepEqual(support(clause),[],clause);
  assert.deepEqual(createCommanderEvidenceClassifier([],["Cycling","cycling"])({ot:"Whenever you cycle a card, draw a card."}).mechanicSupport,[]);
  assert.deepEqual(createCommanderEvidenceClassifier([],[])({ot:"Other creatures you control have flying."}).mechanicSupport,[]);
});
test("deduplicates per mechanic and retains actual multi-face provenance",()=>{
  const result=classify({n:"Front // Back",ot:"Creatures you control have flying.",faces:[
    {n:"Front",ot:"Flying"},
    {n:"Back",ot:"Cycling abilities you activate cost {1} less to activate.\nWhenever you cycle a card, draw a card."}
  ]});
  assert.deepEqual(result.mechanicSupport.map(({mechanic,face,index})=>({mechanic,face,index})),[{mechanic:"Cycling",face:"Back",index:1}]);
});
test("same validated catalog and preview pipeline supply the exact mechanic vocabulary, independent of personal deck data",async()=>{
  const a="11111111-1111-1111-1111-111111111111",b="22222222-2222-2222-2222-222222222222",c="33333333-3333-3333-3333-333333333333",d="44444444-4444-4444-4444-444444444444";
  const oracle=(id,name,keywords,oracle_text,type_line="Legendary Creature — Human")=>({oracle_id:id,name,keywords,oracle_text,type_line,legal_commander:"legal",color_identity:["U"]});
  const inputs={
    catalogCards:[oracle(a,"Cycling payoff",[],"Whenever you cycle a card, draw a card."),
      oracle(b,"Noncommander",["Cycling"],"Cycling","Creature — Human"),
      oracle(c,"Actual flying",["Flying"],"Flying"),
      oracle(d,"Preview payoff",[],"Other creatures you control have first strike.")],
    catalogRevision:"20261225100203",releaseAsOf:"2026-12-25",now:Date.parse("2026-12-25T16:00:00Z"),
    releaseCards:[{oid:"55555555-5555-5555-5555-555555555555",n:"Preview",tl:"Creature — Human",ci:["W"],kw:["First strike"],ot:"First strike",relState:"confirmed",reprint:false,preview:true,released:"2027-01-09"}],
    classify:{eligibility:card=>card.tl.startsWith("Legendary")?"solo":"",tags:()=>[],tribes:()=>[],potential:()=>({}),pair:()=>({ok:false})}
  };
  const model=buildCommanderIntelligence(inputs);
  assert.equal(model.mechanicEvidenceVersion,1);
  assert.deepEqual(model.index.mechanicSupport.Cycling,[a]);
  assert.deepEqual(model.index.mechanicSupport["First strike"],[d]);
  assert.equal(model.index.mechanicSupport.Flying,undefined);
  assert.deepEqual(model.index.mechanic.Flying,[c]);
  assert.equal(model.index.mechanic.Cycling,undefined);
  assert.equal(model.rows.find(r=>r.oracleId===a).commanderPopularity,null);
  assert.deepEqual(JSON.parse(JSON.stringify(await buildCommanderIntelligenceAsync(inputs,{sliceMs:1}))),JSON.parse(JSON.stringify(model)));
  const revoked=buildCommanderIntelligence({...inputs,revokedSources:["scryfall"]});
  assert.deepEqual(revoked.rows,[]);assert.equal(Object.keys(revoked.index.mechanicSupport).length,0);
  const partial=buildCommanderIntelligence({...inputs,catalogCards:inputs.catalogCards.filter(row=>row.oracle_id!==b),privateDecks:[{keywords:["Cycling"]}]});
  assert.equal(partial.index.mechanicSupport.Cycling,undefined);
});
