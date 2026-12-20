const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const page="https://magic.wizards.com/en/products/murders-at-karlov-manor/card-image-gallery";
const query=page+"?cigset=MKC";
const rows=registry.reviewedAssets.filter(row=>
  row.printing.startsWith("mkc/")&&
  row.publisherEvidenceKind==="contentful-official-card-image");

test("the bounded MKC gallery admits 12 exact clean illustrations",()=>{
  assert.deepEqual(registry.firstPartyBatches.mkc,{
    publisherEvidenceUrl:page,
    publisherEvidenceUrls:[page,query],
    basis:"wizards-fan-content-policy",
  });
  assert.equal(rows.length,12);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,12);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,12);
  assert.equal(new Set(rows.map(row=>row.publisherEntryId)).size,12);
  for(const row of rows){
    const collector=row.printing.split("/")[1];
    assert.equal(row.publisherEvidenceUrl,query);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherEntryId,/^[A-Za-z0-9]{20,24}$/);
    assert.match(row.publisherAssetUrl,
      /^https:\/\/media\.wizards\.com\/2024\/mkm\/en_[A-Za-z0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(row.publisherAssetWidth,744);
    assert.equal(row.publisherAssetHeight,1039);
    assert(row.publisherVisualNcc>=0.999522&&row.publisherVisualNcc<=1);
    assert(row.publisherArtVisualNcc>=0&&row.publisherArtVisualNcc<=1);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.match(row.sourceUrl,new RegExp("^https://cards\\.scryfall\\.io/art/front/"+
      row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+"\\.webp$"));
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{
      oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
      url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256,
    });
  }
});

test("MKC sources bind 29 identical renditions without substitution",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.length,41);
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,29);
});

test("MKC expansion preserves full-card evidence and bounded scaling",()=>{
  assert.deepEqual(catalog.coverage,{
    approvedExact:2310,approvedIdentical:3807,eligiblePrintings:12158,
    held:3850,missing:60,uniqueIllustrations:6087,unreviewed:2131,
  });
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
  assert(registry.reviewedAssets.length<=16000);
  assert(Buffer.byteLength(JSON.stringify(registry))<=24*1024*1024);
  assert(Buffer.byteLength(JSON.stringify(catalog))<=24*1024*1024);
});
