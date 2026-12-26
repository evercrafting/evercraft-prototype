const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const pages={
  fdn:"https://magic.wizards.com/en/products/foundations/card-image-gallery",
  mkm:"https://magic.wizards.com/en/products/murders-at-karlov-manor/card-image-gallery",
  otj:"https://magic.wizards.com/en/products/outlaws-of-thunder-junction/card-image-gallery",
  tdm:"https://magic.wizards.com/en/products/tarkir-dragonstorm/card-image-gallery",
};
const expected={fdn:14,mkm:21,otj:11,tdm:2};
const rows=registry.reviewedAssets.filter(row=>
  Object.hasOwn(pages,row.printing.split("/",1)[0])&&
  row.publisherEvidenceKind==="contentful-official-card-image");

test("four bounded first-party galleries admit 48 exact clean renditions",()=>{
  assert.equal(rows.length,48);
  for(const [code,count] of Object.entries(expected)){
    const page=pages[code];
    assert.deepEqual(registry.firstPartyBatches[code],{
      publisherEvidenceUrl:page,
      publisherEvidenceUrls:[page,page+"?cigset="+code.toUpperCase()],
      basis:"wizards-fan-content-policy",
    });
    assert.equal(rows.filter(row=>row.printing.startsWith(code+"/")).length,count);
  }
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,rows.length);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,rows.length);
  assert.equal(new Set(rows.map(row=>row.publisherEntryId)).size,rows.length);
  for(const row of rows){
    const code=row.printing.split("/")[0];
    const collector=row.printing.split("/")[1];
    assert.equal(row.publisherEvidenceUrl,pages[code]+"?cigset="+code.toUpperCase());
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherEntryId,/^[A-Za-z0-9]{20,24}$/);
    assert.match(row.publisherAssetUrl,new RegExp(
      "^https://media\\.wizards\\.com/20(?:24|25)/(?:y[0-9]+-)?"+code+
      "/(?:[A-Za-z0-9]+/)?en_[A-Za-z0-9]+\\.(?:png|webp)$"));
    assert.equal(row.publisherAssetContentType,code==="tdm"?"image/webp":"image/png");
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(row.publisherAssetWidth,744);
    assert.equal(row.publisherAssetHeight,1039);
    assert.equal(typeof row.publisherVisualNcc,"number");
    assert(row.publisherVisualNcc>=0.996602&&row.publisherVisualNcc<=1);
    assert.equal(typeof row.publisherArtVisualNcc,"number");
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

test("the four galleries bind 45 identical renditions without substitutions",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.length,93);
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,45);
});

test("the batch preserves complete full-card evidence and bounded scaling",()=>{
  assert.equal(catalog.coverage.eligiblePrintings,12158);
  assert.equal(catalog.coverage.uniqueIllustrations,6087);
  assert(catalog.coverage.approvedExact>=2187);
  assert(catalog.coverage.approvedIdentical>=3672);
  assert(catalog.coverage.unreviewed<=2389);
  assert.equal(catalog.coverage.held,3850);
  assert.equal(catalog.coverage.missing,60);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
  assert(registry.reviewedAssets.length<=16000);
  assert(Buffer.byteLength(JSON.stringify(registry))<=24*1024*1024);
  assert(Buffer.byteLength(JSON.stringify(catalog))<=24*1024*1024);
});
