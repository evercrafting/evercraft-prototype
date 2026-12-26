const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {webcrypto}=require("node:crypto");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const code=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const block=code.slice(code.indexOf("const commanderArtworkPublished="),code.indexOf("function exactDeckCardPreview("));
const url=id=>"https://cards.scryfall.io/art_crop/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";

const dft399={
  printing:"dft/399",
  sourcePrintId:"7fe19f52-ae23-4a23-800d-f3cf186279f2",
  aliasPrintId:"8327b4b6-058e-448b-99ca-7d2de52d3b4c",
  oracleId:"aaafcd69-6295-4d79-8e67-98df0c9bae88",
  illustrationId:"dadb1ab3-5039-4270-b9a4-ef7300ec042a",
  sha256:"4799a06dbaa5c8a66cc2b1ec137173ebe9e362c1cedfd7b13cafd061d572aa63",
  url:"https://cards.scryfall.io/art/front/7/f/7fe19f52-ae23-4a23-800d-f3cf186279f2.webp",
  artist:"D-suzuki",
  credit:"Art by D-suzuki"
};
const ordinaryMuYanling="76423446-d62f-4cc5-a23a-3175be88bd73";
const goldMuYanling="40d45912-7b8d-416e-893b-1d103492a5a1";

function assetKey(row){
  return row.asset.oracleId+":front:"+row.asset.illustrationId;
}

function runtime(rightsText,catalogText,staleText){
  const ctx=vm.createContext({TextDecoder,Response,AbortController,setTimeout,clearTimeout,crypto:webcrypto,btoa,We:url});
  return vm.runInContext(block+`
    (rightsJson,catalogJson,staleJson)=>{
      const registry=validateCommanderArtworkRegistry(JSON.parse(rightsJson));
      if(!registry)return {ok:false};
      const approved=validateCommanderArtworkCatalog(JSON.parse(catalogJson),registry,{bundled:true,now:Date.parse("2026-12-21T00:00:00Z")});
      if(!approved)return {ok:false};
      if(staleJson===undefined)return {ok:true};
      const stale=validateCommanderArtworkCatalog(JSON.parse(staleJson),registry,{previous:approved,now:Date.parse("2026-12-21T00:00:00Z")});
      return {ok:true,staleRejected:stale===null};
    }
  `,ctx)(rightsText,catalogText,staleText);
}

test("visually rejected framed crops cannot be served as clean artwork-only sources",()=>{
  assert(registry.visualRejectedAssets.length>=43);
  const rejectedPrintings=new Set();
  const rejectedKeys=new Set();
  const rejectedShas=new Set();
  const rejectedUrls=new Set();
  const rejectedSources=new Set();
  for(const row of registry.visualRejectedAssets){
    assert.equal(row.reason,"printed-frame",row.printing);
    assert.equal(row.asset.credit,"Art by "+row.asset.artist,row.printing);
    const key=assetKey(row);
    assert(!rejectedPrintings.has(row.printing),row.printing);
    assert(!rejectedKeys.has(key),key);
    rejectedPrintings.add(row.printing);
    rejectedKeys.add(key);
    rejectedShas.add(row.asset.sha256);
    rejectedUrls.add(row.asset.url);
    rejectedSources.add(row.sourcePrintId);
    assert(!registry.reviewedAssets.some(asset=>
      asset.printing===row.printing||
      asset.sourcePrintId===row.sourcePrintId||
      asset.sha256===row.asset.sha256||
      asset.sourceUrl===row.asset.url||
      (asset.oracleId===row.asset.oracleId&&asset.illustrationId===row.asset.illustrationId&&!asset.exactTreatment)
    ),row.printing+" remains a clean reviewed source");
    assert.equal(catalog.assets[key],undefined,key);
    assert.equal(catalog.printings[row.sourcePrintId],undefined,row.printing);
    assert(!Object.values(catalog.assets).some(asset=>asset.sha256===row.asset.sha256||asset.url===row.asset.url),row.printing);
    assert(!Object.values(catalog.printings).includes(key),row.printing);
  }
  for(const asset of registry.reviewedAssets){
    assert.equal(asset.clean,true,asset.printing);
    assert(!rejectedShas.has(asset.sha256),asset.printing);
    assert(!rejectedUrls.has(asset.sourceUrl),asset.printing);
    assert(!rejectedSources.has(asset.sourcePrintId),asset.printing);
  }
});

test("DFT 399 framed showcase crop and DFT 409 alias stay intact-card fallback",()=>{
  const row=registry.visualRejectedAssets.find(item=>item.printing===dft399.printing);
  assert(row);
  assert.equal(row.sourcePrintId,dft399.sourcePrintId);
  assert.equal(row.reason,"printed-frame");
  assert.deepEqual(row.asset,{
    artist:dft399.artist,
    credit:dft399.credit,
    face:"front",
    illustrationId:dft399.illustrationId,
    oracleId:dft399.oracleId,
    sha256:dft399.sha256,
    url:dft399.url
  });
  assert(!registry.reviewedAssets.some(asset=>asset.printing==="dft/399"||asset.sourcePrintId===dft399.sourcePrintId));
  const key=dft399.oracleId+":front:"+dft399.illustrationId;
  assert.equal(catalog.assets[key],undefined);
  assert.equal(catalog.printings[dft399.sourcePrintId],undefined);
  assert.equal(catalog.printings[dft399.aliasPrintId],undefined);
  assert.equal(catalog.printings[ordinaryMuYanling],"aaafcd69-6295-4d79-8e67-98df0c9bae88:front:c6837485-7f70-43bf-8dc5-baafbab659ec");
  assert.equal(catalog.printings[goldMuYanling],"aaafcd69-6295-4d79-8e67-98df0c9bae88:front:c6837485-7f70-43bf-8dc5-baafbab659ec:print:"+goldMuYanling);
  assert.equal(catalog.coverage.approvedExact,registry.reviewedAssets.length);
  assert.equal(Object.keys(catalog.printings).length,catalog.coverage.approvedExact+catalog.coverage.approvedIdentical);
});

test("a pinned catalog cannot resurrect DFT 399 or any other visually rejected framed crop",()=>{
  const rightsText=JSON.stringify(registry);
  const catalogText=JSON.stringify(catalog);
  assert.equal(runtime(rightsText,catalogText).ok,true);
  for(const row of registry.visualRejectedAssets){
    const stale=structuredClone(catalog);
    const key=assetKey(row);
    stale.assets[key]=row.asset;
    stale.printings[row.sourcePrintId]=key;
    stale.coverage.approvedExact++;
    stale.coverage.unreviewed--;
    const result=runtime(rightsText,catalogText,JSON.stringify(stale));
    assert.equal(result.ok,true,row.printing);
    assert.equal(result.staleRejected,true,row.printing+" resurrected framed crop");
  }
});
