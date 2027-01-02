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
  Ps:()=>false,bn:async()=>{},window:{devicePixelRatio:3}});
vm.runInContext(part("function fullCardArtworkSource(","function displayedCardAttrs(")+part("function synergyArtSources(","const synergyExactLookups")+part("async function loadSynergyArt(","const synergyWarmupKeys"),ctx);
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
test("larger Synergy discovery list selects adequate exact artwork instead of the legacy compact thumbnail",()=>{
  ctx.bundledUpgradeArtwork=()=>({thumb:"tiny",normal:We(id),large:We(id,"large")});
  const at3x=ctx.synergyThumbnailSources(card,null,68);
  assert.equal(at3x[0],We(id));
  assert(at3x.every(ctx.isReadableCardArtwork),"a 68px list rail at 3x cannot settle to its 124px bundle thumbnail");
  ctx.bundledUpgradeArtwork=()=>null;
  const remote=ctx.synergyThumbnailSources(card,null,68);
  assert.equal(remote[0],We(id));
  assert(remote.every(url=>url.includes(id)&&!/\/small\//.test(url)));
  ctx.window.devicePixelRatio=2;
  const at2x=ctx.synergyThumbnailSources(card,null,68);
  assert.equal(at2x[0],We(id,"small"),"adequate 146px exact source is retained at 2x");
  ctx.window.devicePixelRatio=3;
  ctx.bundledUpgradeArtwork=()=>({thumb:"tiny",large:We(id,"large")});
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
    const c=vm.createContext({options:{synergyDiscovery:true},list,exact:card,synergyDiscoveryListArtWidth:68,synergyThumbnailSources:(_card,_deck,width)=>{assert.equal(width,68);return [We(id,"small")]},synergyArtSources:()=>[We(id,"large"),We(id)],Ps:url=>url!==We(id,"large")});
    vm.runInContext(lines+"globalThis.cached=cachedSynergyArt",c);
    assert.equal(c.cached,list?We(id,"small"):null);
  }
  // Compact phone grid tiles use the right-sized 488px scan when it covers the
  // tile's physical pixels; wider tiles still get the large scan.
  assert.match(block,/const url=list\?source:directoryTileArtworkSource\(source,tileNormalArt\)/);
  assert.match(block,/const tileNormalArt=!list&&directoryGridTileUsesNormalArt\(\)/);
});
test("native lifted artwork only uses same exact full card and face PNG",()=>{
  assert.equal(ctx.exactNativePreviewPNG(We(id,"large","back")+"?123"),"https://cards.scryfall.io/png/back/1/2/"+id+".png?123");
  assert.equal(ctx.exactNativePreviewPNG("https://cards.scryfall.io/art_crop/front/1/2/"+id+".jpg"),"");
  assert.equal(ctx.exactNativePreviewPNG("https://example.com/large/front/1/2/"+id+".jpg"),"");
  assert.equal(ctx.exactNativePreviewPNG("img/test-card.webp"),"");
});
test("native actions remain available while exact PNG decodes; no stale or undersized promotion",async()=>{
  const attrs=new Map(),classList={contains:()=>false};
  const old={alt:"Exact card",naturalWidth:672,naturalHeight:936,style:{cssText:"left:1px;top:2px;width:390px"},
    setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),replaceWith(next){old.replacement=next}};
  const view={img:old,c:card,i:0,back:false,lo:We(id,"large"),phase:"open",s:1,d:{classList,querySelector:()=>({})}};
  let resolve,painted;
  const makeImage=(w,h)=>({naturalWidth:w,naturalHeight:h,style:{},removeAttribute(){}});
  const sandbox=vm.createContext({W:view,touchRouteMedia:{matches:true},exactNativePreviewPNG:ctx.exactNativePreviewPNG,
    bn:()=>new Promise(r=>resolve=r),setViewerAtmosphere:(_,url)=>painted=url,
    window:{addEventListener(){}},document:{addEventListener(){}}});
  vm.runInContext(part("function settleEnlargedNativePreview(","function settleEnlargedResolution("),sandbox);
  sandbox.prepareEnlargedNativePreview(view);
  assert(!attrs.has("data-ec-raw-card-lift"),"pending native artwork must not disable existing card actions");
  resolve(makeImage(146,204));await new Promise(setImmediate);
  assert.equal(view.img,old);
  sandbox.prepareEnlargedNativePreview(view,{retry:true});
  const ready=makeImage(745,1040);view.dragging=true;resolve(ready);await new Promise(setImmediate);
  assert.equal(view.img,old,"a hold or drag must not replace the image under the finger");
  view.dragging=false;view.i=1;sandbox.settleEnlargedNativePreview(view);
  assert.equal(view.img,old,"a result for a different card cannot be installed");
  view.i=0;sandbox.settleEnlargedNativePreview(view);
  assert.equal(view.img,ready);assert.equal(ready.style.cssText,old.style.cssText);
  assert.equal(view.lo,ctx.exactNativePreviewPNG(We(id,"large")));assert.equal(painted,view.lo);
});
