const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),test=require("node:test");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
function section(from,to){const start=app.indexOf(from),end=app.indexOf(to,start+from.length);assert(start>=0&&end>start);return app.slice(start,end)}
function scope(values,code){const ctx=vm.createContext(values);vm.runInContext(code,ctx);return ctx}
const decks={a:{id:"a",name:"A",opened:2},b:{id:"b",name:"B",opened:3},show:{id:"show",kind:"showcase",name:"Showcase"},test:{id:"test",kind:"test",name:"Test"}};
test("Forge displays only selectable decks in recent order and respects verified account scope",()=>{
 const ctx=scope({accountShellDocument:null,h:{decks}},section("function forgeAnalysisDecks(","function mi("));
 assert.deepEqual(Array.from(ctx.forgeAnalysisDecks(),d=>d.id),["b","a"]);
 ctx.accountShellDocument={state:"ready",guard:()=>true,states:[{deckId:"a",editable:true},{deckId:"b",editable:false}]};
 assert.deepEqual(Array.from(ctx.forgeAnalysisDecks(),d=>d.id),["a"]);
 ctx.accountShellDocument.guard=()=>false;assert.equal(ctx.forgeAnalysisDecks().length,0);
 ctx.accountShellDocument.guard=()=>true;ctx.accountShellDocument.state="retired";assert.equal(ctx.forgeAnalysisDecks().length,0);
});
test("Forge and the deck tab share one Analysis renderer; Forge keeps the exact cinematic header",()=>{
 const ctx=scope({accountShellDocument:null,h:{decks},ae:()=>"<header></header>",primaryArtwork:(route,cls,caption)=>'<div data-route="'+route+'" class="'+cls+'">'+caption+'</div>',renderRecentDeck:(d,{analysis})=>'<a href="#/'+(analysis?"analysis":"list")+'/'+d.id+'">'+d.name+'</a>',m:{decks:"deck",scan:"scanner",next:"next"}},section("function forgeAnalysisDecks(","function hi("));
 const forge=ctx.mi();
 assert.match(forge,/data-route="tools" class="tools-original-art".*<h1>Forge<\/h1>/);
 assert.match(forge,/class="directory-search archive-search"/);
 assert.match(forge,/class="seg directory-tabs directory-category-rail forge-tabs"/);
 assert.match(forge,/#\/analysis\/b/);assert.match(forge,/#\/analysis\/a/);
 assert.doesNotMatch(forge,/Rules &amp; Interactions|Card Price Scanner|tools-tile/);
 const tools=ctx.utilitiesHub();
 assert.match(tools,/#\/tools\/ask/);assert.match(tools,/#\/tools\/scan/);
 assert.doesNotMatch(tools,/tools-original-art|forge-analysis-title/);
 const rowCtx=scope({deckCommanderCoverPresentation:()=>null,Ae:()=>[],Ft:()=>[],ee:()=>null,o:String,decorativeDeckImage:()=>"",deckCommanderLabel:()=>"",commanderCoverCaption:()=>"",m:{next:"next"}},section("function homeRecentArtworkCredit(","function emptyStateAction("));
 assert.match(rowCtx.renderRecentDeck(decks.a),/href="#\/list\/a"/);
 assert.match(rowCtx.renderRecentDeck(decks.a,{analysis:true}),/href="#\/analysis\/a" data-forge-analysis-deck aria-label="Analyze A"/);
 assert.doesNotMatch(rowCtx.renderRecentDeck(decks.show,{analysis:true}),/href=/);
 assert.match(app,/sc=\[\["list","Deck",m.grid\],\["analysis","Analysis",m.bars\],\["synergy","Synergy",m.swap\]\]/);
 assert.match(app,/deck:ud,list:ud,analysis:yd/);
 ctx.h.decks={};assert.match(ctx.mi(),/No decks to analyze yet/);assert.doesNotMatch(ctx.mi(),/#\/analysis\//);
});
test("Tools route admission adds an exact non-mutating destination and preserves utility deep links",()=>{
 const ctx=scope({mountedCollectionsSurface:()=>null},section("function mountedAccountPrimaryRoute(","function mountedAccountPath("));
 assert.equal(ctx.mountedAccountPrimaryRoute("#/utilities").base,"utilities");
 assert.equal(ctx.mountedAccountPrimaryRoute("#/tools").base,"tools");
 assert.equal(ctx.mountedAccountPrimaryRoute("#/tools/ask?card=sol-ring").q.card,"sol-ring");
 assert.equal(ctx.mountedAccountPrimaryRoute("#/tools/scan").base,"scan");
 for(const key of ["#/utilities/forged","#/utilities?evil=1","#/tools/scan?evil=1"])assert.equal(ctx.mountedAccountPrimaryRoute(key),null);
 assert.match(app,/data-forge-analysis-deck.*mounted.primary!=="tools".*forge-analysis-hub/);
 assert.match(app,/mounted.states.some\(row=>row.deckId===id&&row.editable\)/);
 assert.match(app,/const toolsExploreDestination=\{href:"#\/utilities",title:"Tools"/);
 assert.match(app,/back:"#\/utilities",backLabel:"Tools",title:"Rules & Interactions"/);
 assert.match(app,/back:"#\/utilities",backLabel:"Tools",title:"Card Price Scanner"/);
});
