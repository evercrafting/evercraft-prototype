const test=require("node:test");
const assert=require("node:assert/strict");
const zlib=require("node:zlib");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const pages={
  rvr:"https://magic.wizards.com/en/products/ravnica-remastered/card-image-gallery",
  lcc:"https://magic.wizards.com/en/products/the-lost-caverns-of-ixalan/card-image-gallery",
  inr:"https://magic.wizards.com/en/products/innistrad-remastered/card-image-gallery",
  blc:"https://magic.wizards.com/en/products/bloomburrow/card-image-gallery",
  dsc:"https://magic.wizards.com/en/products/duskmourn-house-of-horror/card-image-gallery",
};
const counts={rvr:21,lcc:15,inr:13,blc:21,dsc:16};
const bindings={rvr:57,lcc:37,inr:43,blc:26,dsc:28};
const rows=registry.reviewedAssets.filter(row=>
  Object.hasOwn(pages,row.printing.split("/",1)[0])&&
  row.publisherEvidenceKind==="contentful-official-card-image");

test("five bounded first-party galleries admit 86 exact clean illustrations",()=>{
  assert.equal(rows.length,86);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,86);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,86);
  assert.equal(new Set(rows.map(row=>row.publisherEntryId)).size,86);
  for(const [code,page] of Object.entries(pages)){
    const query=page+"?cigset="+code.toUpperCase();
    assert.deepEqual(registry.firstPartyBatches[code],{
      publisherEvidenceUrl:page,
      publisherEvidenceUrls:[page,query],
      basis:"wizards-fan-content-policy",
    });
    const scoped=rows.filter(row=>row.printing.startsWith(code+"/"));
    assert.equal(scoped.length,counts[code]);
    for(const row of scoped){
      const collector=row.printing.split("/")[1];
      assert.equal(row.publisherEvidenceUrl,query);
      assert.equal(row.publisherCollectorNumber,collector);
      assert.equal(row.publisherArtist,row.artist);
      assert.match(row.publisherEntryId,/^[A-Za-z0-9]{20,24}$/);
      assert.match(row.publisherAssetUrl,
        /^https:\/\/media\.wizards\.com\/20(?:23|24)\/[a-z0-9]+\/.+\.png$/);
      assert.equal(row.publisherAssetContentType,"image/png");
      assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
      assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
      assert(row.publisherAssetWidth>=265&&row.publisherAssetHeight>=370);
      assert(row.publisherVisualNcc>=0.825577&&row.publisherVisualNcc<=1);
      assert(row.publisherArtVisualNcc>=0&&row.publisherArtVisualNcc<=1);
      assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
      assert.match(row.sourceUrl,new RegExp("^https://cards\\.scryfall\\.io/(?:art|art_crop)/front/"+
        row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+"\\.webp$"));
      const key=row.oracleId+":front:"+row.illustrationId;
      assert.equal(catalog.printings[row.sourcePrintId],key);
      assert.deepEqual(catalog.assets[key],{
        oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
        url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256,
      });
    }
  }
});

test("the 86 exact sources bind 105 identical renditions without substitution",()=>{
  for(const code of Object.keys(pages)){
    const scoped=rows.filter(row=>row.printing.startsWith(code+"/"));
    const exactKeys=new Set(scoped.map(row=>row.oracleId+":front:"+row.illustrationId));
    const exactIds=new Set(scoped.map(row=>row.sourcePrintId));
    const scopedBindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
    assert.equal(scopedBindings.length,bindings[code]);
    assert.equal(scopedBindings.filter(([printing])=>!exactIds.has(printing)).length,
      bindings[code]-counts[code]);
  }
});

test("unsuitable exact crops remain full-card-only and scale stays fail-closed",()=>{
  const rejected=[
    "4d6c2d5c-b3ce-4c38-9af2-7c61f322923b",
    "4e87c55b-897f-4997-adbc-2620993669be",
    "e4f67cb8-3f67-45f8-81fd-ac9335e83ad8",
    "5f7045c1-839b-4cc7-a97d-c098edcd770c",
    "55251b3d-b408-4612-b53d-c90ef26ea57d",
    "79d70eaa-33fe-4fcc-947f-f6c44c97b14f",
    "9bc860fe-af9e-44d8-82e6-da0a24466378",
    "b0a2f99c-3ea9-4fea-8524-389959cab4d2",
    "b1b5c178-55d1-4b24-97f1-93e1a844693e",
    "e70bfc25-3c0c-4574-b504-1d1f73e9e790",
    "7e926e19-553c-470a-afde-358541af5caa",
    "ddad5b2a-0575-4b44-9fbc-107ee4d10f24",
  ];
  for(const printing of rejected) assert.equal(catalog.printings[printing],undefined);
  assert.deepEqual(catalog.coverage,{
    approvedExact:2608,approvedIdentical:4106,eligiblePrintings:12158,
    held:3850,missing:60,uniqueIllustrations:6087,unreviewed:1534,
  });
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
  const registryBytes=Buffer.from(JSON.stringify(registry));
  const catalogBytes=Buffer.from(JSON.stringify(catalog));
  assert(registry.reviewedAssets.length<=16000);
  assert(registryBytes.length<=24*1024*1024);
  assert(catalogBytes.length<=24*1024*1024);
  assert(zlib.gzipSync(registryBytes).length<=6*1024*1024);
  assert(zlib.gzipSync(catalogBytes).length<=6*1024*1024);
});
