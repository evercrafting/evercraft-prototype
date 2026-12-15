const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");

const app = readFileSync("app.js", "utf8");
const card = (s, n, mv, ot, extra = {}) => ({
  s, n, mv, ot, tl: "Enchantment", legal: "legal", ci: ["B"], ...extra,
});
const prophecy = card("dark-prophecy", "Dark Prophecy", 3,
  "Whenever a creature you control dies, you draw a card and you lose 1 life.");
const liliana = card("liliana-dreadhorde-general", "Liliana, Dreadhorde General", 6,
  "Whenever a creature you control dies, draw a card.\n+1: Create a 2/2 black Zombie creature token.",
  { tl: "Legendary Planeswalker — Liliana" });
const otherCut = card("filler", "Filler", 5, "");
const commander = card("sephiroth-fabled-soldier", "Sephiroth, Fabled SOLDIER", 3, "");
const database = [prophecy, liliana, otherCut, commander];
const deck = { cmd: [commander.s], cards: { [commander.s]: 1, [prophecy.s]: 1, [otherCut.s]: 1 } };
const context = vm.createContext({
  Ce: value => value.roles || [], _e: { draw: "Card draw" }, ne: values => values.join(", "),
  V: {}, ue: () => null, h: { prefs: { noInfinite: true } }, te: {},
  ee: id => database.find(value => value.s === id),
  Cn: name => database.find(value => value.n === name),
  Ve: cards => database.filter(value => cards[value.s]).map(c => ({c})),
  Ft: cards => cards.flatMap(value => value.ci),
  upgradeEvidenceCard: entry => database.find(value => value.n === entry.name),
  upgradeComboIssues: () => [],
});
function load(start, end) {
  vm.runInContext(app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start))), context);
}
load("function upgradeRoleEvidence(", "function cardsDoubleCommanderDeaths");
context.cardsDoubleCommanderDeaths = () => false;
context.upgradeDeckEvidence = () => "Verified interaction";
load("function upgradePlanRoles(", "const synergyFitsCache");
const { upgradeSwapTrade, upgradeEvidenceRows } = context;
const run = { bracket: 3, evidence: { cards: { [prophecy.s]: {roles: ["draw"]} } }, engine: {
  synergyEvidenceVersion: 2,
  synergyCandidates: [{
    name: liliana.n, cut: prophecy.n, delta: 1.1, afterBracket: 3,
    alternatives: [{ cut: otherCut.n, delta: .8, afterBracket: 3 }],
  }],
} };
const trade = upgradeSwapTrade({ out: prophecy, inC: liliana }, run, deck);
assert.match(trade, /Both draw on creature deaths/);
assert.match(trade, /no life cost/);
assert.match(trade, /Mana value 3 → 6/);
assert.doesNotMatch(trade, /no matching tag for card draw/);
assert.equal(upgradeEvidenceRows(deck, run).length, 1);
assert.equal(upgradeEvidenceRows(deck, run)[0].cut, otherCut.n);
assert.equal(upgradeEvidenceRows({ ...deck, protect: [otherCut.s] }, run).length, 0);
const earlyDraw = card("early-draw", "Early draw", 2, liliana.ot);
database.push(earlyDraw);
run.engine.synergyCandidates = [{ name: earlyDraw.n, cut: prophecy.n, delta: .7, afterBracket: 3 }];
assert.equal(upgradeEvidenceRows(deck, run)[0].cut, prophecy.n);
const anotherEarlyDraw = card("another-early-draw", "Another early draw", 3, liliana.ot);
const secondLateDraw = card("second-late-draw", "Second late draw", 5, liliana.ot);
database.push(anotherEarlyDraw,secondLateDraw);
context.E = { ...deck, cards: { ...deck.cards, [earlyDraw.s]: 1, [anotherEarlyDraw.s]: 1 } };
context.b = { qty: context.E.cards };
context._r = () => true;
context.Wi = () => [];
context.Ld = swaps => {
  const draft = { ...context.b.qty };
  for (const { out, inC } of swaps) {
    delete draft[out.s];
    draft[inC.s] = 1;
  }
  return draft;
};
load("function upgradeBatchCoverageIssues(", "function checkedUpgradeDraft(");
const one = { out: prophecy, inC: liliana };
const two = { out: earlyDraw, inC: secondLateDraw };
assert.equal(context.upgradeDraftIssues([one]).length, 0);
assert.match(context.upgradeDraftIssues([one, two]).join(" "), /This batch leaves 1/);
console.log("Early death-draw preservation, legitimate replacement, protected cut, and shared role explanation passed.");

