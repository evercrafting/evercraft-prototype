const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
const part=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const escape=x=>String(x).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
const context=vm.createContext({M:{id:"cards"},h:{prefs:{cxFilters:{colors:"W"}}},o:escape,m:{next:"<svg></svg>"},directoryLabels:{W:"White",U:"Blue",B:"Black",R:"Red",G:"Green",C:"Colorless"},commanderDetailKey:c=>c.sid,commanderBrowseArtwork:c=>'<img src="'+c.sid+'">',commanderBuildButton:()=>"<button>Build deck</button>",directoryCommanderNote:()=>"Actual evidence",commanderLabel:()=>"Commander"});
vm.runInContext(part("function discoveryFilterPrefs","function directoryActiveFilterCount")+part("function commanderBrowseLinks","function commanderBundledArtwork")+part("const discoveryStrategies=","I.cxallcatalog="),context);
test("Card Directory omits Commander Discovery links while keeping independent filter state",()=>{
 const card=context.commanderBrowseLinks();
 assert.equal(card,"");
 context.M.id="commanders";context.setDiscoveryFilterPrefs({colors:"B"});
 assert.equal(context.discoveryFilterPrefs().colors,"B");
 assert.match(context.commanderBrowseLinks(),/href="#\/cards"/);
 context.M.id="cards";assert.equal(context.discoveryFilterPrefs().colors,"W");
 assert.match(source,/var La=\{released:"Recently Released",upcoming:"Upcoming Cards",printings:"New Printings"\};/);
 assert.doesNotMatch(source,/var La=\{[^}]*discover:/);
});
test("Every illustrated strategy points to an actual search and a shipped scene",()=>{
 const cards=context.discoveryStrategyPaths(false),commanders=context.discoveryStrategyPaths(true);
 const strategies=vm.runInContext("discoveryStrategies",context);
 assert.equal((cards.match(/data-a="cxstrategy"/g)||[]).length,strategies.length);
 assert.equal((commanders.match(/data-commander-strategy=/g)||[]).length,strategies.filter(s=>s.role).length);
 for(const strategy of strategies){
  assert(strategy.query.trim());assert(Number.isInteger(strategy.scene)&&strategy.scene>=0&&strategy.scene<10);
  if(strategy.role)assert(source.includes('"'+strategy.role+'":/'));
 }
 assert.equal(new Set(strategies.map(s=>s.scene)).size,10);assert(fs.existsSync("img/discovery-strategy-atlas.webp"));
 assert.equal((context.discoveryColorPaths().match(/data-commander-color=/g)||[]).length,6);
});
test("Spotlight keeps the exact selected printing, real evidence and existing build action",()=>{
 const html=context.commanderEditorialSpotlight({card:{n:"Example <one>",sid:"exact-id"},discoveryReason:"Matches your tokens strategy"},true);
 assert.match(html,/data-key="exact-id"/);assert.match(html,/Example &lt;one>/);assert.match(html,/Matches your tokens strategy/);
 assert.match(html,/Build deck/);assert.equal(context.commanderEditorialSpotlight(null,false),"");
});
