const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8"),css=fs.readFileSync("styles.css","utf8");
const part=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const escape=x=>String(x).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
const reviewed=new Map(),context=vm.createContext({M:{id:"cards"},h:{prefs:{cxFilters:{colors:"W"}}},o:escape,m:{next:"<svg></svg>"},directoryLabels:{W:"White",U:"Blue",B:"Black",R:"Red",G:"Green",C:"Colorless"},commanderDetailKey:c=>c.sid,commanderBuildButton:()=>"<button>Build deck</button>",directoryCommanderNote:()=>"Actual evidence",commanderLabel:()=>"Commander",document:{addEventListener(){},querySelectorAll(){return []}},reviewedCommanderIllustration:c=>reviewed.get(c.sid)||null,exactArtworkPrinting:s=>typeof s==="string"&&s.startsWith("print-"),We:(sid,size)=>"https://cards.scryfall.io/"+size+"/"+sid+".jpg"});
vm.runInContext(part("function discoveryFilterPrefs","function directoryActiveFilterCount")+part("const discoveryStrategies=","I.cxallcatalog="),context);
test("Directory and Commanders keep independent filters and only Explore exposes the Commander destination",()=>{
 context.M.id="commanders";context.setDiscoveryFilterPrefs({colors:"B"});
 assert.equal(context.discoveryFilterPrefs().colors,"B");
 context.M.id="cards";assert.equal(context.discoveryFilterPrefs().colors,"W");
 assert.match(source,/const exploreDestinations=\[[\s\S]*?href:"#\/cards\/commanders",title:"Commander Discovery"/);
 assert.doesNotMatch(part("function qc()","function directoryPreviewNotice"),/commanderBrowseLinks|discovery-route-nav/);
 assert.doesNotMatch(part("function discoveryReleaseLinks","function Jd()"),/discovery-route-nav/);
 assert.match(part("function directoryDiscovery","function Jd()"),/directoryToolbar\("discover"/);
});
test("Strategy categories use actual query or role, not generated artwork",()=>{
 const cards=context.discoveryStrategyPaths(false),commanders=context.discoveryStrategyPaths(true);
 const strategies=vm.runInContext("discoveryStrategies",context);
 assert.equal((cards.match(/data-a="cxstrategy"/g)||[]).length,strategies.length);
 assert.equal((commanders.match(/data-commander-strategy=/g)||[]).length,strategies.filter(s=>s.role).length);
 assert.doesNotMatch(cards,/commander-editorial/);assert.match(commanders,/Discover your playstyle/);
 assert.doesNotMatch(css,/discovery-strategy-atlas\.webp/);
 assert.equal((context.discoveryColorPaths().match(/data-commander-color=/g)||[]).length,6);
});
test("Spotlight uses an authorized exact illustration with visible credit, and intact exact card fallback",()=>{
 const card={n:"Example <one>",sid:"print-one",s:"example"};
 const row={card,discoveryReason:"Matches your tokens strategy"};
 const full=context.commanderEditorialSpotlight(row,false);
 assert.match(full,/data-key="print-one"/);assert.match(full,/Example &lt;one>/);assert.match(full,/Matches your tokens strategy/);
 assert.match(full,/normal\/print-one\.jpg/);assert.match(full,/data-editorial-kind="full"/);assert.match(full,/Build deck/);
 reviewed.set(card.sid,{source:"https://cards.scryfall.io/art_crop/print-one.jpg",credit:"Art by Test A",rights:"© Wizards"});
 const art=context.commanderEditorialSpotlight(row,false);
 assert.match(art,/art_crop\/print-one\.jpg/);assert.match(art,/Art by Test A · © Wizards/);
 assert.match(art,/data-editorial-fallback="https:\/\/cards\.scryfall\.io\/normal\/print-one\.jpg"/);
 assert.equal(context.commanderEditorialSpotlight(null,false),"");
});
test("Playstyle representatives are nonduplicated eligible role matches; reviewed art wins",()=>{
 const rows=[{card:{s:"a",sid:"print-a",n:"A"},eligibility:"solo",roles:["Tokens"]},{card:{s:"b",sid:"print-b",n:"B"},eligibility:"solo",roles:["Tokens"]},{card:{s:"c",sid:"print-c",n:"C"},eligibility:"solo",roles:["Sacrifice"]},{card:{s:"d",sid:"print-d",n:"D"},eligibility:"solo",roles:["Tokens","Sacrifice"]},{card:{s:"e",sid:"print-e",n:"E"},eligibility:"preview",roles:["Sacrifice"]}];
 reviewed.set("print-b",{source:"approved",credit:"credit",rights:"rights"});reviewed.set("print-d",{source:"approved",credit:"credit",rights:"rights"});
 const x=context.commanderEditorialRepresentatives(rows,[rows[0]]);
 assert.equal(x.featured.card.sid,"print-b");assert.equal(x.roles.Tokens.card.sid,"print-d");assert.equal(x.roles.Sacrifice.card.sid,"print-c");
});

test("Direct Discovery startup, foreground and reconnect initialize the exact reviewed artwork catalog without deck covers",()=>{
 const starts=source.match(/querySelector\("\[data-commander-cover-deck\], \[data-editorial-print\]"\)\)ensureCommanderArtworkCatalog\(\)/g)||[];
 assert.equal(starts.length,3);
});