const flexibleDraw = card("flexible-draw", "Flexible draw", 4, "Draw two cards.");
const plainUpgrade = card("plain-upgrade", "Plain upgrade", 4, "");
const drawUpgrade = card("draw-upgrade", "Draw upgrade", 3, "Draw two cards.");
database.push(flexibleDraw, plainUpgrade, drawUpgrade);
const drawDeck = { ...deck, cards: { ...deck.cards, [flexibleDraw.s]: 1 } };
run.engine.synergyCandidates = [
  { name: plainUpgrade.n, cut: flexibleDraw.n, delta: 1, afterBracket: 3 },
  { name: drawUpgrade.n, cut: flexibleDraw.n, delta: .5, afterBracket: 3 },
];
run.engine.roleTargets = { draw: 10 };
run.engine.roleCounts = { draw: 9 };
assert.equal(upgradeEvidenceRows(drawDeck, run)[0].add, drawUpgrade.n);
run.engine.roleCounts = { draw: 13 };
assert.equal(upgradeEvidenceRows(drawDeck, run)[0].add, plainUpgrade.n);
console.log("The same swap ranks differently when a deck has spare draw coverage.");

const engine = readFileSync("evercraft-engine.js", "utf8");
const shortlistContext = vm.createContext({ C: candidate => candidate.roles });
vm.runInContext(engine.slice(engine.indexOf("function recommendationShortlist("), engine.indexOf("function Xa(")), shortlistContext);
const popular = Array.from({length: 110}, (_, index) => ({card: { name: "Draw " + index, roles: ["draw"] }}));
const needed = Array.from({length: 6}, (_, index) => ({card: { name: "Ramp " + index, roles: ["ramp"] }}));
const shortlist = roles => shortlistContext.recommendationShortlist([...popular, ...needed],
  () => 4, () => ["consistent"], () => false, new Set(roles));
assert.equal([...shortlist([])].filter(item => needed.includes(item)).length, 0);
assert.equal([...shortlist(["ramp"])].filter(item => needed.includes(item)).length, 4);
console.log("A scarce role earns shortlist slots even when stronger generic cards fill the budget and focus slots.");


const { gunzipSync } = require("node:zlib");
const bundledOracle = Array.from({length:6}, (_, index)=>
  JSON.parse(gunzipSync(readFileSync("upgrade-catalog-"+index+".bin")))).flat();
