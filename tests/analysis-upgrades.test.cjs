const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const {gunzipSync} = require("node:zlib");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root,file));
const fixtures = JSON.parse(gunzipSync(read("tests/fixtures/analysis-decks.json.gz")));
const oracle = JSON.parse(read("oracle-decks.json"));
const runtime = vm.createContext({window:{}, EvercraftRankBytes:new Uint8Array(read("evercraft-ranks.bin"))});
const source = read("evercraft-engine.js").toString();
vm.runInContext(read("data5.js").toString(),runtime);
vm.runInContext(source.replace("return or(Dn);","globalThis.swapFunctions=swapFunctions; return or(Dn);"),runtime);
const {Evercraft:engine, swapFunctions} = runtime;
const combos = runtime.window.EC5.infiniteCombos;
const byName = new Map([...oracle,...Object.values(fixtures).flatMap(fixture=>fixture.rows.map(row=>row[1]))].map(card=>[card.name,card]));
const snapshots = new Map();

for (const [name,fixture] of Object.entries(fixtures)) {
  test(name + " preserves score and floor, explains swaps and separates synergy", () => {
    const cards = fixture.rows.flatMap(([count,card])=>Array(count).fill(card));
    assert.equal(cards.length,100);
    const result = engine.analyze(cards,fixture.cmd,oracle,combos);
    snapshots.set(name,result);
    const repeat = engine.analyze(cards,fixture.cmd,oracle,combos);
    const reversed = engine.analyze([...cards].reverse(),fixture.cmd,[],combos,false);
    assert.deepEqual(result,repeat);
    assert.equal(result.score,fixture.before.score);
    assert.equal(result.bracket,fixture.before.floor);
    assert.equal(result.plan.label,fixture.before.plan);
    assert.equal(reversed.score,result.score);
    assert.deepEqual(reversed.scoreParts,result.scoreParts);
    assert.equal(reversed.bracket,result.bracket);
    assert.equal(result.comboCheckComplete,false);
    assert.ok(result.upgrades.length<=5);
    assert.equal(new Set(result.upgrades.map(swap=>swap.cut)).size,result.upgrades.length);
    assert.ok(result.synergyCandidates.length<=18);
    assert.equal(new Set(result.synergyCandidates.map(card=>card.name)).size,result.synergyCandidates.length);
    for (const candidate of result.synergyCandidates) {
      assert.ok(candidate.fit && candidate.oracle);
      assert.ok(!cards.some(card=>card.name===candidate.name));
      assert.equal(candidate.testedCut,undefined);
    }
    for (const swap of result.upgrades) {
      assert.ok(!fixture.cmd.includes(swap.cut));
      assert.ok(!cards.some(card=>card.name===swap.add));
      assert.ok(swap.roles && swap.reason && Number.isFinite(swap.delta));
      const add=byName.get(swap.add);
      if(!add)continue;
      const modified=[...cards];
      modified[modified.findIndex(card=>card.name===swap.cut)]=add;
      const after=engine.analyze(modified,fixture.cmd,[],combos,false,{comparisonPlan:result.plan});
      assert.equal(after.plan.id,result.plan.id);
      assert.equal(after.score,swap.afterScore);
      assert.ok(Math.abs(after.score-result.score)<=6,swap.add+" for "+swap.cut+" moved "+(after.score-result.score));
    }
  });
}

test("intentional Gandalf stax and Limit Break Equipment cases no longer lose plan roles",()=>{
  const gandalf=snapshots.get("Gandalf");
  assert.ok(fixtures.Gandalf.before.swaps.some(([,cut])=>cut==="Deafening Silence"||cut==="Archon of Emeria"));
  for(const name of ["Galadriel's Dismissal","Belladonna Took","Deafening Silence","Archon of Emeria"]){
    assert.ok(swapFunctions(byName.get(name),{id:"flash-tokens",payoffs:["token"]}).length,name);
    assert.ok(!gandalf.upgrades.some(swap=>swap.cut===name&&swap.roles.lost.length));
  }
  for(const card of gandalf.synergyCandidates){
    assert.notEqual(card.name,"Jet Medallion");
    if(card.name==="Fateful Absence")assert.ok(!card.fit.includes("token production"));
    assert.ok(!card.fit.includes("Matches the deck’s commander or strategy signals"));
  }
  const limit=snapshots.get("LimitBreakFinalFantasyVii_FIC");
  assert.ok(limit.plan.label.includes("Equipment") || limit.plan.id.includes("voltron"));
  for(const swap of limit.upgrades)assert.ok(!swap.roles.lost.includes("Equipment payoff"));
});

test("confirmed plan and protected cards survive direct analysis and draft comparison",()=>{
  const fixture=fixtures.Gandalf;
  const cards=fixture.rows.flatMap(([count,card])=>Array(count).fill(card));
  const confirmedPlan={id:"tokens",label:"Go-wide tokens",source:"confirmed"};
  const full=engine.analyze(cards,fixture.cmd,oracle,combos,true,{confirmedPlan,protected:fixture.before.swaps.map(([,cut])=>cut)});
  const lean=engine.analyze(cards,fixture.cmd,[],combos,false,{confirmedPlan});
  assert.equal(full.plan.id,"tokens");
  assert.equal(full.plan.source,"confirmed");
  assert.equal(full.score,lean.score);
  assert.ok(full.upgrades.every(swap=>!fixture.before.swaps.some(([,cut])=>cut===swap.cut)));
});

test("Focus accepts engine-verified gained roles even when local card tags omit them",()=>{
  const app=read("app.js").toString();
  const start=app.indexOf("function matchesUpgradeFocus(");
  const end=app.indexOf("let expandedSynergyDeck",start);
  const focus=vm.createContext({Ce:()=>[],rr:{interaction:{secs:["inter"]}},upgradeFocusRoles:{inter:["removal"]}});
  vm.runInContext(app.slice(start,end),focus);
  const swap={engine:true,inC:{},out:{},roles:{addRoles:["removal"],cutRoles:[]}};
  assert.equal(focus.matchesUpgradeFocus(swap,"interaction"),true);
  swap.roles.cutRoles=["removal"];
  assert.equal(focus.matchesUpgradeFocus(swap,"interaction"),false);
});

test("legacy confirmed plans remain valid for preview scoring",()=>{
  const fixture=fixtures.Gandalf;
  const cards=fixture.rows.flatMap(([count,card])=>Array(count).fill(card));
  const confirmedPlan={id:"legacy-user-selected",label:"Player-confirmed legacy plan",source:"confirmed"};
  const result=engine.analyze(cards,fixture.cmd,[],combos,false,{confirmedPlan});
  assert.equal(result.plan.label,confirmedPlan.label);
  assert.equal(result.plan.source,"confirmed");
  assert.ok(Number.isFinite(result.score));
});
