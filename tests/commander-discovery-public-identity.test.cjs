const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
const extract=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
const ctx=vm.createContext({
  DIRECTORY_COLOR_ORDER:["W","U","B","R","G"],
  directoryLabels:{W:"White",U:"Blue",B:"Black",R:"Red",G:"Green",C:"Colorless"},
  directoryFilters:{type:[],mv:[],rarity:[],price:[]},directorySortOptions:[],directoryEffectById:{},
  normalizeDirectoryEffects:()=>"",o:String,
  commanderBrowseRows:(cards,{sort})=>cards.filter(card=>sort!=="for-you"||card.build).map(card=>({card,eligibility:"solo",roles:[],potential:{score:1}})),
  commanderIdentityKeys:card=>[card.oid],commanderTribeTerms:()=>[],recentlyReleased:()=>true,releaseDay:Date.parse
});
for(const [from,to] of [
  ["function normalizeDirectoryColors(","function normalizeDirectoryEffects("],
  ["function directoryColorComboLabel(","function parseDirectoryNaturalQuery("],
  ["function cleanDirectoryFilters(","function discoveryFilterPrefs("],
  ["function commanderMatchesFilters(","const commanderFilters="],
  ["function commanderColorIdentities(","function commanderEditorialSpotlight("],
  ["function commanderDiscoveryRows(","function commanderLocalPool("]
])vm.runInContext(extract(from,to),ctx);
const identities=Array.from(ctx.commanderColorIdentities());
test("all 32 unique legal color identities have an exact picker option",()=>{
  assert.equal(identities.length,32);assert.equal(new Set(identities).size,32);
  assert.equal(identities[0],"C");
  const html=ctx.discoveryColorPaths();
  for(const color of identities)assert(html.includes('value="'+color+'"'));
  assert.match(html,/aria-label="Choose an exact color identity"/);
});
test("all selected colors include rather than match one concatenated string",()=>{
  const wb={ci:["W","B"]},wub={ci:["W","U","B"]},w={ci:["W"]};
  assert(ctx.commanderMatchesFilters(wb,{colors:"WB"}));assert(ctx.commanderMatchesFilters(wub,{colors:"WB"}));
  assert(!ctx.commanderMatchesFilters(w,{colors:"WB"}));
  assert(ctx.commanderMatchesFilters(wb,{colors:"WB",colorMode:"commander-exact"}));
  assert(!ctx.commanderMatchesFilters(wub,{colors:"WB",colorMode:"commander-exact"}));
  assert(ctx.commanderMatchesFilters({ci:[]},{colors:"C"}));assert(!ctx.commanderMatchesFilters(w,{colors:"C"}));
});
test("remote query and local identity match semantics agree",()=>{
  for(const colors of identities){
    if(colors==="C")continue;
    const exact=ctx.cleanDirectoryFilters({colors,colorMode:"commander-exact"});
    assert.equal(exact.colorMode,"commander-exact");
    assert.equal(ctx.directoryFilterTerms(exact,{commander:true}),"id="+colors.toLowerCase());
    assert.equal(ctx.directoryFilterTerms({colors},{commander:true}),"id>="+colors.toLowerCase());
    assert.equal(ctx.directoryFilterTerms({colors}),"id="+colors.toLowerCase()+" f:commander");
  }
});
test("public new shelf uses confirmed first releases, not a recent reprint or private cached card",()=>{
  const lead={n:"Lead",oid:"lead",released:"2026-12-01",build:true};
  const reprint={n:"Reprint",oid:"reprint",released:"2026-12-24"};
  const newer={n:"New",oid:"new",released:"2026-12-20"};
  const context={used:new Set(),mainboard:new Set(),themes:new Set(),tribes:new Set(),colors:new Set()};
  const rows=ctx.commanderDiscoveryRows([lead,reprint,newer],context,[newer]);
  assert.deepEqual(Array.from(rows.recent,x=>x.card.oid),["new"]);
  assert.match(source,/commanderDiscoveryRows\(\[\.\.\.cache,\.\.\.firstReleases\],neutral,firstReleases\)/);
});
test("offline reference is explicitly error-only, exact packaged art, never device library",()=>{
  ctx.N={cards:{"kaalia-of-the-vast":{n:"Kaalia of the Vast",sid:"verified",oid:"reference"}}};
  ctx.commanderBundledArtwork=card=>card.sid==="verified"?"img/kaalia-of-the-vast.webp":"";
  vm.runInContext(extract("function commanderOfflineReference(","function commanderBundledArtwork("),ctx);
  const neutral={used:new Set(),mainboard:new Set(),themes:new Set(),tribes:new Set(),colors:new Set()};
  assert.equal(ctx.commanderOfflineReference(neutral).card.oid,"reference");
  ctx.N.cards["kaalia-of-the-vast"].sid="wrong";
  assert.equal(ctx.commanderOfflineReference(neutral),null);
  assert.match(source,/const offlineReference=unavailable&&!lead.length\?commanderOfflineReference\(neutral\):null/);
  assert.match(source,/const unavailable=missing\|\|\(!busy&&!cache.length\)/);
  assert.match(source,/Offline card reference/);
});