const fromCatalog = name => {
  const row = bundledOracle.find(row => row.name === name);
  return card(name.toLowerCase().replace(/[^a-z]+/g,"-"),name,row.cmc,row.oracle_text,{tl:row.type_line,kw:row.keywords});
};
const thrall = fromCatalog("Bladewing's Thrall");
const scourge = fromCatalog("Boneyard Scourge");
const dragon = fromCatalog("Kokusho, the Evening Star");
const tokenMaker = fromCatalog("Dragon Egg");
const falseMatch = card("dragon-spell","Dragon spell",2,"Draw a card.");
database.push(thrall,scourge,dragon,tokenMaker,falseMatch);
assert.equal(context.upgradeRecursionRequirement(thrall),"Dragon");
assert.equal(context.upgradeRecursionRequirement(scourge),"Dragon");
assert.equal(context.supportsUpgradeRecursion(thrall,[falseMatch]),false);
assert.equal(context.supportsUpgradeRecursion(thrall,[dragon]),true);
assert.equal(context.supportsUpgradeRecursion(scourge,[tokenMaker]),true);
assert.equal(context.supportsUpgradeRecursion(thrall,[dragon],dragon.s),false);
const recursionRun = {bracket:3,engine:{synergyEvidenceVersion:2,synergyCandidates:[{
  name:thrall.n,cut:dragon.n,delta:2,afterBracket:3,
  alternatives:[{cut:otherCut.n,delta:1,afterBracket:3}]
}]}};
assert.equal(upgradeEvidenceRows(deck,recursionRun).length,0);
const withDragon={...deck,cards:{...deck.cards,[dragon.s]:1}};
assert.deepEqual(Array.from(upgradeEvidenceRows(withDragon,recursionRun), row=>row.cut),[otherCut.n]);
context.E=withDragon;
context.b={qty:withDragon.cards};
assert.match(context.upgradeDraftIssues([{out:otherCut,inC:thrall},{out:dragon,inC:flexibleDraw}]).join(" "),/needs a Dragon source/);
assert.equal(context.upgradeDraftIssues([{out:otherCut,inC:thrall},{out:dragon,inC:tokenMaker}]).length,0);
assert.match(upgradeSwapTrade({out:otherCut,inC:earlyDraw},run,deck),/Mana value 5 → 2/);
console.log("Actual catalog text gates Dragon-dependent recursion, preserves enablers in a batch, and explains mana changes.");

context.quoteUSD=quote=>quote?.currency==="USD"?quote.amount:null;
context.recommendationQuote=card=>({currency:"USD",amount:card.usd});
load("function matchesUpgradeFilters(", 'I["upgrade-page"]');
const budget = price => context.matchesUpgradeFilters({inC:{usd:price}},{budget:5,goal:"all"});
assert.equal(budget(5),true);
for(const price of [5.01,null,"",-1,Infinity])assert.equal(budget(price),false);


const firstRamp=card("first-ramp","First ramp",2,"",{roles:["ramp"]});
const secondRamp=card("second-ramp","Second ramp",2,"",{roles:["ramp"]});
const plain=card("plain","Plain replacement",3,"");
const extraPlain=card("extra-plain","Extra replacement",3,"");
database.push(firstRamp,secondRamp,plain,extraPlain);
context._e.ramp="Ramp";
const rampDeck={cmd:[],cards:{[firstRamp.s]:1,[secondRamp.s]:1}};
const rampRun={bracket:3,engine:{roleCounts:{ramp:2},roleTargets:{ramp:8},synergyEvidenceVersion:2,
  synergyCandidates:[{name:plain.n,cut:firstRamp.n,afterBracket:3,delta:2}]}};
const rampSwaps=[{out:firstRamp,inC:plain},{out:secondRamp,inC:extraPlain}];
assert.equal(context.upgradeBatchCoverageIssues(rampSwaps.slice(0,1),rampDeck,rampDeck.cards,rampRun).length,0);
assert.match(context.upgradeBatchCoverageIssues(rampSwaps,rampDeck,rampDeck.cards,rampRun).join(" "),/one ramp source/);
assert.match(upgradeSwapTrade(rampSwaps[0],rampRun,rampDeck),/ramp \(2 → 1, plan target 8\)/);
rampRun.engine.roleCounts.ramp=1;
assert.equal(upgradeEvidenceRows({...rampDeck,cards:{[firstRamp.s]:1}},rampRun).length,0);
context.E={cmd:[],cards:{[thrall.s]:1,[dragon.s]:1}};
context.b={qty:context.E.cards};
assert.match(context.upgradeDraftIssues([{out:dragon,inC:plain}]).join(" "),/needs a Dragon source/);
console.log("Deck role targets, last-source swaps, combined cuts, and existing enablers verified.");

