import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {communityFeedParams} from "../commander-intelligence/community-discovery.mjs";
import {createCommanderCommunityRoute} from "../commander-intelligence/community-route.mjs";

const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
const deck={id:id(1),revision:1,title:"Published fixture",format:"commander",creator:{id:id(2),name:"QA"},commanders:[{oracleId:id(3),printingId:id(4),quantity:1,finish:"nonfoil"}],colorIdentity:["W"],analysis:{strategyIds:["tokens"],bracket:3},viewer:{liked:false,saved:false}};
test("Citadel only replaces Commander Discovery, exact rendition paths remain prewarmed",()=>{
 const app=readFileSync("app.js","utf8"),index=readFileSync("index.html","utf8"),sw=readFileSync("sw.js","utf8");
 assert.match(app,/commanders:"moonlit-citadel"/);
 assert.match(index,/commanders:"moonlit-citadel"/);
 assert.match(app,/route==="explore"\?"img\/primary-3x2\/uncharted-seas-/);
 for(const width of [888,1290,1674])assert.equal(readFileSync("img/primary-3x2/moonlit-citadel-"+width+".webp").subarray(8,12).toString(),"WEBP");
 for(const width of [888,1290])assert(sw.includes("img/primary-3x2/moonlit-citadel-"+width+".webp"));
 assert.match(app,/<h2 id="commander-mana-title">Color Identity<\/h2>/);
});
test("Server order remains authoritative; saved state updates only after an exact member receipt",async()=>{
 const requests=[],reactions=[];let scope={state:"member",subject:id(9),generation:1};
 const route=createCommanderCommunityRoute({admission:()=>({status:"admitted",generation:"g"}),currentContext:()=>scope,client:{
  feed:async params=>{requests.push(params);return {items:[deck],next:null}},
  react:async p=>{reactions.push(p);return {enabled:p.enabled}}
 }});
 assert.deepEqual(communityFeedParams({sort:"top"}),{sort:"top"});
 assert.throws(()=>communityFeedParams({sort:"weekly"}));
 assert(await route.apply({sort:"top"}));assert.deepEqual(requests,[{sort:"top"}]);
 assert.equal(route.snapshot().publications[0].viewer.saved,false);
 assert(await route.toggleSaved(deck.id));assert.equal(route.snapshot().publications[0].viewer.saved,true);
 assert.deepEqual(reactions,[{publicationId:deck.id,kind:"save",enabled:true}]);
 scope={state:"guest",subject:null,generation:2};
 assert.equal(await route.toggleSaved(deck.id),false);
 assert.deepEqual(route.snapshot().publications,[]);
 route.dispose();
});
test("Unified public text search routes through broker matching while color and exact style stay authoritative",async()=>{
 const requests=[];
 const route=createCommanderCommunityRoute({admission:()=>({status:"admitted",generation:"g"}),currentContext:()=>({state:"guest",subject:null,generation:1}),client:{feed:async p=>{requests.push(p);return {items:[deck],next:null}}}});
 assert(await route.apply({query:"Published fixture",communityText:true,identity:"W",mode:"exact"}));
 assert.deepEqual(requests.at(-1),{sort:"newest",query:"Published fixture",colors:["W"]});
 assert(await route.apply({query:"Tokens",communityText:true,strategySearch:true,strategy:"tokens"}));
 assert.deepEqual(requests.at(-1),{sort:"newest",strategy:"tokens"});
 route.dispose();
});
test("Returning from a selected commander group with the identical feed filters restores the whole deck feed",async()=>{
 const second={...deck,id:id(7),commanders:[{...deck.commanders[0],oracleId:id(8),printingId:id(10)}]};
 const route=createCommanderCommunityRoute({admission:()=>({status:"admitted",generation:"g"}),currentContext:()=>({state:"guest",subject:null,generation:1}),client:{feed:async params=>({items:params.commanderId?[deck]:[deck,second],next:null})}});
 assert(await route.apply({}));
 const configuration=route.snapshot().groups[0].configuration;
 assert(await route.openCommander(configuration));assert.equal(route.snapshot().configuration,configuration);
 assert(await route.apply({}));assert.equal(route.snapshot().configuration,null);assert.equal(route.snapshot().publications.length,2);
 route.dispose();
});
