import test from "node:test";
import assert from "node:assert/strict";
import {createCommunityDeckClient} from "../installed-social/community-decks-client.mjs";
import {connectInstalledCommunityLifecycle} from "../commander-intelligence/community-installed-host.mjs";
import {communityFeedParams,filterCommunityPage} from "../commander-intelligence/community-discovery.mjs";
const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
const receipt={status:"admitted",generation:id(40),policyVersion:"verified-fixture"};
const date="2026-12-27",at=date+"T00:00:00Z";
const card={printingId:id(2),oracleId:id(1),quantity:1,finish:"nonfoil"};
const deck={id:id(3),revision:1,format:"commander",creator:{id:id(4),name:"Synthetic fixture"},title:"Verified fixture",description:"",commanders:[card],colorIdentity:["W"],analysis:null,publishedAt:at,updatedAt:at,budget:{cents:9999,asOf:date}};
test("real client accepts only valid admission and complete-list budget, rejects malformed quote or budget request",async()=>{
 let response={data:receipt},requests=[];
 const client=createCommunityDeckClient({enabled:true,brokerURL:"https://fixture.invalid/",appOrigin:"https://pages.invalid/",currentContext:()=>({state:"guest",subject:null,generation:1}),transport:async(url,opt)=>{requests.push(JSON.parse(opt.body));return Response.json(response)}});
 assert.deepEqual(await client.admission(),receipt);
 assert.deepEqual(requests[0],{action:"communityDecks.admission"});
 response={data:{items:[deck],next:null}};
 assert.deepEqual((await client.feed({budgetMaxCents:10000})).items[0].budget,deck.budget);
 assert.deepEqual(requests[1],{action:"communityDecks.feed",budgetMaxCents:10000});
 await assert.rejects(client.feed({budgetMaxCents:0}),{status:400});
 response={data:{items:[{...deck,budget:{cents:0,asOf:date}}],next:null}};
 await assert.rejects(client.feed(),{status:502});
 response={data:{...receipt,generation:"unverified"}};
 await assert.rejects(client.admission(),{status:502});
});
test("budget filtering is server-bound and also guards against missing or above-budget receipt",()=>{
 assert.deepEqual(communityFeedParams({identity:"W",budgetMaxCents:10000}),{sort:"newest",colors:["W"],budgetMaxCents:10000});
 assert.deepEqual(filterCommunityPage([deck,{...deck,id:id(5),budget:null},{...deck,id:id(6),budget:{cents:10001,asOf:date}}],{budgetMaxCents:10000}),[deck]);
});
test("ordinary route lifecycle only probes on a valid account context, fences abandoned route and never publishes",async()=>{
 class Window extends EventTarget {}
 const window=new Window(),doc=new EventTarget(),app=new EventTarget();
 doc.hidden=false;doc.getElementById=()=>app;app.querySelector=()=>null;
 window.document=doc;window.location={hash:"#/home"};window.MutationObserver=class{observe(){}disconnect(){}};
 let state={state:"signed-out",generation:1},calls=0,resolve;
 const account={snapshot:()=>state,syncScope:()=>null,localAccess:()=>true};
 const pagesClient={communityDeckClient:async()=>({admission:({signal})=>{calls++;return new Promise(r=>{resolve=()=>r(receipt);if(signal.aborted)r(receipt);});}})};
 const lifecycle=connectInstalledCommunityLifecycle({window,account,pagesClient});
 await Promise.resolve();assert.equal(calls,0);
 window.location.hash="#/cards/commanders";window.dispatchEvent(new Event("hashchange"));await Promise.resolve();assert.equal(calls,1);
 window.location.hash="#/home";window.dispatchEvent(new Event("hashchange"));resolve();await Promise.resolve();
 state={state:"checking",generation:2};window.location.hash="#/cards/commanders";window.dispatchEvent(new Event("hashchange"));await Promise.resolve();assert.equal(calls,1);
 await assert.rejects(lifecycle.prepareOwner(id(3)),/Verified account required/);lifecycle.dispose();
});
