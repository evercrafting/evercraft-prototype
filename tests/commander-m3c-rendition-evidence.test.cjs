const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const page="https://magic.wizards.com/en/products/modern-horizons-3/card-image-gallery";
const exact=new Set(["m3c/1","m3c/2","m3c/4","m3c/8","m3c/25","m3c/26","m3c/27","m3c/31","m3c/267"]);
const unsuitable=new Set(["m3c/9","m3c/11","m3c/13","m3c/16","m3c/137","m3c/139","m3c/141","m3c/142"]);
const rows=registry.reviewedAssets.filter(row=>exact.has(row.printing));

test("the bounded M3C gallery admits nine exact clean renditions",()=>{
  assert.deepEqual(registry.firstPartyBatches.m3c,{
    publisherEvidenceUrl:page,publisherEvidenceUrls:[page],
    basis:"wizards-fan-content-policy",
  });
  assert.equal(rows.length,9);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,9);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,9);
  for(const row of rows){
    const collector=row.printing.split("/")[1];
    assert.equal(row.publisherEvidenceUrl,page);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,
      /^https:\/\/media\.wizards\.com\/2024\/mh3\/en_[a-f0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert.equal(row.publisherAssetWidth,744);
    assert.equal(row.publisherAssetHeight,1039);
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(typeof row.publisherVisualNcc,"number");
    assert(row.publisherVisualNcc>=0.999522&&row.publisherVisualNcc<=1);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.match(row.sourceUrl,new RegExp("^https://cards\\.scryfall\\.io/art/front/"+
      row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+"\\.webp$"));
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert(row.width>=626&&row.width<=745);
    assert(row.height>=457&&row.height<=460);
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{
      oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
      url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256,
    });
  }
});

test("M3C links only exact aliases and keeps framed crops on fallback",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  assert.equal(bindings.length,34);
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,25);
  for(const printing of unsuitable){
    assert.equal(registry.reviewedAssets.find(row=>row.printing===printing),undefined);
  }
});

test("the M3C batch preserves full-card completeness and bounded scale",()=>{
  assert(catalog.coverage.approvedExact>=2089);
  assert(catalog.coverage.approvedIdentical>=3604);
  assert.equal(catalog.coverage.eligiblePrintings,12158);
  assert.equal(catalog.coverage.uniqueIllustrations,6087);
  assert(catalog.coverage.unreviewed<=2555);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
  assert(registry.reviewedAssets.length<=16000);
  assert(Buffer.byteLength(JSON.stringify(registry))<=24*1024*1024);
  assert(Buffer.byteLength(JSON.stringify(catalog))<=24*1024*1024);
});
