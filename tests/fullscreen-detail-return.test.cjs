const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
const take=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
test("alternate exact printing retains its browse group and logical card key",()=>{
  const card={s:"a",sid:"first",fin:["nonfoil"]};
  const q={c:card,p:{id:"alternate"},fin:"foil",directory:true,tileReleaseGroup:"directory-search"};
  const image={closest(selector){return selector==="#cdimg"?this:null;}};
  const {releaseGroup,key,printing,directoryDetail}=runInNewContext(take("function enlargedSelection(image){","function selectedEnlargedArtwork(")+"\nenlargedSelection(image)",{
    q,image,printingPreviewRows:"#pkgrid [data-pid], #cdstrip [data-cdp]",directoryDetailBack:()=>"",
    releaseViewerKey:c=>c.s,printingPreviewSelection:(c,p,finish)=>({card:c,printing:{id:p.id,finish}})
  });
  assert.equal(releaseGroup,"directory-search");
  assert.equal(key,"a");
  assert.equal(printing.id,"alternate");
  assert.equal(printing.finish,"foil");
  assert.equal(directoryDetail,true);
});
test("visible committed card replaces only the mounted detail payload, including when group is absent",()=>{
  const first={s:"a",sid:"a",fin:["nonfoil"]},last={s:"c",sid:"c",fin:["foil"]};
  const q={s:first.s,c:first,p:{id:"a"},fin:"nonfoil",deck:"deck",commanderDiscover:true};
  const img={dataset:{}},control={},container={
    artworkRequest:{},querySelector:selector=>selector==="img"?img:control
  };
  const sheet={isConnected:true,querySelector:selector=>selector==="#cdimg"?container:{}};
  const view={directoryDetailSource:{sheet,detail:q,route:"#/cards"},c:last,printing:{id:"c",finish:"foil"},back:true,lo:"return-back",front:"return-front"};
  const calls=[];
  const context={q,view,location:{hash:"#/cards"},releaseViewerKey:c=>c.s,
    ut:(slug,options)=>{calls.push([slug,options]); context.q={s:slug,c:options.directoryCard,p:{id:"c"},fin:options.returnFinish};},
    refreshPreviewFaceControl(){},directoryDetailArtName:()=>"reverse",hideSharedOrigin:(v,node)=>assert.equal(node,container),
    visibleCardRect:()=>({w:240,h:335})};
  const actual=runInNewContext(take("let retargetDiscoveryDetail=()=>{};","function promoteSharedReturn(")+"\nrestoreDirectoryFullscreenDetail(view)",context);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],"c");
  assert.equal(calls[0][1].reuseCardDetail,sheet);
  assert.equal(calls[0][1].commanderDiscover,true);
  assert.equal(calls[0][1].returnFinish,"foil");
  assert.equal(calls[0][1].directoryFace.url,"return-back");
  assert.equal(img.src,"return-back");
  assert.equal(img.dataset.releaseSid,"c");
  assert.equal(container.artworkRequest,undefined);
  assert.equal(view.restoredDirectoryControl,control);
  assert.equal(actual.w,240);
  // A late callback from an old route cannot reopen or replace anything.
  context.location.hash="#/home";
  runInNewContext("restoreDirectoryFullscreenDetail(view)",context);
  assert.equal(calls.length,1);
});
test("fullscreen return stages the selected detail before reveal and promotes decoded art atomically",()=>{
  assert.match(app,/if\(view\.directoryDetailSource\)return restoreDirectoryFullscreenDetail\(view\)/);
  assert.match(app,/const target=syncSharedReturn\(view\);[\s\S]*?animateSharedCard\(view,/);
  assert.match(app,/scroll\.replaceChildren\(next\.content\);\s*return reuseCardDetail/);
  assert.match(app,/destination\.replaceWith\(bitmap\);[\s\S]*?view\.d\.hidden=true;[\s\S]*?hideSharedOrigin\(view,null\)/);
  assert.match(app,/function finishSharedLightbox\(view,[\s\S]*?promoteSharedReturn\(view,restore\);\s*view\.d\.remove\(\)/);
  assert.match(app,/const retained=returned&&\(rows\.find\(card=>card\.id===returned\)/);
  assert.match(app,/if\(t\.directoryDetailSource\)\{[\s\S]*?restoreDirectoryFullscreenDetail\(t\);\s*\}(?:else if\(t\.sourceSurface\)\{[\s\S]*?syncSharedReturn\(t\);\s*\})?\s*e\.classList\.add\("is-card-pulling"\)/);
  assert.match(css,/\.lb\[data-shared-detail\],\.lb\[data-shared-detail\]\.out\{background:transparent\}/);
  assert.match(css,/\.lb\[data-shared-detail\]:is\(\.is-card-pulling,\.is-shared-moving\) :is\(\.lb-x,\.lb-flip,\.card-viewer-grip\)\{transition:none\}/);
});

test("vertical pull owns the committed card and paints during a horizontal settle",()=>{
  assert.match(app,/if\(s\?\.axis==="y"&&\(t\.s===1\|\|s\.zoomedGrip\)&&\s*\(t\.directoryDetailSource\|\|(?:t\.sourceSurface\|\|)?!t\.slide&&t\.requestedIndex==null\)\)\{\s*if\(!reduced\.matches\)paintEnlargedPull/);
  assert.match(app,/t\.requestedIndex=null;t\.afterDrag=null;t\.queuedSteps=\[\];\s*restoreDirectoryFullscreenDetail\(t\)/);
  assert.match(app,/if\(\(t\.slide\|\|t\.requestedIndex!=null\)&&!\(s\.axis==="y"&&\(?t\.directoryDetailSource(?:\|\|t\.sourceSurface\))?\)\)/);
});

 test("an on-demand Synergy swipe recovers a stale URL without a cached printing ID",async()=>{
  const first={n:"Example",s:"example"},resolved={...first,sid:"exact"};
  const view={list:["example"],synergy:["Example"]};
  class FakeImage { dataset={}; naturalWidth=672; async decode(){} }
  const get=runInNewContext(take("function enlargedNeighbor(","function warmEnlargedNeighbors")+"\nenlargedNeighbor",{
    W:view,Image:FakeImage,synergyCard:()=>first,enlargedNeighborSources:()=>["stale"],navigator:{onLine:true},
    bn:async url=>{if(url==="stale")throw Error("gone");return {naturalWidth:672}},
    upgradeArtworkPrinting:c=>c.sid,exactArtworkPrinting:id=>id==="exact",In:{lock:0},nt:n=>n.toLowerCase(),
    lookupSynergyCard:async()=>resolved,upgradeImage:()=>"fresh",recoverPrintingArtwork:async(url,id)=>id==="exact"?"fresh":null,
    recoveredPrintingArt:new Map(),artworkRecoveryKey:()=>"key"
  });
  const neighbor=get(view,0);neighbor.urgent=true;
  assert.equal(await neighbor.ready,true);assert.equal(neighbor.url,"fresh");assert.equal(neighbor.card,resolved);
});
