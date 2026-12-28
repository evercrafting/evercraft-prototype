import test from "node:test";
import assert from "node:assert/strict";
import {createCommanderCommunityRoute,comparePublishedMainboards} from "../commander-intelligence/community-route.mjs";
const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
const card=(n,quantity=1)=>({oracleId:id(n),printingId:id(n+100),quantity,finish:"nonfoil"});
const deck=(n,color=["W","B"],commanders=[card(1),card(2)],revision=1,cards=[card(30,100-commanders.length)])=>({
  id:id(n),revision,format:"commander",title:"Synthetic QA fixture "+n,creator:{id:id(91),name:"QA"},colorIdentity:color,commanders,cards,
  analysis:{policyVersion:"qa",bracket:3,strategyIds:["tokens","sacrifice"]},publishedAt:"2026-12-01T00:00:00Z",updatedAt:"2026-12-01T00:00:00Z"
});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function fixture({feed,detail,admitted=true}={}){
  let scope={state:"guest",generation:1,subject:null},generation=admitted?"qa-1":null;
  const events=new EventTarget(),calls=[],updates=[];
  const client={
    feed:async(p,o)=>{calls.push(["feed",p]);return feed?feed(p,o):{items:[],next:null}},
    detail:async(p,o)=>{calls.push(["detail",p]);return detail?detail(p,o):null}
  };
  const route=createCommanderCommunityRoute({client,admission:()=>generation?{status:"admitted",generation}:null,currentContext:()=>scope,accountEvents:events,onChange:s=>updates.push(s)});
  return {route,calls,updates,changeScope:s=>{scope=s;events.dispatchEvent(new Event("evercraft:account-changed"));},changeAdmission:g=>{generation=g;route.invalidate()}};
}
test("one parent dial controls the real public query, exact filter retains continuation and dynamically observed facets",async()=>{
  const exact=deck(11),extra=deck(12,["W","U","B"]),colorless=deck(13,[],[card(3)]);
  const h=fixture({feed:p=>({items:p.colors?.length===0?[colorless]:p.cursor?[exact]:[extra],next:p.cursor||p.colors?.length===0?null:id(50)})});
  assert(await h.route.apply({identity:"BW",mode:"commander-exact"}));
  let s=h.route.snapshot();
  assert.equal(s.status,"current");assert.deepEqual(s.groups,[]);assert.equal(s.hasMore,true);
  assert(await h.route.more());s=h.route.snapshot();
  assert.equal(s.groups.length,1);assert.equal(s.groups[0].publications[0].id,exact.id);
  assert.deepEqual(s.facets,{strategyIds:["sacrifice","tokens"],brackets:[3]});
  assert.equal(s.budgetStatus,"unavailable");
  assert.deepEqual(h.calls,[["feed",{colors:["W","B"],sort:"newest"}],["feed",{colors:["W","B"],sort:"newest",cursor:id(50)}]]);
  assert(await h.route.apply({identity:"WB",mode:"exact"}));assert.equal(h.calls.length,2);
  assert(await h.route.apply({identity:"C",mode:"contains"}));assert.deepEqual(h.calls.at(-1)[1].colors,[]);
  assert.equal(h.route.snapshot().groups[0].publications[0].id,colorless.id);
  h.route.dispose();
});
test("literal name and ability search is bound only to the public Oracle resolver and partial search stays explicit",async()=>{
  const exact=deck(11),other=deck(12,["R"],[card(8)]);
  const h=fixture({feed:()=>({items:[exact,other],next:null})});
  assert.equal(await h.route.apply({query:"draw a card"}),false);assert.equal(h.route.snapshot().status,"waiting-catalog");assert.equal(h.calls.length,0);
  assert.equal(await h.route.apply({query:"draw a card",publicSearch:{query:"discard",status:"current",oracleIds:[id(1)]}}),false);
  assert(await h.route.apply({query:"draw a card",publicSearch:{query:"draw a card",status:"partial",oracleIds:[id(1)]}}));
  assert.equal(h.route.snapshot().searchStatus,"partial");
  assert.equal(h.route.snapshot().groups[0].publications[0].id,exact.id);
  assert.deepEqual(h.calls[0][1],{sort:"newest",commanderId:id(1)});
  assert(await h.route.apply({query:"nothing",publicSearch:{query:"nothing",status:"current",oracleIds:[]}}));
  assert.deepEqual(h.route.snapshot().groups,[]);assert.equal(h.calls.length,1);
});
test("same pair association, browse builds, detail and compare current revision, quantities not invented",async()=>{
  const a=deck(11,["W","B"],[card(1),card(2)],2,[card(30,97),card(31)]),
    b=deck(12,["W","B"],[card(2),card(1)],4,[card(30,96),card(32,2)]),other=deck(13,["B"],[card(1)]);
  const h=fixture({feed:()=>({items:[a,b,other],next:null}),detail:id=>id===a.id?a:b});
  await h.route.apply();const configuration=h.route.snapshot().groups[0].configuration;
  assert.equal(await h.route.compare([a.id,other.id]),false);
  assert(await h.route.openCommander(configuration));const s=h.route.snapshot();
  assert.equal(s.groups.length,1);assert.equal(s.groups[0].publications.length,2);
  assert(await h.route.inspect(a.id));assert.equal(h.route.snapshot().detail.revision,2);
  assert(h.route.returnToFeed());assert(await h.route.compare([a.id,b.id]));
  assert.deepEqual(h.route.snapshot().comparison.mainboard,{shared:96,left:2,right:2});
  assert.deepEqual(comparePublishedMainboards([a,b]),{shared:96,left:2,right:2});
  assert(h.route.returnToFeed());assert.equal(h.route.snapshot().comparison,null);
  assert(await h.route.back());assert.equal(h.route.snapshot().groups.length,2);
});
test("unverified source never fetches; route/account changes abort stale results and clear prior publication rows",async()=>{
  const pending=deferred(),a=deck(11);
  const h=fixture({admitted:false,feed:()=>pending.promise});
  assert.equal(await h.route.apply(),false);assert.equal(h.calls.length,0);
  h.changeAdmission("qa");const request=h.route.apply();
  h.changeScope({state:"member",generation:2,subject:id(99)});
  pending.resolve({items:[a],next:null});assert.equal(await request,false);
  assert.deepEqual(h.route.snapshot().groups,[]);
  assert(await h.route.apply());assert.equal(h.route.snapshot().groups.length,1);
  h.changeAdmission(null);assert.deepEqual(h.route.snapshot().groups,[]);assert.equal(h.route.snapshot().status,"unavailable");
  h.route.dispose();assert.equal(await h.route.apply(),false);assert.equal(h.route.snapshot().detail,null);
});
test("late results after changed parent selection and unconfirmed/stale publication details are not displayed",async()=>{
  const pending=deferred(),a=deck(11);
  const h=fixture({feed:p=>p.colors?.includes("W")?pending.promise:{items:[a],next:null},detail:()=>({...a,revision:2})});
  const old=h.route.apply({identity:"W"});
  assert(await h.route.apply());pending.resolve({items:[deck(12)],next:null});
  assert.equal(await old,false);assert.equal(h.route.snapshot().groups[0].publications[0].id,a.id);
  assert.equal(await h.route.inspect(a.id),false);assert.equal(h.route.snapshot().detail,null);
  assert.equal(h.route.snapshot().status,"unavailable");assert.deepEqual(h.route.snapshot().groups,[]);
});
test("cyclic continuation does not loop or claim a catalog total; failed page hides stale publication data",async()=>{
  const a=deck(11);const h=fixture({feed:p=>({items:[a],next:p.cursor===id(51)?id(50):p.cursor===id(50)?id(51):id(50)})});
  await h.route.apply();assert(await h.route.more());assert.equal(await h.route.more(),false);
  assert.equal(h.route.snapshot().error,"invalid-continuation");assert.equal(h.route.snapshot().hasMore,false);
  assert.deepEqual(h.route.snapshot().groups,[]);assert.equal(h.calls.length,3);
});
test("bounded local shelf remains explicit even when the final page overflows the client cap",async()=>{
 let page=0;
 const h=fixture({feed:()=>{const n=page++,count=n===5?10:49;return {items:Array.from({length:count},(_,i)=>deck(1000+n*50+i)),next:n===5?null:id(800+n)}}});
 await h.route.apply();
 for(let i=0;i<5;i++)await h.route.more();
 const s=h.route.snapshot();
 assert.equal(s.groups[0].publications.length,250);assert.equal(s.limited,true);assert.equal(s.hasMore,false);
});
test("the parent bracket and actual one/two-commander setup filter public builds, unsupported strategies do not silently broaden",async()=>{
 const pair=deck(11),solo=deck(12,["W"],[card(1)]),other={...pair,id:id(13),analysis:{bracket:4,strategyIds:["tokens"]}};
 const h=fixture({feed:()=>({items:[pair,solo,other],next:null})});
 assert(await h.route.apply({bracket:3,setup:"pair"}));
 assert.deepEqual(h.route.snapshot().groups.flatMap(g=>g.publications.map(d=>d.id)),[pair.id]);assert.equal(h.calls[0][1].bracket,3);
 assert(await h.route.apply({bracket:3,setup:"solo"}));
 assert.deepEqual(h.route.snapshot().groups.flatMap(g=>g.publications.map(d=>d.id)),[solo.id]);
 assert.equal(await h.route.apply({unsupportedStrategy:true}),false);assert.equal(h.route.snapshot().status,"unsupported-strategy");assert.equal(h.calls.length,2);
});
