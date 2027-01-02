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
test("Deck Edit restores compact native header without Overview extras",()=>{
 const editor=section("function ud(","function decklistIssueText(");
 assert.match(editor,/back:"#\/decks",backLabel:"Decks",title:"Decklist"/);
 assert.match(editor,/decklistRenameTitle\(E\)/);
 assert.match(editor,/decklist-art-information" hidden/);
 assert.match(editor,/data-commander-cover-caption/);
 assert.doesNotMatch(editor,/deck-workspace-(?:identity|strategy|actions)|#\/play\/|>Edit deck</);
 assert.match(editor,/decklistQuickAdd\(\)/);
 assert.match(editor,/decklistCategoryControls\(n\)/);
 assert.doesNotMatch(s,/function deckWorkspaceIdentity\(/);
});
test("Deck Edit keeps the original three live stats and no duplicate legality or strategy",()=>{
 const ctx=scope({ke:()=>100,kn:()=>({eff:35,mdfc:3}),Ve:()=>({}),b:{qty:{}},E:{},deckMarketSummary:()=>({}),decklistMarketSummary:()=>({}),deckMarketAccessibleLabel:()=>"$1,772.35",deckMarketAmount:()=>"$1,772.35",landCompositionText:()=> "35 effective lands including 3 MDFCs",o:String},section("function Pi(","function syncDecklistLandHeading("));
 const markup=ctx.Pi();
 assert.deepEqual([...markup.matchAll(/<dt>(.*?)<\/dt>/g)].map(m=>m[1]),["Cards","Effective lands","Est. deck value"]);
 assert.match(markup,/>100<\/span><small> \/ 100/);
 assert.match(markup,/>35<\/span>/);
 assert.match(markup,/3 MDFCs/);
 assert.match(markup,/\$1,772\.35/);
 assert.doesNotMatch(markup,/deck-workspace-legality|Needs attention|Commander ·|Playtest/);
});
test("Playtest has one entry in shared Analysis, including not-yet-analyzed decks",()=>{
 const ctx=scope({o:String,m:{dice:"<svg>dice</svg>",next:"<svg>next</svg>"},compactAnalysisHistoryRuns:()=>[{score:72.5}]},section("function analysisPlaytestLink(","function deckReadinessMarkup(")+section("function analysisCompactActions(","function synergyDeckComboEntry("));
 const deck={id:"test-deck"};
 assert.equal((ctx.analysisPlaytestLink(deck,true).match(/data-analysis-playtest/g)||[]).length,1);
 assert.match(ctx.analysisPlaytestLink(deck,true),/href="#\/play\/test-deck"/);
 const ydSrc=section("function yd(","var kd=");
 assert.equal((ydSrc.match(/data-analysis-playtest/g)||[]).length,1);
 assert.match(ydSrc,/href="#\/play\/'\+o\(deck\.id\)/);
 assert.equal((ctx.analysisCompactActions(deck,{},{engine:{}}).match(/data-analysis-playtest/g)||[]).length,0);
 assert.match(ctx.analysisCompactActions(deck,{}, {engine:{}}),/Analysis history/);
 assert.doesNotMatch(ctx.analysisCompactActions(deck,null,{}),/Analysis history/);
 const readiness=section("function deckReadinessMarkup(","function compactAnalysisHistoryRuns(");
 assert.match(readiness,/!upgrades\?analysisPlaytestLink\(deck,true\)/);
 assert.match(section("function yd(","var kd="),/analysisCompactActions\(deck,run,a\)/);
 assert.match(section("function Au(","function playtestKnownCard("),/fromAnalysis\?"#\/analysis\/":"#\/list\/"/);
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
test("potential combo viewer resolves only exact saved roster and current owned cards; rejects ambiguous or unresolved names",()=>{
 const sol={s:"sol-ring",n:"Sol Ring"},same={s:"other-ring",n:"Sol Ring"},gisa={s:"ghoulcaller-gisa",n:"Ghoulcaller Gisa"};
 const catalog={["sol-ring"]:sol,["other-ring"]:same,["ghoulcaller-gisa"]:gisa};
 const ctx=scope({ee:id=>catalog[id],o:String,be:()=>"<img>"},section("function comboDeckEntries(","function upgradeComboIssues(")+section("const synergyFlagSheetOwners=",'I["analysis-deck-combos"]'));
 const deck={cmd:["ghoulcaller-gisa"],cards:{"sol-ring":1,"other-ring":1,"ghoulcaller-gisa":1}};
 const run={list:{"sol-ring":1,"ghoulcaller-gisa":1},engine:{comboFlags:[{cards:["Sol Ring","unknown"]}]}};
 assert.deepEqual(Array.from(ctx.synergyFlagCards(deck,run),row=>row.card.s),["sol-ring"]);
 assert.match(ctx.synergyFlagCardMarkup(deck,run,"Sol Ring"),/data-source="flag" data-s="sol-ring"/);
 assert.doesNotMatch(ctx.synergyFlagCardMarkup(deck,run,"unknown"),/<button/);
 run.list["other-ring"]=1;assert.doesNotMatch(ctx.synergyFlagCardMarkup(deck,run,"Sol Ring"),/<button/);
 delete deck.cards["other-ring"];delete deck.cards["sol-ring"];
 assert.doesNotMatch(ctx.synergyFlagCardMarkup(deck,run,"Sol Ring"),/<button/);
 assert.match(section('I["synergy-account-card"]=',"let synergyViewerSequence"),/owner\.deck!==E\|\|owner\.run!==run\|\|owner\.account!==accountShellDocument/);
 assert.match(section('I["synergy-account-card"]=',"let synergyViewerSequence"),/accountShellDocument&&!accountShellDocument\.guard\(\)/);
});

test("Analysis-to-Playtest is a real child visit and preserves the Forge/deck visit for Back",()=>{
 for(const parentHash of ["#/tools","#/list/test-deck"]){
  const parent={key:1,hash:parentHash,tab:parentHash==="#/tools"?"tools":"decks",parent:null,top:0};
  const analysis={key:2,hash:"#/analysis/test-deck",tab:parent.tab,parent:1,top:0};
  const routes=new Map([[1,parent],[2,analysis]]);
  let next=3,hash="#/play/test-deck",pin={id:2,previous:1};
  const ctx=scope({
   routeVisit:analysis,routeVisits:routes,routeArrival:null,routePosition:2,tabVisits:new Map(),
   M:{base:"analysis",id:"test-deck"},et:{list:1,analysis:1,play:1,synergy:1},
   visitHash:()=>hash,visitState:()=>pin,routeTab:()=>null,re:()=>137,
   rememberRouteView:(_r,entry,top)=>entry.top=top,
   workspaceKey:(_r,h)=>h,workspaceViews:new Map(),fo:{},
   newRouteVisit:(h,tab,p,top)=>{const entry={key:next++,hash:h,tab,parent:p?.key??null,top};routes.set(entry.key,entry);return entry},
   setRouteVisit:(entry,previous)=>{ctx.routeVisit=entry;ctx.previous=previous}
  },section("function beginRouteVisit(","function updateRouteInPlace("));
  ctx.beginRouteVisit({base:"play",id:"test-deck",q:{}},true);
  assert.equal(ctx.routeVisit.parent,analysis.key);assert.equal(ctx.previous,analysis.key);
  assert.equal(routes.get(ctx.routeVisit.parent),analysis);assert.equal(analysis.parent,parent.key);
  // Browser Back restores the actual original Analysis visit and scroll position.
  ctx.M={base:"play",id:"test-deck"};hash=analysis.hash;pin={id:analysis.key,previous:parent.key,position:2};
  const arrival=ctx.beginRouteVisit({base:"analysis",id:"test-deck",q:{}},true);
  assert.equal(ctx.routeVisit,analysis);assert.equal(ctx.routeVisit.parent,parent.key);assert.equal(arrival.top,137);
  // The real Deck/Synergy tab switch is still a sibling workspace view.
  ctx.M={base:"analysis",id:"test-deck"};hash="#/synergy/test-deck";
  ctx.beginRouteVisit({base:"synergy",id:"test-deck",q:{}},true);
  assert.equal(ctx.routeVisit.parent,parent.key);
 }
});
test("Decklist glass material is identical at rest and while a touchscreen retains active",()=>{
 const css=fs.readFileSync(path.join(__dirname,"../styles.css"),"utf8");
 assert.match(css,/#listmain \.dsec-h,#listmain button\.dsec-h:active\{[^}]*background:var\(--ec-glass-sheen\),rgba\(var\(--ec-glass-rgb\),var\(--ec-glass-dense\)\);[^}]*box-shadow:inset 0 0 0 1px rgba\(255,255,255,\.065\);/s);
});
