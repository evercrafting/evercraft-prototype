const assert=require("node:assert/strict"),read=require("node:fs").readFileSync,vm=require("node:vm"),test=require("node:test");
const text=read(new URL("app.js","file://"+process.cwd()+"/"),"utf8");
const fragment=text.slice(text.indexOf("function discoveryAfterAnalysis"),text.indexOf("function directoryFitDecks"));
const explanation=text.slice(text.indexOf("function directoryCardStrategy"),text.indexOf("function io(e)"));
const {createHash}=require("node:crypto");
const {before}=require("node:test");
let runtime,policyModule,version;const records={};
const env={
  currentCommanderRuntime:()=>runtime,ee:key=>records[key],
  M:{base:"cards"},releaseDay:v=>typeof v==="string"?Date.parse(v):NaN,todayReleaseDay:()=>Date.parse("2026-12-13"),
  Ce:c=>c.bad??[],discoveryDecks:()=>[],isDeckGameChanger:c=>!!c.gc,upgradeDeckEvidence:()=>"",
  upgradeComboIssues:(d,b,a,c)=>c.infinite?["infinite"]:[],
  ne:v=>v.join(" and "),o:String,upgradeRoleEvidence:()=>[],m:{next:""},discoveryDeckCommanderArt:()=>""
};
vm.createContext(env);vm.runInContext(text.slice(text.indexOf("function commanderLegalFor"),text.indexOf("function recordDiagnostic"))+fragment+explanation,env);
before(async()=>{
  policyModule=await import("../commander-policy/v1/pages-commander-runtime-v1.mjs");
  const {preparePagesCommanderReader}=await import("../commander-policy/v1/pages-commander-reader-v1.mjs");
  const bytes=read("tests/fixtures/commander-dec14-policy.json");version=JSON.parse(bytes).versions.at(-1);
  const artifactSha256=createHash("sha256").update(bytes).digest("hex"),at=version.effectiveFrom;
  const now=new Date(Date.parse(at)+60000).toISOString();
  const reader=await preparePagesCommanderReader({published:{bytes,activation:{formatId:"commander",versionId:version.id,artifactSha256,publishedAt:at,verifiedAt:at}},now,maxAgeMs:3600000});
  assert.equal(reader.status,"current");
  runtime={status:"current",reader,policy:{versionId:version.id,artifactSha256}};
  env.commanderRuntimeModule=policyModule;
});
const oracle="Whenever another nontoken creature dies while you’re the monarch, you may pay 1 life. If you do, create a Treasure token.";
const creature={s:"shaddam",oid:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",feedId:"preview:shaddam-id",relState:"confirmed",n:"Shaddam",ci:["B"],ot:oracle,legal:"legal",released:"2026-11-30",pv:{previewed_at:"2026-11-30"}};
const outlet={s:"gisa",oid:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",n:"Ghoulcaller Gisa",legal:"legal",ot:"{B}, {T}, Sacrifice another creature: Create X 2/2 black Zombie creature tokens."};
function context(options={},target="high-power",gameChangers=[]){
  records.gisa=outlet;
  const deck={id:"g",name:"Gisa",cards:{gisa:1},cmd:["gisa"],commanderBracketTarget:{versionId:version.id,bracketId:target}};
  for(const [i,oid] of gameChangers.entries()){
    const key="gc"+i;records[key]={s:key,oid,legal:"legal",ot:""};deck.cards[key]=1;
  }
  const report=policyModule.assessPagesDeck(runtime,deck,env.ee);
  const run={bracket:4,at:Date.parse("2026-11-28"),evidence:{cards:{gisa:["token"]}},
    recommendations:{fits:{},checkedReveals:["a-prior-negative"]},...options,
    engine:{...options.engine,commanderPolicy:report},commanderRecommendationTargetKey:policyModule.resolvePagesCommanderTarget(runtime,deck,report).key};
  return {deck,run,cards:[outlet],colors:["B"],owned:new Set(),matches:new WeakMap()};
}
const fits=(card,d=context())=>env.De(card,[d]);
test("new verified reveal uses the same analyzed deck and can show a named conditional synergy",()=>{
  const result=fits(creature);
  assert.equal(result.length,1); assert.equal(result[0].strength,"conditional"); assert.equal(result[0].src,"new-release");
  assert.match(result[0].why,/Ghoulcaller Gisa.*nontoken.*monarch.*costs 1 life/);
  const html=env.cardDeckFitDetails(result,creature);
  assert.match(html,/Card Strategy/);assert.match(html,/Token deaths don’t qualify/);assert.match(html,/New reveal checked/);
});
test("known negative, wrong color or existing copy, mass denial, illegal and forbidden infinite remain excluded",()=>{
  const old=context({recommendations:{fits:{},checkedReveals:[creature.oid]}});
  assert.equal(fits(creature,old).length,0);
  assert.equal(fits({...creature,ci:["U"]}).length,0);
  const owned=context();owned.owned.add(creature.oid);assert.equal(fits(creature,owned).length,0);
  for(const disallowed of [{illegal:true,legal:"not_legal"},{ot:creature.ot+"\nDestroy all lands."},{infinite:true},{feedId:""},{reprint:true}]){
    assert.equal(fits({...creature,...disallowed}).length,0);
  }
  const noEngine=context({evidence:{cards:{}}});assert.equal(fits(creature,noEngine).length,0);
  const ids=version.gameChangerCategories.find(row=>row.id==="disruption").oracleIds;
  const bracket=context({},"clash",ids.slice(0,3));assert.equal(fits({...creature,oid:ids[3]},bracket).length,0);
  const retained=context();const before=runtime;runtime=null;try{assert.equal(fits(creature,retained).length,0)}finally{runtime=before;}
});
test("old saves fail closed on a synthetic release date or unknown timing; preserve exact saved positives",()=>{
  const legacy=context({recommendations:{fits:{}}});
  assert.equal(fits(creature,legacy).length,0);
  const observed={...creature,pv:{previewed_at:"2026-11-29",outlet_url:"https://example.test/preview"}};
  assert.equal(fits(observed,context({recommendations:{fits:{}}})).length,1);
  const negative=context({at:Date.parse("2026-11-30"),recommendations:{fits:{}}});
  assert.equal(fits(observed,negative).length,0);
  const known=context({recommendations:{fits:{shaddam:{strength:"conditional",score:1,why:"Known saved rationale"}}}});
  assert.match(fits({...creature,preview:true,legal:"pending_release"},known)[0].why,/Known saved rationale Preview. Recheck at release/);
});
test("other release surfaces do not change their saved matches",()=>{
  env.M.base="new";
  assert.equal(fits(creature).length,0);
  env.M.base="cards";
});

test("Home explicitly rechecks only confirmed, later previews; prior negatives and other screens stay guarded",()=>{
  const previous=env.M.base;env.M.base="home";
  try{
    const preview={...creature,preview:true,legal:"pending_release",released:"2027-01-20",
      pv:{previewed_at:"2026-11-29",outlet_url:"https://example.test/confirmed"}};
    const home=(card,deck=context())=>env.De(card,[deck],{homeReveal:true});
    assert.equal(env.De(preview,[context()]).length,0,"plain call must not broaden route gates");
    assert.match(home(preview)[0].why,/Ghoulcaller Gisa/);
    assert.equal(home(preview,context({recommendations:{fits:{},checkedReveals:[preview.oid]}})).length,0);
    assert.equal(home(preview,context({at:Date.parse("2026-11-29")})).length,0);
    assert.equal(home({...preview,pv:{previewed_at:"2026-12-14"}}).length,0);
    assert.equal(home({...preview,pv:null}).length,0);
    assert.equal(home({...preview,relState:"unconfirmed"}).length,0);
    assert.equal(home({...preview,infinite:true}).length,0);
    assert.equal(home({...preview,preview:false,legal:"legal"}).length,0);
  }finally{env.M.base=previous}
});
