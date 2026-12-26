const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const id="12345678-1234-1234-1234-123456789abc";
const other="abcdefab-1234-1234-1234-123456789abc";
const We=(id,tier="normal",face="front")=>id?"https://cards.scryfall.io/"+tier+"/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg":"";
let printing=null;
const card={s:"test-card",sid:id,remote:{normal:We(id,"small"),large:We(id,"normal"),small:We(id,"small")}};
const ctx=vm.createContext({E:null,ge:()=>printing,We,exactArtworkPrinting:id=>typeof id==="string"&&id.length===36,
  bundledUpgradeArtwork:()=>({thumb:"tiny",large:We(id,"large")}),
  upgradeImage:c=>c.remote?.large,Te:c=>c.remote?.normal,
  upgradeArtworkPrinting:c=>c.sid,recommendationArt:new Map(),te:{},N:{cards:{}},
  Ps:()=>false,bn:async()=>{}});
vm.runInContext(part("function fullCardArtworkSource(","function displayedCardSource(")+part("function synergyArtSources(","function synergyThumbnailSources(")+part("async function loadSynergyArt(","const synergyWarmupKeys"),ctx);
test("readable artwork upgrades known thumbnail renditions without changing printing or face",()=>{
  assert.equal(ctx.fullCardArtworkSource(We(id,"small","back")+"?123","large"),We(id,"large","back")+"?123");
  assert.equal(ctx.fullCardArtworkSource(We(id,"normal"),"large"),We(id,"large"));
  assert.equal(ctx.fullCardArtworkSource("img/t/test-card.webp"),"img/test-card.webp");
  assert.equal(ctx.fullCardArtworkSource("https://api.scryfall.com/cards/abc/123?format=image&version=small","large"),"https://api.scryfall.com/cards/abc/123?format=image&version=large");
  assert.equal(ctx.fullCardArtworkSource("https://api.scryfall.com/cards/abc/123?format=image&version=normal&x=y","large"),"https://api.scryfall.com/cards/abc/123?format=image&version=large&x=y");
  assert.equal(ctx.fullCardArtworkSource("https://example.com/small/example.jpg","large"),"https://example.com/small/example.jpg");
  for(const url of [We(id,"small"),"img/t/test-card.webp","data:image/webp;base64,tiny","https://api.scryfall.com/cards/abc/123?format=image&version=small"])assert.equal(ctx.isReadableCardArtwork(url),false);
});
test("Synergy grid never takes a cached thumbnail or a different printing",()=>{
  ctx.recommendationArt.set(card.s,{large:We(other,"large"),normal:We(other),small:We(other,"small")});
  const urls=[...ctx.synergyArtSources(card)];
  assert.equal(urls[0],We(id,"large"));
  assert(urls.every(url=>ctx.isReadableCardArtwork(url)&&url.includes(id)));
  assert(!urls.some(url=>url.includes(other)));
  printing={id,large:We(id,"small"),normal:We(id,"small")};
  assert.equal(ctx.synergyArtSources(card)[0],We(id,"large"));
  assert(ctx.synergyArtSources(card).every(ctx.isReadableCardArtwork));
  printing=null;
});
test("failed large art never settles to a tiny thumbnail; exact readable fallback can recover",async()=>{
  const attempted=[];
  ctx.bn=async url=>{attempted.push(url);if(url===We(id,"large"))throw Error("network")};
  assert.equal(await ctx.loadSynergyArt(card,null,false,true),We(id));
  assert(attempted.every(ctx.isReadableCardArtwork));
  ctx.bn=async()=>{throw Error("offline")};
  assert.equal(await ctx.loadSynergyArt(card,null,false,true),null);
});
test("grid cached-art admission is only the preferred readable source and shared directory grid selects large",()=>{
  const block=part("function directoryCard(","function directoryRecommendation(");
  const lines=block.slice(block.indexOf("const synergySources="),block.indexOf("const image=synergy?"));
  for(const list of [false,true]){
    const c=vm.createContext({options:{synergyDiscovery:true},list,exact:card,synergyThumbnailSources:()=>[We(id,"small")],synergyArtSources:()=>[We(id,"large"),We(id)],Ps:url=>url!==We(id,"large")});
    vm.runInContext(lines+"globalThis.cached=cachedSynergyArt",c);
    assert.equal(c.cached,list?We(id,"small"):null);
  }
  assert.match(block,/const url=list\?source:fullCardArtworkSource\(source,"large"\)/);
});
