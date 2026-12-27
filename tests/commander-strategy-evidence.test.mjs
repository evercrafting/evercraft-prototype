import test from "node:test";
import assert from "node:assert/strict";
import {createCommanderEvidenceClassifier,STRATEGY_EVIDENCE_TAGS} from "../commander-intelligence/strategy-evidence.mjs";
import {buildCommanderIntelligence,buildCommanderIntelligenceAsync} from "../commander-intelligence/v1.mjs";

const classifyText=createCommanderEvidenceClassifier(["Sliver","Elf","Dwarf","Mouse","Time Lord","Assembly-Worker","Werewolf","Kavu","Rat"]);
const examples=[
 ["counters-plus","Put a +1/+1 counter on target creature."],
 ["counters-minus","Put two -1/-1 counters on target creature."],
 ["proliferate","Whenever you cast a spell, proliferate."],
 ["lifegain","Whenever you gain life, draw a card."],
 ["drain","Each opponent loses 1 life and you gain 1 life."],
 ["landfall","Landfall — Whenever a land enters under your control, draw a card."],
 ["extra-lands","You may play an additional land on each of your turns."],
 ["land-recursion","You may play lands from your graveyard."],
 ["reanimation","Return target creature card from your graveyard to the battlefield."],
 ["blink","Exile another target creature you control, then return it to the battlefield."],
 ["self-mill","Mill three cards."],
 ["opponent-mill","Target opponent mills three cards."],
 ["discard-payoff","Whenever you discard a card, draw a card."],
 ["group-draw","Each player draws two cards."],
 ["auras","Aura spells you cast cost {1} less to cast."],
 ["equipment","Equip abilities you activate cost {1} less to activate."],
 ["enchantments","Whenever you cast an enchantment spell, draw a card."],
 ["legendary","Legendary creatures you control get +1/+1."],
 ["planeswalkers","Planeswalker spells you cast cost {1} less to cast."],
 ["extra-combat","After this phase, there is an additional combat phase."],
 ["extra-turn","When this creature enters, you may take an extra turn after this one."],
 ["tax","Spells your opponents cast cost {1} more to cast."],
 ["cast-limits","Each player can't cast more than one spell each turn."],
 ["steal","Gain control of target creature an opponent controls."],
 ["spell-copy","Copy target instant or sorcery spell."],
 ["permanent-copy","Create a token that's a copy of target creature you control."],
 ["exile-cast","Whenever you cast a spell from exile, draw a card."],
 ["treasure","When this creature attacks, create two Treasure tokens."],
 ["clue","Investigate."],
 ["food","Create two Food tokens."],
 ["blood","Create a Blood token."],
 ["energy","You get {E}{E}."],
 ["experience","You get two experience counters."],
 ["poison","Each opponent gets a poison counter."],
 ["special-cast","Whenever you cast a spell from anywhere other than your hand, draw a card."],
 ["facedown","Face-down creatures you control get +1/+1."]
];
test("every additive reviewed rule has a positive synthetic Oracle evidence fixture",()=>{
 assert.deepEqual(STRATEGY_EVIDENCE_TAGS.map(x=>x.id),examples.map(x=>x[0]));
 for(const [id,ot] of examples){
   const result=classifyText({n:"Example",ot,tl:"Legendary Creature — Rat"});
   assert(result.strategy.some(e=>e.id===id&&e.clause===ot&&e.index===0),id);
 }
});
test("reminder text, incidental targets, opponent benefits, negative mentions and creature type do not invent strategy support",()=>{
 for(const ot of [
  "Flying (Create a Treasure token.)",
  "Destroy target creature with a +1/+1 counter on it.",
  "Destroy target Equipment.",
  "Target opponent creates a Treasure token.",
  "Players can't take an extra turn after this one.",
  "Prevent all damage that would be dealt by Slivers.",
  "Exile target creature you control.",
  "Whenever another creature dies, draw a card.",
  "Create a Sliver creature token.",
  "Destroy target Elf.",
  "Other Slivers you control get -1/-1.",
  "Elf spells you cast cost {2} more to cast.",
  "Whenever another Mouse you control dies, return target creature to its owner's hand."
 ]){
  const result=classifyText({n:"Example",ot,tl:"Legendary Creature — Sliver"});
  assert.deepEqual(result.strategy,[],ot);
  assert.deepEqual(result.typeSupport,[],ot);
 }
});
test("exact controller-aware type evidence expands beyond the original hardcoded tribes",()=>{
 const result=classifyText({n:"Example",ot:"Other Slivers you control get +1/+1.\nWhenever another Mouse you control dies, draw a card.\nElf spells you cast cost {1} less to cast.\nOther Dwarves you control get +1/+1.\nKavu creatures you control gain haste.\nOther Time Lords you control get +1/+1.\nOther Assembly-Workers you control get +1/+1.\nOther Werewolves you control have vigilance."});
 assert.deepEqual(result.typeSupport.map(e=>e.type),["Assembly-Worker","Dwarf","Elf","Kavu","Mouse","Sliver","Time Lord","Werewolf"]);
 assert(result.typeSupport.every(e=>e.clause.includes("control")||e.clause.includes("spells you cast")));
});
test("multiface evidence retains actual face identity and is not duplicated against combined text",()=>{
 const result=classifyText({n:"Front // Back",ot:"Create two Food tokens.",faces:[{n:"Front",ot:""},{n:"Back",ot:"Create two Food tokens."}]});
 assert.deepEqual(result.strategy.map(({id,face,index})=>({id,face,index})),[{id:"food",face:"Back",index:1}]);
});
test("new strategy and type-support facets enrich the same public projection, preserving base values and source restrictions",async()=>{
 const a="11111111-1111-1111-1111-111111111111",b="22222222-2222-2222-2222-222222222222";
 const rows=[
  {oracle_id:a,name:"Commander",type_line:"Legendary Creature — Human",legal_commander:"legal",color_identity:["W"],oracle_text:"Other Kavu creatures you control get +1/+1.\nCreate a Food token.",keywords:[]},
  {oracle_id:b,name:"Noncommander",type_line:"Creature — Kavu",legal_commander:"legal",color_identity:["G"],oracle_text:"",keywords:[]}
 ];
 const inputs={catalogCards:rows,catalogRevision:"20261225100203",now:Date.parse("2026-12-25T16:00:00Z"),
   classify:{eligibility:card=>card.tl.startsWith("Legendary")?"solo":"",tags:()=>["Tokens"],tribes:()=>["Human"],potential:()=>({high:true,evidence:[]}),pair:()=>({ok:false})}};
 const m=buildCommanderIntelligence(inputs);
 assert.equal(m.rows.length,1);
 assert.deepEqual(m.rows[0].strategies,["Food production","Tokens"]);
 assert.deepEqual(m.rows[0].tribalAffinity,["Human","Kavu"]);
 assert.deepEqual(m.rows[0].tribalEvidence.map(e=>e.type),["Kavu"]);
 assert.deepEqual(m.index.tribalSupport.Kavu,[a]);
 assert.equal(m.rows[0].commanderPopularity,null);
 assert.equal(m.rows[0].buildAround,true);
 const asyncM=await buildCommanderIntelligenceAsync(inputs,{sliceMs:1});
 assert.deepEqual(JSON.parse(JSON.stringify(asyncM)),JSON.parse(JSON.stringify(m)));
 assert.equal(buildCommanderIntelligence({...inputs,revokedSources:["scryfall"]}).rows.length,0);
});
