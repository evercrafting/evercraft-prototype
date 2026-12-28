import test from "node:test";
import assert from "node:assert/strict";
import {matchesCommunityIdentity,communityFeedParams,filterCommunityPage,commanderConfiguration,groupCommunityDecks,createCommunityDiscoveryReader} from "../commander-intelligence/community-discovery.mjs";
const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
const card=(n,quantity=1)=>({oracleId:id(n),printingId:id(n+100),quantity,finish:"nonfoil"});
const deck=(n,colors,commanders=[card(1)])=>({id:id(n),title:"Synthetic QA deck "+n,colorIdentity:colors,commanders,analysis:{bracket:3,strategyIds:["tokens"]},cards:[card(20,100-commanders.length)]});
test("colorless, contains, exact, no selected colors and server filter agree",()=>{
  assert(matchesCommunityIdentity(["W","B","U"],"WB","contains"));
  assert(!matchesCommunityIdentity(["W","B","U"],"WB","exact"));
  assert(matchesCommunityIdentity(["B","W"],"WB","exact"));
  assert(matchesCommunityIdentity([],"C","contains"));
  assert(!matchesCommunityIdentity(["W"],"C","exact"));
  assert(matchesCommunityIdentity(["R"],"","exact"));
  assert.deepEqual(communityFeedParams({identity:"C"}),{sort:"newest",colors:[]});
  assert.deepEqual(communityFeedParams({identity:"BW",bracket:3}),{sort:"newest",colors:["W","B"],bracket:3});
});
test("pair configurations canonicalize, public grouping deduplicates and is not a popularity claim",()=>{
  const a=deck(3,["W","B"],[card(1),card(2)]),b=deck(4,["W","B"],[card(2),card(1)]),c=deck(5,["W"],[card(1)]);
  assert.equal(commanderConfiguration(a),commanderConfiguration(b));
  assert.notEqual(commanderConfiguration(a),commanderConfiguration(c));
  assert.equal(commanderConfiguration(deck(7,[],[card(1),card(1)])),null);
  assert.deepEqual(groupCommunityDecks([a,b,a,c]).map(g=>g.publications.length),[2,1]);
  assert.deepEqual(filterCommunityPage([a,b,c],{configuration:commanderConfiguration(a),identity:"WB",mode:"exact",matchingOracleIds:[id(2)],bracket:3,strategy:"tokens"}),[a,b]);
});
test("unadmitted or revoked source returns unavailable and discards late results",async()=>{
  let generation=null,calls=0,release;
  const client={feed(){calls++;return new Promise(resolve=>release=resolve)}};
  const reader=createCommunityDiscoveryReader({client,admission:()=>generation?{status:"admitted",generation}:null});
  assert.deepEqual(await reader.page(),{status:"unavailable",items:null,next:null});
  assert.equal(calls,0);
  generation="1";const pending=reader.page({identity:"WB",mode:"exact"});assert.equal(calls,1);
  generation="2";release({items:[deck(3,["W","B"])],next:null});
  assert.equal((await pending).status,"unavailable");
});
test("exact-client filtering retains server continuation and comparisons require same 100-card configuration",async()=>{
  const a=deck(3,["W","B"],[card(1),card(2)]),b=deck(4,["W","B"],[card(2),card(1)]),extra=deck(5,["W","B","U"]);
  const client={feed:async(params)=>{assert.deepEqual(params.colors,["W","B"]);return {items:[a,extra],next:id(9)}},detail:async(key)=>key===a.id?a:b};
  const reader=createCommunityDiscoveryReader({client,admission:()=>({status:"admitted",generation:"qa"})});
  const page=await reader.page({identity:"WB",mode:"exact"});
  assert.deepEqual(page.items,[a]);assert.equal(page.next,id(9));
  const comparison=await reader.compare([a.id,b.id],{configuration:commanderConfiguration(a)});
  assert.equal(comparison.status,"current");
  b.cards[0].quantity=97;
  assert.equal((await reader.compare([a.id,b.id],{configuration:commanderConfiguration(a)})).status,"unavailable");
});
