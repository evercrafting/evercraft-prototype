const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const vm = require("node:vm");
const coach = require("../game-night-coach.js");

assert.equal(coach.deckIntent("What is commander tax?"), "rules");
assert.equal(coach.deckIntent("CR 903.8"), "rules");
assert.equal(coach.deckIntent("903.8"), "rules");
assert.equal(coach.deckIntent("How does trample work?"), "rules");
assert.deepEqual(coach.ruleReferences("How does trample work?"),["702.19b"]);
assert.deepEqual(coach.swapRequest("Should I add more ramp?"),{});
assert.deepEqual(coach.swapRequest("Should I add Sol Ring?"),{add:"Sol Ring"});
assert.equal(coach.deckIntent("What infinite combos are in this deck?"), "combos");
assert.equal(coach.deckIntent("How do I stop an opponent's combo?"), "play");
assert.equal(coach.deckIntent("Are there any alternatives?", ["What should I cut?"]), "swaps");
assert.equal(coach.deckIntent("What are my deck’s biggest weaknesses?"), "overview");
assert.equal(coach.cardNameMatches("Virtue of Persistence // Locthwain Scorn","Locthwain Scorn"),true);
assert.equal(coach.namedDeckCards("Should I cut Dark Prophecy?",[{n:"Dark Prophecy"},{n:"Dark Prophecy II"}]).length,1);
assert.deepEqual(coach.roleGaps({draw:4,ramp:8},{draw:10,ramp:10}).map(gap=>gap.label),["Card draw","Ramp"]);

const cut={n:"Dark Prophecy",s:"dark-prophecy",mv:3,tl:"Enchantment",ot:"Whenever a creature you control dies, you draw a card and you lose 1 life."};
const swaps=[
  {add:"Legal replacement",cut:cut.n,delta:1,afterBracket:3,evidence:"Keeps the draw role."},
  {add:"Bracket increase",cut:cut.n,delta:3,afterBracket:4},
  {add:"Unscored replacement",cut:cut.n,afterBracket:3},
  {add:"Other replacement",cut:"Different card",delta:2,afterBracket:3},
];
const deck={cards:{[cut.s]:1},cmd:[]};
const run={manual:true,bracket:3,engine:{}};
const context=vm.createContext({
  EvercraftGameNight:coach, Ht:()=>"current", ue:()=>run, Ve:()=>[{c:cut}],
  upgradeEvidenceRows:()=>swaps, upgradeEvidenceCard:()=>({usd:4,mv:2}), upgradeRoleEvidence:()=>["card draw"],
  upgradeSwapTrade:()=>"Keeps one draw source.", ne:items=>items.join(", "), xe:price=>"$"+price.toFixed(2),
});
const app=readFileSync("app.js","utf8");
vm.runInContext(app.slice(app.indexOf("function matchesUpgradeFilters("),app.indexOf('I["upgrade-page"]')),context);
vm.runInContext(app.slice(app.indexOf("function caesarDeckStep"),app.indexOf("function askCaesar")),context);

(async()=>{
  let result=await context.caesarGroundedReview({text:"What should I cut for Legal replacement?"},deck,[]);
  assert.match(result.advice[0].title,/Legal replacement/);
  assert.equal(result.advice.length,2);
  assert.match(result.advice[0].body,/draw role/);
  result=await context.caesarGroundedReview({text:"Replace Dark Prophecy with Bracket increase?"},deck,[]);
  assert.match(result.advice[0].title,/No checked swap/);
  result=await context.caesarGroundedReview({text:"Should I add Sol Ring?"},deck,[]);
  assert.match(result.advice[0].title,/No checked swap/);
  result=await context.caesarGroundedReview({text:"Replace Dark Prophecy with Legal replacement?"},deck,[]);
  assert.match(result.advice[0].title,/Legal replacement.*Dark Prophecy/);
  result=await context.caesarGroundedReview({text:"Under $3."},deck,["What should I cut for Legal replacement?"]);
  assert.match(result.advice[0].title,/No checked swap/);
  result=await context.caesarGroundedReview({text:"Under $5."},deck,["What should I cut for Legal replacement?"]);
  assert.match(result.advice[0].body,/Estimated purchase price: \$4.00/);
  result=await context.caesarGroundedReview({text:"Lower mana value"},deck,["What should I cut for Legal replacement?"]);
  assert.match(result.advice[0].title,/Legal replacement/);
  result=await context.caesarGroundedReview({text:"What does Dark Prophecy do?"},deck,[]);
  assert.match(result.advice[0].evidence[0].oracle,/creature you control dies/);
  context.Ht=()=>"stale";
  result=await context.caesarGroundedReview({text:"What cards should I add or cut?"},deck,[]);
  assert.match(result.advice[0].title,/Analyze the saved deck/);
  context.deckInfiniteCombos=()=>[{id:"fixture",cards:["Dark Prophecy","Other card"],detail:"Documented result",prerequisites:["Required setup"]}];
  context.EvercraftComboCheck={guides:{}};
  result=await context.caesarGroundedReview({text:"Show infinite combos"},deck,[]);
  assert.match(result.advice[0].body,/Required setup/);
  context.deckInfiniteCombos=()=>[];
  result=await context.caesarGroundedReview({text:"Show infinite combos"},deck,[]);
  assert.match(result.advice[0].title,/No documented match/);
  context.de=()=>({ok:false,fix:"Add one card.",issues:[{msg:"Deck size",detail:"99 cards saved."}]});
  result=await context.caesarGroundedReview({text:"Is my deck legal?"},deck,[]);
  assert.equal(result.advice[1].body,"99 cards saved.");
  context.as=async()=>{throw Error("Unavailable")};
  result=await context.caesarGroundedReview({text:"CR 903.8"},deck,[]);
  assert.match(result.advice[0].title,/unavailable/);
  console.log("Caesar routes supported questions and rejects stale, unscored, and bracket-increasing swaps.");
})().catch(error=>{console.error(error);process.exitCode=1});
