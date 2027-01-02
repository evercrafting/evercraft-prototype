const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const test=require("node:test");
const app=readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const extract=(from,to)=>{const i=app.indexOf(from),j=app.indexOf(to,i);assert(i>=0&&j>i);return app.slice(i,j)};
function fixture({count=100,engine=true,incomplete=false,state="current",draft=false}={}){
 const run={count,at:"2026-12-28T12:00:00Z",score:73.1,manual:true,engine:engine?{}:undefined};
 const report={score:run.score,engine:run.engine,incomplete,planLabel:"Kindred"};
 const deck={id:"qa",runs:[run]};
 const ctx={E:deck,ot:{entryDeck:null,running:false},ue:()=>run,Ht:()=>state,hasReadinessDraft:()=>draft,ia:()=>report,
  deckAnalysisHeader:()=>"<header>Analysis</header>",deckReadinessMarkup:()=>"<section>Analyze deck</section>",
  analysisCompletion:null,analysisReveal:null,commanderDisplayReport:()=>({}),commanderRunNumber:()=>5,commanderHistoricalBracket:()=>null,
  commanderPlanPresentation:()=>({name:"Kindred"}),analysisScoreTitle:()=>"<h1>EverCraft Score</h1>",
  analysisDial:(score)=>'<div class="analysis-dial" data-score="'+score+'"></div>',analysisInsights:()=>"<section>What to fix first</section>",
  analysisSnapshot:()=>"<section>Score breakdown</section>",o:String,Oe:()=> "Dec 28, 2026",m:{next:"<svg></svg>",refresh:"<svg></svg>",dice:"<svg></svg>"}};
 runInNewContext(extract("function analysisPlaytestLink(","function deckReadinessMarkup(")+
  extract("function compactAnalysisHistoryRuns(","I[\"analysis-history-open\"]")+
  extract("function analysisCompactActions(","function synergyDeckComboEntry(")+
  extract("const analysisRevealedRuns=new Set();","var kd=")+"\nthis.render=yd;",ctx);
 return {ctx,render:()=>ctx.render()};
}
const hero=html=>html.slice(html.indexOf('aria-labelledby="analysis-score-title"'),html.indexOf("What to fix first"));
test("complete analysis keeps score and rerun, moves methodology once into More analysis",()=>{
 const html=fixture().render(),head=hero(html);
 assert.match(head,/EverCraft Score/);assert.match(head,/Reanalyze/);
 assert.match(head,/data-score="73.1"/);assert.match(head,/data-a="analysisbracket"/);
 assert.doesNotMatch(head,/data-a="scoreinfo"/);
 assert.match(head,/analysis-compact-meta/);assert.match(head,/100 cards · Analyzed Dec 28, 2026/);
 assert.match(head,/data-analysis-playtest/);assert.match(head,/analysis-bracket-tile/);assert.match(head,/analysis-strategy-tile/);
 assert.equal((html.match(/data-a="scoreinfo"/g)||[]).length,1);
 assert.match(html,/aria-label="More analysis"[\s\S]*data-a="analysis-history-open"[\s\S]*data-a="scoreinfo" aria-label="How it’s scored"/);
 assert.match(html,/What to fix first/);assert.match(html,/Score breakdown/);
});
test("unusual count and incomplete card coverage remain visible",()=>{
 for(const count of [99,101,102,103]){
  const html=fixture({count,incomplete:true}).render();
  assert.match(html,new RegExp(count+" cards · Analyzed Dec 28, 2026"));assert.match(html,/Card data incomplete/);
 }
 const full=fixture({incomplete:true}).render();
 assert.match(hero(full),/100 cards · Analyzed Dec 28, 2026/);assert.match(hero(full),/Card data incomplete/);
});
test("legacy results without engine history keep their date without inventing score evidence",()=>{
 const html=fixture({engine:false}).render();
 assert.match(html,/100 cards · Analyzed Dec 28, 2026/);assert.doesNotMatch(html,/data-a="scoreinfo"|data-a="analysis-history-open"/);
 assert.match(html,/data-analysis-playtest/);assert.match(html,/data-score="73.1"/);
});
test("stale or edited decks still go to readiness, not saved score",()=>{
 for(const options of [{state:"stale"},{draft:true}]){
  const html=fixture(options).render();
  assert.match(html,/Analyze deck/);assert.doesNotMatch(html,/analysis-dial|scoreinfo|analysis-compact-meta/);
 }
});
