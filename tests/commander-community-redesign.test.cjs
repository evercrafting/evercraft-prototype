const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const take=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const ctx=vm.createContext({DIRECTORY_COLOR_ORDER:["W","U","B","R","G"],directoryLabels:{W:"White",U:"Blue",B:"Black",R:"Red",G:"Green",C:"Colorless"},o:String});
vm.runInContext(take("function normalizeDirectoryColors(","function normalizeDirectoryEffects(")+take("function commanderDialToggle(","function commanderBrowseLinks("),ctx);
test("all 32 exact identities are reachable through six mutually correct radial controls",()=>{
  const seen=new Set();
  for(let mask=0;mask<32;mask++){
    let selected="";
    for(const [i,c] of [..."WUBRG"].entries())if(mask&(1<<i))selected=ctx.commanderDialToggle(selected,c);
    seen.add(selected||"C");
    if(mask)assert.equal(ctx.commanderDialToggle(selected,"C"),"C");
  }
  assert.equal(seen.size,32);
  assert.equal(ctx.commanderDialToggle("C","C"),"");
  assert.equal(ctx.commanderDialToggle("C","B"),"B");
  assert.equal(ctx.commanderDialToggle("BG","U"),"UBG");
  assert.equal(ctx.commanderDialToggle("WUBRG","B"),"WURG");
  const markup=ctx.commanderManaDialMarkup();
  assert.equal((markup.match(/data-dial-color=/g)||[]).length,6);
  assert.equal((markup.match(/data-dial-mode=/g)||[]).length,2);
  assert.match(markup,/aria-live="polite"/);
  assert.doesNotMatch(markup,/<select/);
});
test("commander name or literal ability search checks both faces and escapes provider syntax",()=>{
  assert.equal(ctx.commanderSearchTerm("draw a card"),'(name:"draw a card" or o:"draw a card")');
  assert(ctx.commanderSearchMatches({n:"Fixture",ot:"Whenever you attack, draw a card."},"DRAW A CARD"));
  assert(ctx.commanderSearchMatches({n:"Fixture",faces:[{n:"Front",ot:"Flying"},{n:"Back",ot:"Create a clue"}]},"create a clue"));
  assert(!ctx.commanderSearchMatches({n:"Fixture",ot:"Vigilance"},"draw"));
  const q=ctx.commanderSearchTerm('" or id:r "');
  assert.equal(q.match(/"/g).length,4);
});
test("existing public source readers are reused and advanced sheet has no second Commander identity picker",()=>{
  assert.match(app,/commander\?"":directoryColorFilters\(filters.colors/);
  assert.match(app,/function commanderManaDialMarkup\(/);
  assert.match(app,/commanderSearchTerm\(query\),terms/);
  assert.match(app,/commanderBrowseRows\(cache.filter/);
});

test("the redesigned mounted discovery landing preserves all-catalog and curated strategy entry contracts",()=>{
  const shell=vm.createContext({o:String,m:{next:"<svg></svg>"},commanderPathRoles:{},commanderRules:"Official Commander rules"});
  vm.runInContext(take("const discoveryStrategies=","function commanderColorIdentities(")+take("const commanderJourneyNames=","function bindCommanderBrowse("),shell);
  const html=shell.commanderJourneyMarkup([],{strategy:"",colors:"",role:"",view:"discover",saved:new Map(),pairs:[]},false,true);
  assert.equal((html.match(/data-commander-tab="all"/g)||[]).length,1);
  assert.match(html,/<button type="button" data-journey="all-results" data-commander-tab="all"><span>Browse all commanders<\/span>/);
  for(const strategy of ["Tokens","Sacrifice","Artifacts","Graveyard","Spells","Combat","Card draw"]){
    assert.equal((html.match(new RegExp('data-commander-strategy="'+strategy+'"','g'))||[]).length,1);
  }
  assert.equal((html.match(/data-commander-facets/g)||[]).length,1);
  assert.match(html,/Card artwork credits/);
  assert.match(html,/<div class="commander-world"><section class="directory-section discovery-paths"/);
  assert.match(app,/if\(action==="all-results"\)\{\s*commanderBrowse.tab="all"/);
  assert.match(app,/if\(strategy\)\{const role=strategy.dataset.commanderStrategy/);
});
