import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {connectInstalledCommanderCommunity,connectAdmittedInstalledCommanderCommunity} from "../commander-intelligence/community-installed-host.mjs";
const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
test("mounted route uses stable slot outside catalog replace target, and public search ignores individual identity",()=>{
 const qc=app.slice(app.indexOf("function qc(){"),app.indexOf("function directoryPreviewNotice"));
 assert(qc.indexOf("data-commander-community-slot")>0);
 assert(qc.indexOf("data-commander-community-slot")<qc.indexOf('id="cres"'));
 assert.equal((app.match(/data-commander-community-slot hidden/g)||[]).length,1);
 const resolver=app.slice(app.indexOf("async function resolveCommunityPublicSearch("),app.indexOf("if(communitySlot)communitySlot.resolvePublicSearch"));
 assert.match(resolver,/vi\(commanderSearchTerm\(query\),"\(is:commander or t:background\) f:commander"/);
 assert.doesNotMatch(resolver,/directoryFilterTerms|commanderLocalPool|commanderStarterPool/);
 assert.match(app,/syncCommunitySelection\(query,filters/);
});
test("dark production composition initializes neither network nor DOM without explicit capability receipt",async()=>{
 const bomb=()=>{throw Error("must not run")};
 assert.equal(connectInstalledCommanderCommunity({enabled:false,window:null,client:null,admission:bomb}),null);
 assert.equal(await connectAdmittedInstalledCommanderCommunity({enabled:false,account:{snapshot:bomb},pagesClient:{communityDeckClient:bomb},admission:bomb}),null);
 const account={snapshot:()=>({state:"signed-out",generation:1}),syncScope:()=>null,localAccess:()=>true};
 assert.equal(await connectAdmittedInstalledCommanderCommunity({enabled:true,account,pagesClient:{communityDeckClient:bomb},admission:()=>null}),null);
 const expired={...account,snapshot:()=>({state:"signed-out",generation:1,reason:"expired"})};
 assert.equal(await connectAdmittedInstalledCommanderCommunity({enabled:true,account:expired,pagesClient:{communityDeckClient:bomb},admission:()=>({status:"admitted",generation:"qa"})}),null);
});
test("revoked receipt during existing client initialization never mounts and known signed-out local context stays guest",async()=>{
 let generation="qa",calls=0;
 const account={snapshot:()=>({state:"signed-out",generation:1}),syncScope:()=>null,localAccess:()=>true};
 const pagesClient={async communityDeckClient({enabled,currentContext}){
   calls++;assert.equal(enabled,true);assert.equal(currentContext().state,"guest");
   generation=null;return {};
 }};
 assert.equal(await connectAdmittedInstalledCommanderCommunity({enabled:true,account,pagesClient,admission:()=>generation?{status:"admitted",generation}:null}),null);
 assert.equal(calls,1);
});
test("actual Pages client factory reuses its existing origin and returns only the exact #787 transport methods",async()=>{
 const {pagesClient}=await import("../installed-social/pages-client.mjs");
 const browser={location:{href:"https://qa-pages.invalid/evercraft/#/cards/commanders"},localStorage:{getItem:()=>null}};
 const calls=[];
 const client=pagesClient({browser,appURL:"https://qa-pages.invalid/evercraft/",brokerURL:"https://qa-broker.invalid/",
  keys:{},transport:async(url,opt)=>{calls.push({url:String(url),opt});return new Response(JSON.stringify({data:{items:[],next:null}}),{status:200});}});
 assert.equal(await client.communityDeckClient({enabled:false}),null);assert.equal(calls.length,0);
 const read=await client.communityDeckClient({enabled:true,currentContext:()=>({state:"guest",subject:null,generation:1})});
 assert.deepEqual(await read.feed(),{items:[],next:null});
 assert.equal(calls[0].url,"https://qa-broker.invalid/account/community/decks");assert.equal(calls[0].opt.headers.Authorization,undefined);
 assert.equal("verifiedSession" in read,false);assert.equal("sameSession" in read,false);
});
