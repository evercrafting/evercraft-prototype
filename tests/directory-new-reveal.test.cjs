const assert=require("node:assert/strict"),read=require("node:fs").readFileSync,vm=require("node:vm"),test=require("node:test");
const text=read(new URL("app.js","file://"+process.cwd()+"/"),"utf8");
const fragment=text.slice(text.indexOf("function discoveryAfterAnalysis"),text.indexOf("function directoryFitDecks"));
const explanation=text.slice(text.indexOf("function directoryCardStrategy"),text.indexOf("function io(e)"));
const env={
  M:{base:"cards"},releaseDay:v=>typeof v==="string"?Date.parse(v):NaN,todayReleaseDay:()=>Date.parse("2026-12-13"),
  Ce:c=>c.bad??[],discoveryDecks:()=>[],isDeckGameChanger:c=>!!c.gc,upgradeDeckEvidence:()=>"",
  upgradeComboIssues:(d,b,a,c)=>c.infinite?["infinite"]:[],
  ne:v=>v.join(" and "),o:String,upgradeRoleEvidence:()=>[],m:{next:""},discoveryDeckCommanderArt:()=>""
};
vm.createContext(env);vm.runInContext(fragment+explanation,env);
const oracle="Whenever another nontoken creature dies while you’re the monarch, you may pay 1 life. If you do, create a Treasure token.";
const creature={s:"shaddam",oid:"shaddam-id",feedId:"preview:shaddam-id",relState:"confirmed",n:"Shaddam",ci:["B"],ot:oracle,legal:"legal",released:"2026-11-30",pv:{previewed_at:"2026-11-30"}};
const outlet={s:"gisa",n:"Ghoulcaller Gisa",ot:"{B}, {T}, Sacrifice another creature: Create X 2/2 black Zombie creature tokens."};
function context(options={}){
  return {deck:{id:"g",name:"Gisa",cards:{gisa:1},cmd:["gisa"]},run:{bracket:4,at:Date.parse("2026-11-28"),evidence:{cards:{gisa:["token"]}},
    recommendations:{fits:{},checkedReveals:["a-prior-negative"]},...options},cards:[outlet],colors:["B"],owned:new Set(),matches:new WeakMap()};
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
  for(const disallowed of [{illegal:true,legal:"not_legal"},{bad:["mld"]},{infinite:true},{feedId:""},{reprint:true}]){
    assert.equal(fits({...creature,...disallowed}).length,0);
  }
  const noEngine=context({evidence:{cards:{}}});assert.equal(fits(creature,noEngine).length,0);
  const bracket=context({bracket:3,engine:{gcCount:3}});assert.equal(fits({...creature,gc:true},bracket).length,0);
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
