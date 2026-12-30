const {test}=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("function releaseViewportKey("),app.indexOf("function magicExpansionSchedule("))+app.slice(app.indexOf("function magicReleaseTab("),app.indexOf("function magicPreviewRoute("))+app.slice(app.indexOf("function magicSelectedExpansion("),app.indexOf("function magicCardsForExpansion("));
function fixture(){
 const surfaceArt=new Map(),location={hash:"#/new/previews"},calls=[],mounted=[];
 const rows=Array.from({length:12},(_,i)=>({id:"expansion:"+i,art:{path:"img/releases/"+i+".webp"}}));
 const groups=Array.from({length:8},(_,i)=>({id:"group:"+i,art:{path:"img/releases/g"+i+".webp"}}));
 const context={G:{},surfaceArt,location,M:{base:"new"},magicSearch:"",fo:{previews:"Upcoming Sets",revealed:"Recently Revealed",precons:"Commander Precons",sl:"Secret Lair"},
  o:String,magicUpcomingExpansions:()=>rows,magicExpansionRecords:()=>rows,expansionArtworkFor:r=>r.art,
  Ma:()=>groups,magicPreviewBalanced:r=>r,magicPreviewPresentationGroups:r=>r,magicPreviewSetArtwork:g=>g.art,
  stageSurfaceArt(key,source){const prior=surfaceArt.get(key);if(prior?.source===source)return prior;
   let settle;const entry={key,source,state:"pending",ready:new Promise(resolve=>settle=resolve),
    finish(){entry.state="ready";settle(true)}};surfaceArt.set(key,entry);return entry;},
  adoptSurfaceArt:(target,entry)=>mounted.push({target,entry}),refreshMagicFeed:()=>calls.push("refresh")};
 const api=vm.runInNewContext(source+";({stageReleaseViewportArtwork,adoptReleaseViewportArtwork,deferReleaseFeedArtwork})",context);
 return {api,rows,groups,surfaceArt,location,calls,mounted};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test("near viewport stages exact hero and only three rail covers; flat gallery has no marketing art; changed selection prunes old keys",()=>{
 const f=fixture(),route={base:"new",id:"previews",q:{}};
 const entries=f.api.stageReleaseViewportArtwork(route);
 assert.equal(entries.length,4);
 assert.deepEqual(Array.from(entries.slice(0,4),e=>e.source),["img/releases/0.webp","img/releases/1.webp","img/releases/2.webp","img/releases/3.webp"]);
 for(const e of entries)e.finish();
 assert.equal(f.api.stageReleaseViewportArtwork(route)[1],entries[1],"warm route retains the exact node entry");
 const selected=f.api.stageReleaseViewportArtwork({...route,q:{release:"expansion:4"}});
 assert.equal(selected[0].source,"img/releases/4.webp");assert.equal(f.surfaceArt.size,4);
 assert(!f.surfaceArt.has("release-viewport:hero:expansion:0"));
 assert.equal(f.api.stageReleaseViewportArtwork({base:"new",id:"precons",q:{}}).length,0);
 assert.equal(f.api.stageReleaseViewportArtwork({base:"new",id:"revealed",q:{}}).length,0);
 assert.equal(f.api.stageReleaseViewportArtwork({base:"new",id:"previews",q:{all:"1"}}).length,0);
});
test("publish only exact ready source and suppress an obsolete asynchronous paint",async()=>{
 const f=fixture(),route={base:"new",id:"previews",q:{}},results={isConnected:true};
 assert(f.api.deferReleaseFeedArtwork(results,route));
 const staged=[...f.surfaceArt.values()];
 const entry=staged[1],target={dataset:{releaseSurfaceKey:entry.key},getAttribute:()=>entry.source};
 const wrong={dataset:{releaseSurfaceKey:entry.key},getAttribute:()=>"different.webp"};
 f.api.adoptReleaseViewportArtwork({querySelectorAll:()=>[target,wrong]});
 assert.equal(f.mounted.length,0);
 for(const e of staged)e.finish();
 await tick();assert.deepEqual(f.calls,["refresh"]);
 f.api.adoptReleaseViewportArtwork({querySelectorAll:()=>[target,wrong]});
 assert.equal(f.mounted.length,1);assert.equal(f.mounted[0].entry,entry);
 assert(f.api.deferReleaseFeedArtwork(results,{...route,q:{release:"expansion:8"}}));
 f.location.hash="#/home";for(const e of f.surfaceArt.values())e.finish();await tick();
 assert.deepEqual(f.calls,["refresh"]);
});