const priceStart=app.indexOf("function Fr(swap)");
vm.runInContext(app.slice(priceStart,app.indexOf("\n}",priceStart)+2),context);
context.pn=card=>card.printingPrice;
assert.equal(context.Fr({out:{},inC:{usd:2}}),null);
assert.equal(context.Fr({out:{printingPrice:0,usd:8},inC:{usd:2}}),2);
load("function checkedUpgradeDraft(", "let activeUpgradeReview=");
const before={};
const after={};
const liveSwap={out:firstRamp,inC:plain};
Object.assign(context,{h:{...context.h,cardDB:{}},b:{qty:before},ga:key=>key==="live"?liveSwap:null,
  upgradeDraftIssues:()=>[],Ld:()=>after,de:()=>({ok:true,issues:[]}),Ge:()=>({trade:""}),o:String,xe:String});
const unavailable=context.checkedUpgradeDraft(["old","live"]);
assert.match(unavailable.issues.join(" "),/no longer available/);
assert.equal(unavailable.draft,undefined,"No partial proposal for stale selections");
const preview=context.checkedUpgradeDraft(["live"]);
assert.equal(preview.draft,after);
assert.equal(context.b.qty,before,"Review never mutates the working list");

load("function upgradeBatchCoverageIssues(", "function checkedUpgradeDraft(");
load("function Ld(", "function Wi(");
const alternate={...plain,s:"alternate",oid:"oracle-same"};
const namesake={...firstRamp,oid:"oracle-same"};
assert.equal(context.allowedUpgradeCandidate({},alternate,{cards:{}},["B"],new Set([namesake.oid])),false);
context.E={cmd:[],cards:{[firstRamp.s]:1,[secondRamp.s]:1,[dragon.s]:1,[thrall.s]:1}};
context.b={qty:context.E.cards};
context.ue=()=>({bracket:3});
context.isDeckGameChanger=entry=>[dragon.s,thrall.s,plain.s,extraPlain.s].includes(entry.s);
assert.equal(context.upgradeDraftIssues([{out:firstRamp,inC:plain}]).length,0);
assert.match(context.upgradeDraftIssues([{out:firstRamp,inC:plain},{out:secondRamp,inC:extraPlain}]).join(" "),/4 total Game Changers/);
assert.match(context.upgradeDraftIssues([{out:firstRamp,inC:alternate},{out:secondRamp,inC:{...alternate,s:"duplicate-alias"}}]).join(" "),/already appears/);
const catalogContext=vm.createContext({
  ee:()=>({s:"existing",tl:"Creature",ot:"Old text",legal:"legal",remote:{normal:"saved-art"}}),
  nt:name=>name.toLowerCase(),Cn:()=>null,
  recommendationCardMap:new Map([["Existing",{type_line:"Creature",oracle_text:"New text",oracle_id:"published-id"}]])
});
vm.runInContext(app.slice(app.indexOf("function recommendationCardFields("), app.indexOf("// Wizards’ October")),catalogContext);
const compact=catalogContext.upgradeEvidenceCard({name:"Existing",catalog:true,price:0});
assert.equal(compact.ot,"New text");
assert.equal(compact.oid,"published-id");
assert.equal(compact.remote.normal,"saved-art");
assert.equal(compact.usd,0);
assert.equal(catalogContext.upgradeEvidenceCard({name:"Existing",card:{tl:"Creature",ot:"Analyzed text"}}).ot,"Analyzed text");
console.log("Catalog facts override stale rules text, aliases are rejected, and batches respect the Game Changer cap.");

