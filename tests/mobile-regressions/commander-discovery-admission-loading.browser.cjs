// Exercise the real installed admission host and mounted community view under
// delayed, failed, retried and revoked account/feed outcomes. Loopback only.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const fixture='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"><main class="screen directory-archive commander-public-page" data-archive-mode="commanders"><div class="directory-surface"><section data-commander-community-slot><div class="journey-community" data-community-admission-state="pending"><p role="status" aria-live="polite">Loading public decks…</p></div></section></div></main></div>';
(async()=>{
 const app=fs.readFileSync("app.js","utf8");
 assert.match(app,/data-community-admission-state="pending"><p role="status" aria-live="polite">Loading public decks…<\/p>/,"normal route first paint is loading");
 const server=await serveHomeScreen(()=>process.cwd(),{transform(file,bytes,url){return file==="/index.html"&&url.searchParams.has("admission-fixture")?fixture:bytes;}});
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:wk?320:390,height:760},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const origin=new URL(server.base).origin;
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.fulfill({status:404,json:{}}));
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.goto(server.base+"?admission-fixture=1#/cards/commanders");
   await p.evaluate(async()=>{
    const {connectInstalledCommunityLifecycle}=await import("/commander-intelligence/community-installed-host.mjs");
    const slot=document.querySelector("[data-commander-community-slot]");
    slot.communityPublicOnly=true;
    slot.communitySelection={visible:true,showFallback:true};
    slot.communityPublicFeed=()=>"for-you";
    const admit=[],feed=[];
    let state={state:"checking",generation:1};
    const account={snapshot:()=>state,syncScope:()=>null,localAccess:()=>state.state==="signed-out"};
    const client={admission:({signal})=>new Promise((resolve,reject)=>admit.push({resolve,reject,signal})),feed:(_params,{signal})=>new Promise((resolve,reject)=>feed.push({resolve,reject,signal}))};
    const host=connectInstalledCommunityLifecycle({window,account,pagesClient:{communityDeckClient:async()=>client}});
    window.qa={admit,feed,state(next){state={state:next,generation:state.generation+1};window.dispatchEvent(new Event("evercraft:account-changed"));},host};
   });
   const shelf=p.locator(".journey-community");
   const waitText=message=>shelf.getByText(message,{exact:true}).waitFor({state:"visible"});
   const fail="Public decks couldn’t load.",loading="Loading public decks…",empty="No public decks have been published yet.";
   await waitText(loading);
   assert.deepEqual(await p.evaluate(()=>[qa.admit.length,qa.feed.length]),[0,0],"checking account cannot admit public feed");
   await p.evaluate(()=>qa.state("signed-out"));
   await p.waitForFunction(()=>qa.admit.length===1);
   await waitText(loading);
   assert.equal(await shelf.getByText(fail,{exact:true}).count(),0);
   assert.equal(await p.evaluate(()=>qa.feed.length),0);
   await p.evaluate(()=>qa.admit[0].reject(Error("Fixture admission refused")));
   await waitText(fail);
   await shelf.getByRole("button",{name:"Retry",exact:true}).tap();
   await p.waitForFunction(()=>qa.admit.length===2);
   await waitText(loading);
   const receipt={status:"admitted",generation:"00000000-0000-4000-8000-000000000001",policyVersion:"qa"};
   await p.evaluate(receipt=>qa.admit[1].resolve(receipt),receipt);
   await p.waitForFunction(()=>qa.feed.length===1);
   await waitText(loading);
   assert.equal(await shelf.getByText(fail,{exact:true}).count(),0);
   await p.evaluate(()=>qa.feed[0].reject(Error("Fixture feed interrupted")));
   await waitText(fail);
   await shelf.getByRole("button",{name:"Retry",exact:true}).tap();
   await p.waitForFunction(()=>qa.feed.length===2);
   await waitText(loading);
   // Account revocation must cancel in-flight public read and may never
   // present the stale empty/public result after the account changed.
   await p.evaluate(()=>qa.state("checking"));
   await waitText(loading);
   assert.equal(await p.evaluate(()=>qa.feed[1].signal.aborted),true);
   await p.evaluate(()=>qa.feed[1].resolve({items:[],next:null}));
   assert.equal(await shelf.getByText(empty,{exact:true}).count(),0);
   await p.evaluate(()=>qa.state("signed-out"));
   await p.waitForFunction(()=>qa.admit.length===3);
   await p.evaluate(receipt=>qa.admit[2].resolve(receipt),receipt);
   await p.waitForFunction(()=>qa.feed.length===3);
   await waitText(loading);
   await p.evaluate(()=>qa.feed[2].resolve({items:[],next:null}));
   await waitText(empty);
   assert.equal(await shelf.locator(".community-deck-preview").count(),0,"verified empty is never fabricated data");
   assert.deepEqual(errors,[]);
   await p.evaluate(()=>qa.host.dispose());
   console.log((wk?"WebKit":"Chromium")+" pending admission/feed, explicit failure retry, account revocation, late response and verified empty PASS");
  }finally{await ctx.close();}
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
