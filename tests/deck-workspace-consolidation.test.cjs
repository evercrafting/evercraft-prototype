const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const vm=require("node:vm");
const s=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
function section(from,to){const start=s.indexOf(from),end=s.indexOf(to,start+from.length);assert(start>=0&&end>start);return s.slice(start,end);}
function scope(values,functions){const ctx=vm.createContext(values);vm.runInContext(functions,ctx);return ctx;}
test("legacy owner routes enter the same Deck workspace; strict account route boundaries stay unchanged",()=>{
 const ctx=scope({},section("function deckWorkspaceRouteBase(","function ju(")+section("function mountedAccountDeckRoute(","function mountedAccountRoute("));
 const id="a1234567-abcd-1234-aaaa-aabbccddeeff";
 for(const base of ["deck","list","analysis","synergy","play","upgrades"]){
  const route=ctx.mountedAccountDeckRoute("#/"+base+"/"+id);
  assert.equal(route.id,id);assert.equal(route.base,base==="deck"?"list":base);
 }
 assert.equal(ctx.mountedAccountDeckRoute("#/deck/"+id+"?section=bracket").base,"list");
 for(const hash of ["#/s/"+id,"#/deck/unknown","#/deck/"+id+"?evil=1","#/deck/"+id+"/c/anything"])
  assert.equal(ctx.mountedAccountDeckRoute(hash),null);
 assert.match(s,/sc=\[\["list","Deck",m.grid\],\["analysis","Analysis",m.bars\],\["synergy","Synergy",m.swap\]\]/);
 assert.match(s,/deck:ud,list:ud,analysis:yd/);
 assert.match(section("function ju(","function releaseScreenEffects("),/t=deckWorkspaceRouteBase\(e\[0\]\|\|"home"\)/);
});
test("Deck uses editor with native deck return, visible copyright credit, playtest and no redundant editor self-link",()=>{
 const editor=section("function ud(","function decklistIssueText(");
 assert.match(editor,/back:"#\/decks",backLabel:"Decks",title:"Deck"/);
 assert.match(editor,/decklistRenameTitle\(E\)/);
 assert.match(editor,/deckWorkspaceIdentity\(E\)/);
 assert.match(editor,/data-commander-cover-caption/);
 assert.doesNotMatch(editor,/decklist-art-information" hidden/);
 assert.match(editor,/#\/play\//);
 assert.doesNotMatch(editor,/>Edit deck</);
 assert.match(editor,/decklistQuickAdd\(\)/);
 assert.match(editor,/decklistCategoryControls\(n\)/);
});
test("current strategy is not presented for an unsaved or stale deck",()=>{
 const ctx=scope({deckDraftCommanderIds:()=>["cmd"],F:{cmd:{}},Ft:()=>[1],Qc:()=>"Mono-black",ed:()=>"",o:String,ue:()=>({}),Ht:()=>ctx.status,hasReadinessDraft:()=>ctx.draft,ia:()=>({engine:{}}),commanderPlanPresentation:()=>({name:"Saved strategy"}),status:"current",draft:false},section("function deckWorkspaceIdentity(","function ud("));
 assert.match(ctx.deckWorkspaceIdentity({}),/Saved strategy/);
 ctx.draft=true;assert.doesNotMatch(ctx.deckWorkspaceIdentity({}),/Saved strategy/);
 ctx.draft=false;ctx.status="stale";assert.doesNotMatch(ctx.deckWorkspaceIdentity({}),/Saved strategy/);
});
test("Analysis supports verified zero and unavailable distinctly; no guessed Game Changer count",()=>{
 const ctx=scope({deckGameChangerFact:()=>ctx.fact,o:String},section("function analysisGameChangerSummary(","function analysisSnapshot("));
 for(const [status,count,expected] of [["current",0,/Verified<\/small>.*>0<\/strong>/],["last-verified",2,/Last verified<\/small>.*>2<\/strong>/],["unavailable",null,/Unavailable<\/small>.*>—<\/strong>/]]){
  ctx.fact={status,count};assert.match(ctx.analysisGameChangerSummary({},{}),expected);
 }
});
test("reviewed combos are on Synergy, retain a current-evidence guard and explicit partial coverage",()=>{
 assert.doesNotMatch(section("function analysisCompactActions(","function synergyDeckComboEntry("),/analysis-deck-combos/);
 assert.match(section("function renderSynergyPage(","function refreshSynergyResults("),/synergyDeckComboEntry\(\)/);
 assert.match(section('I["analysis-deck-combos"]','function renderSynergyPage('),/M.base!=="synergy"\|\|!run\|\|Ht\(deck\)!=="current"\|\|hasReadinessDraft\(deck\)/);
 assert.match(section('I["analysis-deck-combos"]','function renderSynergyPage('),/No match is not proof that the deck has no combos/);
});