const salvation=fromCatalog("Dark Salvation");
const professor=fromCatalog("Postmortem Professor");
const gisaCommander=fromCatalog("Ghoulcaller Gisa");
const adventure=card("adventure", "Adventure fixture", 2, "", {
  tl:"Creature — Cat // Sorcery — Adventure",layout:"adventure",
});
database.push(salvation,professor,gisaCommander,adventure);
const gisaDeck={cmd:[gisaCommander.s],cards:{[gisaCommander.s]:1,[salvation.s]:1,[dragon.s]:1,[adventure.s]:1}};
assert.ok(context.upgradeRoleEvidence(salvation).includes("Zombie token production"));
assert.ok(context.upgradeRoleEvidence(salvation).includes("scaling Zombie removal"));
assert.equal(context.supportsUpgradeRecursion(professor,[adventure]),false);
assert.equal(context.supportsUpgradeRecursion(professor,[salvation]),true);
assert.equal(context.supportsUpgradeRecursion(professor,[salvation],salvation.s),false);
const professorRun={bracket:3,engine:{synergyEvidenceVersion:2,synergyCandidates:[{
  name:professor.n,cut:salvation.n,delta:2.7,afterBracket:3,alternatives:[{cut:dragon.n,delta:1,afterBracket:3}],
}]}};
assert.deepEqual(Array.from(upgradeEvidenceRows(gisaDeck,professorRun),row=>row.cut),[dragon.n]);
const otherSpell=card("instant-fuel","Instant fuel",2,"Draw a card.",{tl:"Instant"});
database.push(otherSpell);
const moreFuel={...gisaDeck,cards:{...gisaDeck.cards,[otherSpell.s]:1}};
assert.deepEqual(Array.from(upgradeEvidenceRows(moreFuel,professorRun),row=>row.cut),[dragon.n],
  "the Gisa swap protects Dark Salvation’s Zombie production and removal even with other graveyard fuel");
context.E={cmd:[gisaCommander.s],cards:{[gisaCommander.s]:1,[professor.s]:1,[otherSpell.s]:1}};
context.b={qty:context.E.cards};
assert.match(context.upgradeDraftIssues([{out:otherSpell,inC:plain}]).join(" "),/needs an instant or sorcery/);
console.log("Dark Salvation’s two jobs, real graveyard spell fuel, and Gisa’s alternative cut passed.");

 // Ranking must reject cuts that disable an existing engine, not just new engines.
const retainedEngineDeck={cmd:[gisaCommander.s],cards:{[gisaCommander.s]:1,[professor.s]:1,[otherSpell.s]:1,[dragon.s]:1}};
const retainedEngineRun={bracket:3,engine:{synergyEvidenceVersion:2,synergyCandidates:[
  {name:plain.n,cut:otherSpell.n,delta:2,afterBracket:3,alternatives:[{cut:dragon.n,delta:1,afterBracket:3}]}
]}};
assert.deepEqual(Array.from(upgradeEvidenceRows(retainedEngineDeck,retainedEngineRun),row=>row.cut),[dragon.n],
  "ranking must preserve the sole spell fuel for a retained recursion engine");
const replacementSpell=card("replacement-spell-fuel","Replacement spell fuel",2,"Draw a card.",{tl:"Instant"});
database.push(replacementSpell);
retainedEngineRun.engine.synergyCandidates=[{name:replacementSpell.n,cut:otherSpell.n,delta:1,afterBracket:3}];
assert.deepEqual(Array.from(upgradeEvidenceRows(retainedEngineDeck,retainedEngineRun),row=>row.cut),[otherSpell.n],
  "a compatible replacement enabler must remain eligible");

const gandalf=card("gandalf-the-white","Gandalf the White",5,"",{tl:"Legendary Creature — Avatar Wizard",ci:["W"]});
const anointed=card("anointed-procession","Anointed Procession",4,
  "If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.",{ci:["W"]});
