const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
const style=fs.readFileSync("styles.css","utf8");
const start=source.indexOf("function commanderLandingMarkup(");
const end=source.indexOf("I.cxallcatalog=",start);
const context=vm.createContext({
  m:{next:"<svg></svg>"},
  commanderRules:"Verified rules",
  commanderEditorialSpotlight:row=>row?'<section class="spotlight">'+row.card.sid+'</section>':"",
  discoveryColorPaths:()=>'<section class="colors">color actions</section>',
  discoveryStrategyPaths:commanders=>{assert.equal(commanders,true);return '<section class="strategies">strategy actions</section>'}
});
vm.runInContext(source.slice(start,end),context);
const rows=[1,2,3].map(n=>({card:{sid:"exact-"+n}})),recent=[{card:{sid:"new-exact"}}];
const cardList=items=>'<ul>'+items.map(row=>'<li>'+row.card.sid+'</li>').join("")+'</ul>';
function render(lead,missing=false,newRows=recent){
  return context.commanderLandingMarkup({lead,recent:newRows,layout:'<button data-commander-layout="grid">Grid</button>',cardList,missing});
}
test("Discovery prioritizes the exact spotlight and browse categories ahead of long strategy content",()=>{
  const html=render(rows);
  const expected=['data-commander-tab="all"','class="spotlight"','class="discovery-destinations commander-browse-paths"','class="colors"','data-commander-layout="grid"','exact-2','exact-3','new-exact','class="strategies"','Verified rules'];
  let last=-1;
  for(const marker of expected){const at=html.indexOf(marker);assert(at>last,marker+" is missing or out of order");last=at}
  for(const name of ["all","for-you","hidden-gems","new"])assert(html.includes('data-commander-tab="'+name+'"'));
  assert.equal((html.match(/data-commander-tab="all"/g)||[]).length,1);
  for(const row of [...rows,...recent])assert.equal(html.split(row.card.sid).length-1,1,"each supplied exact printing appears once");
  assert.doesNotMatch(html,/Trending|Popular|Power rating/);
});
test("An unavailable catalog has honest status and leaves all useful browse entry points reachable",()=>{
  const html=render([],true,[]);
  assert.match(html,/commander-feature-empty/);
  assert.match(html,/role="status">Catalog unavailable/);
  assert.match(html,/data-commander-tab="all"/);
  assert.match(html,/data-commander-tab="for-you"/);
  assert.match(html,/data-commander-tab="hidden-gems"/);
  assert.match(html,/data-commander-tab="new"/);
  assert.match(html,/class="colors"/);
  assert.match(html,/class="strategies"/);
  assert.doesNotMatch(html,/class="spotlight"|class="directory-section commander-landing-shelf"/);
});
test("New editorial paint cannot target Card Directory or another route",()=>{
  const marker="/* Commander Discovery editorial redesign.";
  const at=style.indexOf(marker);
  assert(at>=0);
  // All declarations in this last scoped slice are prefixed, including media queries.
  const end=style.indexOf("/* Complete card scans can have white JPEG/WebP pixels",at);
  assert(end>at,"the protected exact-scan corner declaration stays the final block");
  const css=style.slice(at,end).replace(/\/\*[\s\S]*?\*\//g,"");
  const selectors=[...css.matchAll(/([^{}]+)\{/g)].map(m=>m[1].trim()).filter(x=>!x.startsWith("@media"));
  assert(selectors.length>20);
  for(const selector of selectors)assert(selector.startsWith('.directory-archive[data-archive-mode="commanders"] '),selector);
  assert.match(css,/linear-gradient\(0deg,rgba\(8,8,8,.98\)/,"illustrated cards have a legibility scrim");
  assert.match(css,/focus-visible/,"keyboard focus remains visible");
});
