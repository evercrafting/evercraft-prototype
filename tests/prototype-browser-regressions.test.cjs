const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
function extract(start,end,globals={}){
  const ctx=vm.createContext(globals);
  const offset=name=>{const index=app.indexOf("function "+name+"(");return app.slice(index-6,index)==="async "?index-6:index;};
  const i=offset(start);
  assert.ok(i>=0);
  vm.runInContext(app.slice(i,offset(end)),ctx);
  return ctx;
}
test("exact printing rejects a wrong identity or unavailable finish",async()=>{
  const card={oid:"correct",s:"arcane-signet"};
  const request={id:"00000000-0000-4000-8000-000000000123",set:"SLZ",cn:"94",finish:"foil"};
  const valid={id:request.id,oracle_id:"correct",set:"slz",collector_number:"94",finishes:["nonfoil","foil"]};
  const other={...valid,oracle_id:"different"};
  const printing=extract("resolvePrintingSelection","printingApi",{
    Ur:async()=>[other],Ee:async()=>valid,printingApi:()=>"",nt:x=>x
  });
  assert.equal((await printing.resolvePrintingSelection(card,request)).selected,valid);
  request.finish="etched";
  assert.equal((await printing.resolvePrintingSelection(card,request)).selected,null);
});
test("analysis assets time out both before response and during body read",async()=>{
  const ctx=extract("fetchAnalysisAsset","lr",{
    AbortController,setTimeout,clearTimeout,or:file=>file,fetch:()=>new Promise(()=>{})
  });
  await assert.rejects(ctx.fetchAnalysisAsset("engine.js",r=>r.text(),5),/timed out/);
  ctx.fetch=async()=>({ok:true,text:()=>new Promise(()=>{})});
  await assert.rejects(ctx.fetchAnalysisAsset("engine.js",r=>r.text(),5),/timed out/);
  ctx.fetch=async()=>({ok:true,text:async()=>"ready"});
  assert.equal(await ctx.fetchAnalysisAsset("engine.js",r=>r.text(),50),"ready");
});
test("backup rejects wrong schema, unsafe card keys, invalid finish and malformed history",()=>{
  const ctx=extract("readBackupAnalysisHistory","prepareRestoredDeck",{nt:x=>x});
  const pristine={format:"evercraft-browser-backup",version:1,data:{
    cards:{},decks:{d:{name:"QA",cmd:["commander"],cards:{commander:1},pr:{},
      runs:[{at:0,score:Infinity,bracket:2,count:100,manual:true}]}}
  }};
  assert.equal(ctx.parseBackupDecks(pristine)[0].analysisHistory.length,0);
  assert.throws(()=>ctx.parseBackupDecks({...pristine,version:2}),/version 1/);
  const deck=pristine.data.decks.d;
  deck.cards.constructor=1;
  assert.throws(()=>ctx.parseBackupDecks(pristine),/invalid card quantity/);
  delete deck.cards.constructor;
  deck.pr.commander={id:"00000000-0000-4000-8000-000000000123",finish:"invalid"};
  assert.throws(()=>ctx.parseBackupDecks(pristine),/invalid printing/);
});
test("release printing closes the deck viewer before restoring the feed row and focus",()=>{
  const actions=[];
  let scroll=5500;
  const opener={
    getAttribute:()=>"#/list/gisa/c/cemetery-reaper",
    focus:options=>actions.push(options.preventScroll?"focus without scroll":"focus"),
    getBoundingClientRect:()=>({top:610})
  };
  const ctx=extract("restoreReleasePrintingReturn","closeDeckViewer",{
    Rd:()=>{actions.push("close viewer");scroll=0;},
    ve:target=>{actions.push("feed scroll");scroll=target;},
    re:()=>scroll,
    document:{querySelectorAll:()=>[opener]}
  });
  const position=ctx.restoreReleasePrintingReturn({scroll:11000,rowTop:450,href:opener.getAttribute()});
  assert.equal(position,11160);
  assert.deepEqual(actions,["close viewer","feed scroll","focus without scroll"]);
});
test("an upgrade viewer uses current engine role evidence without unlocking stale analysis",()=>{
  const card={n:"Morbid Opportunist"};
  const globals={M:{base:"upgrades"},E:{cmd:[]},ue:()=>({upgrades:[{add:card.n,roles:{addRoles:["draw"]}}]}),
    Ht:()=>"current",Ce:()=>[],_e:{}};
  const ctx=extract("Pd","upgradeProtectionButton",globals);
  assert.equal(ctx.Pd(card),"Adds draw in the analyzed swap.");
  ctx.M.base="list";
  assert.match(ctx.Pd(card),/No specific role detected/);
  ctx.Ht=()=>"stale";
  assert.match(ctx.Pd(card),/Analyze this deck/);
});