const phase=card("clever-concealment","Clever Concealment",4,"Convoke\nAny number of target nonland permanents you control phase out.",{ci:["W"],tl:"Instant"});
const gandalfBulk=card("white-filler","White filler",6,"",{ci:["W"]});
const whiteDeck={cmd:[gandalf.s],cards:{[gandalf.s]:1,[phase.s]:1,[gandalfBulk.s]:1}};
database.push(gandalf,anointed,phase,gandalfBulk);
const whiteRun={bracket:4,engine:{synergyEvidenceVersion:2,synergyCandidates:[{
  name:anointed.n,cut:phase.n,delta:4,afterBracket:4,alternatives:[{cut:gandalfBulk.n,delta:0.4,afterBracket:4}]
}]}};
assert.deepEqual(Array.from(upgradeEvidenceRows(whiteDeck,whiteRun),row=>row.cut),[gandalfBulk.n]);
const recurring=card("ghoulish-procession","Ghoulish Procession",2,"Whenever one or more nontoken creatures die, create a 2/2 black Zombie creature token with decayed. This ability triggers only once each turn.");
const burst=card("unrelated-zombie","One-shot Zombie",2,"Create two 2/2 black Zombie creature tokens.");
database.push(recurring,burst);
const engineDeck={...gisaDeck,cards:{...gisaDeck.cards,[recurring.s]:1}};
const engineRun={bracket:3,engine:{synergyEvidenceVersion:2,synergyCandidates:[{
  name:burst.n,cut:recurring.n,delta:2,afterBracket:3,alternatives:[{cut:dragon.n,delta:1,afterBracket:3}]
}]}};
assert.deepEqual(Array.from(upgradeEvidenceRows(engineDeck,engineRun),row=>row.cut),[dragon.n]);
const reason=context.upgradeCandidateEvidence(recurring,engineDeck,[],"Anointed Procession doubles the tokens this card creates.");
assert.match(reason,/Anointed Procession doubles this card’s tokens\./);
assert.match(reason,/Whenever one or more nontoken creatures die/);
assert.match(reason,/only once each turn/);
console.log("Positive numeric gain cannot remove Gandalf board protection or Gisa recurring death-token engine; token explanations stay card-specific.");

const crackdown=card("crackdown","Crackdown",3,"Nonwhite creatures with power 3 or greater don't untap during their controllers' untap steps.",{ci:["W"]});
const endurance=card("endurance-bobblehead","Endurance Bobblehead",3,
  "{T}: Add one mana of any color.\n{3}, {T}: Up to X target creatures you control get +1/+0 and gain indestructible until end of turn, where X is the number of Bobbleheads you control as you activate this ability. Activate only as a sorcery.",{tl:"Artifact — Bobblehead",ci:[]});
database.push(crackdown,endurance);
whiteRun.engine.synergyCandidates=[{name:endurance.n,cut:crackdown.n,delta:4,afterBracket:4,
  alternatives:[{cut:gandalfBulk.n,delta:0.3,afterBracket:4}]}];
assert.deepEqual(Array.from(upgradeEvidenceRows({...whiteDeck,cards:{...whiteDeck.cards,crackdown:1}},whiteRun),row=>row.cut),[gandalfBulk.n],
  "Ramp/sorcery-speed protection does not replace losing an intentional Gandalf restriction, regardless of score.");

const timeWarp=card("time-warp","Time Warp",5,"Target player takes an extra turn after this one.",{tl:"Sorcery"});
const temporal=card("temporal-manipulation","Temporal Manipulation",5,"Take an extra turn after this one.",{tl:"Sorcery"});
database.push(timeWarp,temporal);
context.E={cmd:[],cards:{[firstRamp.s]:1,[secondRamp.s]:1}};
context.b={qty:context.E.cards};
context.ue=()=>({bracket:3});
context.isDeckGameChanger=()=>false;
const turnSwaps=[{out:firstRamp,inC:timeWarp},{out:secondRamp,inC:temporal}];
assert.equal(context.upgradeDraftIssues(turnSwaps.slice(0,1)).length,0);
assert.equal(context.upgradeDraftIssues(turnSwaps.slice(1)).length,0);
assert.match(context.upgradeDraftIssues(turnSwaps).join(" "),/extra-turn chain outside Bracket 3/);
