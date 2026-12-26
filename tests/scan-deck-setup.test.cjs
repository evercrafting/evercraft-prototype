const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const test=require("node:test");
const source=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const get=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)+start.length));
const implementation=get("function yt(e)","function Ft(")+get("function _c(e)","function Si(")+get("function zc()","function confirmDeckDestinationSuccess(");
const solo={s:"solo",n:"Solo Hero",tl:"Legendary Creature — Human",ot:"Vigilance"};
const pair1={s:"pair-one",n:"First Partner",tl:"Legendary Creature — Human",ot:"Partner"};
const pair2={s:"pair-two",n:"Second Partner",tl:"Legendary Creature — Human",ot:"Partner"};
function fixture({scan=true,fail=false,name="",printings={}}={}){
  const env={Z:{name,scan,cmd:[],printings},te:{solo,"pair-one":pair1,"pair-two":pair2},h:{decks:{}},location:{hash:"#/decks"},
    E:null,states:0,saves:0,starts:0,events:[],failed:fail,deckCreationDrafts:new Map([["scan",{}],["scratch",{}]])};
  Object.assign(env,{we:card=>card.tl,Nt:card=>/Background/.test(card.tl),o:String,Si:()=>env.states++,A:()=>{},
    X:()=>123456,qt:()=>{},P:()=>{env.saves++;return !env.failed},warmDeckArt:()=>{},K:()=>{},confirmDeckDestinationSuccess:()=>{},
    ds:mode=>{assert.equal(mode,"deck");env.starts++},
    window:{addEventListener:(name,fn)=>env.events.push(fn)}});
  vm.createContext(env);vm.runInContext(implementation,env);
  env.select=slug=>vm.runInContext("_c("+JSON.stringify(slug)+")",env);
  env.create=()=>vm.runInContext("zc()",env);
  env.saved=()=>Object.values(env.h.decks);
  env.follow=()=>{env.E=env.saved()[0];for(const fn of env.events.splice(0))fn()};
  return env;
}
test("scan-confirmed solo creates one named draft with intact printing and opens scanner once",()=>{
  const exact={id:"fixture-print",set:"abc",cn:"1",finish:"foil"};
  const f=fixture({printings:{solo:exact}});
  f.select("solo");f.select("solo");f.create();
  assert.equal(f.saves,1);assert.equal(f.saved().length,1);
  assert.equal(f.saved()[0].name,"Solo Hero Deck");assert.deepEqual(f.saved()[0].pr.solo,exact);
  f.follow();assert.equal(f.starts,1);
});
test("optional partner stays in picker until second choice or explicit continue",()=>{
  const f=fixture();f.select("pair-one");assert.equal(f.saves,0);
  f.select("pair-two");assert.equal(f.saves,1);assert.equal(f.saved()[0].name,"First Partner & Second Partner Deck");
  assert.equal(Array.from(f.saved()[0].cmd).join(","),"pair-one,pair-two");
  f.follow();assert.equal(f.starts,1);
  const g=fixture();g.select("pair-one");g.create();assert.equal(g.saved()[0].cmd.length,1);
});
test("failed save can retry, keeps selected printing and preexisting custom name",()=>{
  const f=fixture({fail:true,name:"Custom name",printings:{solo:{id:"exact"}}});
  f.select("solo");assert.equal(f.saved().length,0);assert.equal(f.Z.cmd[0],solo);assert.equal(f.events.length,0);
  f.failed=false;f.create();assert.equal(f.saved().length,1);assert.equal(f.saved()[0].name,"Custom name");assert.equal(f.saved()[0].pr.solo.id,"exact");
});
test("build from scratch still requires the explicit Create deck action",()=>{
  const f=fixture({scan:false});f.select("solo");assert.equal(f.saves,0);
  f.create();assert.equal(f.saved().length,1);assert.equal(f.saved()[0].scanBuild,undefined);assert.equal(f.events.length,0);
});
