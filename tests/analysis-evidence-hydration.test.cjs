const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
function part(start,end){
  const i=app.indexOf(start),j=app.indexOf(end,i+start.length);
  assert.ok(i>=0&&j>i,"Missing production source: "+start);
  return app.slice(i,j);
}
function setup(){
  const catalog=new Map(),deck={id:"deck-one"};
  const run=Object.freeze({count:100,list:Object.freeze({land:98,spell:1,modal:1}),
    engine:Object.freeze({roleCounts:Object.freeze({draw:1}),roleCardNames:Object.freeze({draw:Object.freeze(["Draw spell"])})}),
    evidence:Object.freeze({cards:Object.freeze({spell:Object.freeze({roles:Object.freeze(["draw"])})})})});
  const ctx=vm.createContext({
    E:deck,F:{},ee:slug=>catalog.get(slug),_e:{draw:"Draw",ramp:"Ramp"},
    deckCardEvidence:card=>({roles:card.roles||[]}),
    o:value=>String(value),m:{next:""},deckGameChangerFact:()=>({status:"current",count:0}),
    queueMicrotask
  });
  vm.runInContext([
    part("function Ve(e,t)","function Ae("),
    part("function we(","function Fe("),
    part("function kn(e)","function na("),
    part("const analysisEvidenceViews=","function analysisArtworkGroup("),
    part("function analysisRowsFor(","function analysisAllRoleDetails("),
    part("function analysisSectionTitle(","function openAnalysisDetail("),
    part("function analysisComponentRows(","function analysisTensionRows("),
    part("const analysisSnapshotMetrics=","function syncAnalysisPillWrap("),
    part("function analysisSnapshotEvidence(","function scoreWordmark("),
    "globalThis.project=analysisEvidenceView;globalThis.render=analysisSnapshot;globalThis.workspace=()=>compositionWorkspace;"
  ].join("\n"),ctx);
  const land={s:"land",n:"Basic land",tl:"Basic Land",mv:0};
  const spell={s:"spell",n:"Draw spell",tl:"Sorcery",mv:2};
  const modal={s:"modal",n:"Modal spell",tl:"Sorcery // Land",layout:"modal_dfc",mv:3};
  catalog.set("land",land);
  return {ctx,catalog,deck,run,land,spell,modal,view:()=>ctx.project(run,deck),render:()=>ctx.render({},run,deck)};
}
test("hydration restores current saved mana curve, MDFC split and role evidence without another analysis",async()=>{
  const f=setup();
  const first=f.render();
  assert.doesNotMatch(first,/analysis-compact-curve/);
  assert.ok(f.view().unmatchedEngineRoles.has("draw"));
  assert.equal(f.view().counts.draw,1);
  await Promise.resolve();
  f.catalog.set("spell",f.spell);f.catalog.set("modal",f.modal);
  const next=f.render();
  assert.match(next,/analysis-compact-curve/);
  assert.match(next,/id="anlands">99</);
  assert.match(next,/Including 1 MDFC/);
  assert.match(next,/Avg\. 2\.50 MV/);
  assert.equal(f.view().savedEngineRoles.draw[0].c,f.spell);
  assert.equal(f.view().unmatchedEngineRoles.has("draw"),false);
  assert.equal(f.ctx.workspace().metrics.lands.count,"99");
  assert.equal(f.run.engine.roleCounts.draw,1);
  assert.equal(f.run.count,100);
});
test("same-turn repeat reads reuse evidence when catalog rows are unchanged",()=>{
  const f=setup();const first=f.view();assert.equal(f.view(),first);
});
test("new card record is visible even before the current microtask ends",()=>{
  const f=setup();const first=f.view();
  f.catalog.set("spell",f.spell);
  const next=f.view();
  assert.notEqual(next,first);
  assert.equal(next.savedEngineRoles.draw[0].c,f.spell);
  assert.equal(next.unmatchedEngineRoles.has("draw"),false);
});
test("same-turn record replacement is visible without altering saved role counts",()=>{
  const f=setup();f.catalog.set("spell",f.spell);const first=f.view();
  const replacement={...f.spell,mv:5};f.catalog.set("spell",replacement);
  assert.notEqual(f.view(),first);assert.equal(f.view().savedEngineRoles.draw[0].c,replacement);
  assert.equal(f.view().counts.draw,1);
});
test("later-turn in-place hydrated card evidence is recomputed rather than retained",async()=>{
  const f=setup();f.catalog.set("modal",f.modal);
  const first=f.view();await Promise.resolve();f.modal.roles=["ramp"];
  const next=f.view();assert.notEqual(next,first);assert.equal(next.roles.ramp[0].c,f.modal);
});
test("hydrating an incomplete saved run does not invent verified mana composition",async()=>{
  const f=setup();const run={...f.run,incomplete:true};
  const before=f.ctx.render({},run,f.deck);
  await Promise.resolve();f.catalog.set("spell",f.spell);f.catalog.set("modal",f.modal);
  const after=f.ctx.render({},run,f.deck);
  for(const html of [before,after]){assert.doesNotMatch(html,/analysis-compact-curve/);assert.doesNotMatch(html,/id="anlands"/);}
});
test("the same saved run projected for another deck never reuses the old deck view",()=>{
  const f=setup();const first=f.view();const other={id:"deck-two"};
  assert.notEqual(f.ctx.project(f.run,other),first);
  assert.equal(f.ctx.project(f.run,other).deck,other);
});
