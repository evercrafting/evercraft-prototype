import {test} from "node:test";
import assert from "node:assert/strict";
import {createCommunityDeckClient} from "../installed-social/community-decks-client.mjs";
import {communityFeedParams} from "../commander-intelligence/community-discovery.mjs";
import {createCommanderCommunityRoute} from "../commander-intelligence/community-route.mjs";

const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const member={state:"member",subject:id(1),generation:1};
const deck={id:id(2),revision:1,format:"commander",title:"Fixture public deck",description:"",
  creator:{id:id(3),name:"Fixture",username:"fixture_creator",privateEmail:"not public"},
  commanders:[{printingId:id(4),oracleId:id(5),finish:"nonfoil",quantity:1}],
  colorIdentity:["W"],analysis:{policyVersion:"qa",bracket:3,strategyIds:["tokens"],score:87.4,
    scoreSource:"saved-analysis",scoreModel:"plan-3.0.0",scoreEngine:"a".repeat(40),privateRun:{}},
  publishedAt:"2026-12-01T00:00:00Z",updatedAt:"2026-12-01T00:00:00Z",trendingThisWeek:true,
  viewer:{liked:false,saved:true},budget:{cents:12345,asOf:"2026-12-01"}};

test("new client preserves only actual public discovery fields and routes Saved to account scope",async()=>{
  let context=member,calls=[];
  const client=createCommunityDeckClient({enabled:true,brokerURL:"https://service.example/",appOrigin:"https://app.example/",
    currentContext:()=>context,verifiedSession:async()=>({access:"a".repeat(43),device:"b".repeat(43)}),sameSession:()=>true,
    transport:async(_url,init)=>{calls.push(JSON.parse(init.body));return new Response(JSON.stringify({data:{items:[deck],next:null}}));}});
  const result=await client.feed({sort:"saved",colors:["W"],colorMode:"exact"});
  assert.deepEqual(calls[0],{action:"communityDecks.feed",sort:"saved",colors:["W"],colorMode:"exact"});
  const row=result.items[0];assert.equal(row.creator.username,"fixture_creator");assert.equal(row.creator.privateEmail,undefined);
  assert.equal(row.analysis.score,87.4);assert.equal(row.analysis.privateRun,undefined);assert.equal(row.trendingThisWeek,true);
  context={state:"guest",subject:null,generation:2};
  await assert.rejects(client.feed({sort:"saved"}),{code:"sign_in_required"});assert.equal(calls.length,1);
  const guest=await client.feed({sort:"weekly"});assert.equal(guest.items[0].viewer,undefined);
});

test("route sends exact public filters without changing legacy filter request shape",async()=>{
  assert.deepEqual(communityFeedParams({identity:"W",mode:"exact"}),{sort:"newest",colors:["W"]});
  assert.throws(()=>communityFeedParams({sort:"weekly"}),/Invalid sort/);
  assert.throws(()=>communityFeedParams({sort:"saved"}),/Invalid sort/);
  assert.deepEqual(communityFeedParams({sort:"weekly",serverColorMode:true}),{sort:"weekly"});
  let calls=[];
  const route=createCommanderCommunityRoute({client:{feed:async params=>{calls.push(params);return {items:[deck],next:null};}},
    currentContext:()=>member,admission:()=>({status:"admitted",generation:"fixture"}),onChange:()=>{}});
  assert(await route.apply({identity:"W",mode:"exact",serverColorMode:true,sort:"saved",query:"tokens",communityText:true}));
  assert.deepEqual(calls[0],{sort:"saved",query:"tokens",colors:["W"],colorMode:"exact"});
  assert.equal(route.snapshot().publications[0].id,deck.id);
  route.dispose();
});
