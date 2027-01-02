const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),test=require("node:test");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const css=fs.readFileSync(path.join(__dirname,"../styles.css"),"utf8");

function section(from,to){
  const start=app.indexOf(from),end=app.indexOf(to,start+from.length);
  assert(start>=0&&end>start,"Missing section "+from+" .. "+to);
  return app.slice(start,end);
}

test("Forge groups decks into Needs work, Ready to analyze, and Tuned with real data only and tappable Needs attention card",()=>{
  const decks={
    over:{id:"over",name:"Shining Force",cmd:["adeline"],cards:{"adeline":1,"plains":102},opened:30,edited:Date.now()},
    ready:{id:"ready",name:"Extinction Event",cmd:["kaalia"],cards:{"kaalia":1,"plains":99},opened:20,edited:Date.now()},
    tuned:{id:"tuned",name:"Endless Horde",cmd:["gisa"],cards:{"gisa":1,"swamp":99},opened:10,runs:[{manual:true,score:86.4}]}
  };
  const ctx=vm.createContext({
    accountShellDocument:null,
    h:{decks},
    o:String,
    ae:()=>"<header></header>",
    primaryArtwork:(route,cls,caption)=>'<div data-route="'+route+'" class="'+cls+'">'+caption+'</div>',
    de:(qty,deck)=>{
      const count=Object.values(qty).reduce((a,b)=>a+b,0);
      return {ok:count===100,count,issues:count===100?[]:[{code:"count",msg:"Count"}]};
    },
    hasReadinessDraft:()=>false,
    ue:d=>d.runs?.[0]||null,
    deckTileAssessmentStatus:(d,r)=>r?"current":"none",
    kn:()=>({eff:37,mdfc:0}),
    Vl:()=>[],
    Ae:d=>d.cmd||[],
    Ft:()=>["W"],
    ee:()=>null,
    commanderLibraryOrdinal:(d,r)=>r?3:null,
    commanderHistoricalBracket:()=>null,
    deckCoverMarketSnapshot:()=>({priced:true,usd:642.1}),
    deckMarketAmount:s=>"$"+s.usd.toFixed(2),
    deckCommanderCoverPresentation:()=>({source:"https://cards.scryfall.io/art_crop/front/test.jpg",position:"55% 20%"}),
    deckCommanderLabel:(names)=>names.join(", "),
    sharedSearchClearMarkup:()=>'<button class="ec-search-clear"></button>',
    directoryFilterButton:()=>'<svg></svg>',
    m:{decks:"D",search:"S",filter:"F",next:">",scan:"SC"}
  });
  vm.runInContext(section("function forgeAnalysisDecks(","function hi("),ctx);
  const html=ctx.mi();
  // Keeps existing Forge hero art and title
  assert.match(html,/data-route="tools" class="tools-original-art".*<h1>Forge<\/h1>/);
  // Uses exact Sanctuary search bar, filter button, and sliding segmented control
  assert.match(html,/id="forge-deck-query"[^>]*placeholder="Find a deck"/);
  assert.match(html,/class="directory-filter-button" data-a="forge-filter-sheet"/);
  assert.match(html,/class="seg directory-tabs directory-category-rail forge-tabs"/);
  // Whole Needs attention card links to Deck Editor (#/list/over) with NO orange Trim button
  assert.match(html,/<a[^>]*href="#\/list\/over"[^>]*class="forge-hero-card"[^>]*data-forge-needs-attention="over"/);
  assert.doesNotMatch(html,/Trim 3|cta-pill/);
  assert.match(html,/3 cards over · 37 lands/);
  // Groups rendered with real data
  assert.match(html,/Ready to analyze/);
  assert.match(html,/Extinction Event/);
  assert.match(html,/Tuned/);
  assert.match(html,/Bracket 3 · \$642\.10/);
  assert.match(html,/class="forge-score-ring"[^>]*aria-label="EverCraft Score 86"/);
});

test("Status dot token uses Tesla blue (#80b3e4) without changing --ec-state-info globally",()=>{
  assert.match(css,/--ec-status-dot-blue:#80b3e4/);
  assert.match(css,/\.notify-dot\{[^}]*background:var\(--ec-status-dot-blue,#80b3e4\)/);
  assert.match(css,/\.forge-status-dot\{[^}]*background:var\(--ec-status-dot-blue,#80b3e4\)/);
  assert.doesNotMatch(css,/:root\{[^}]*--ec-state-info:#80b3e4/);
});
