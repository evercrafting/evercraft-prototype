const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const base="https://magic.wizards.com/en/news/card-image-gallery/double-masters-2022-card-image-gallery";
const variants="https://magic.wizards.com/en/news/card-image-gallery/double-masters-2022-variant-card-image-gallery";
const exactCollectors=[2,3,18,66,84,101,169,171,192,201,202,203,207,216,221,229,
  236,248,254,270,271,274,275,277,281,282,287,289,290,297,336,337,338,376,377,
  379,382,383,384,387];
const rows=registry.reviewedAssets.filter(row=>row.printing.startsWith("2x2/")&&
  row.publisherEvidenceKind==="official-gallery-card-image");

test("the bounded Double Masters 2022 galleries admit only exact reviewed faces",()=>{
  assert.deepEqual(registry.firstPartyBatches["2x2"],{
    publisherEvidenceUrl:base,
    publisherEvidenceUrls:[base,variants],
    basis:"wizards-fan-content-policy"
  });
  assert.equal(rows.length,exactCollectors.length);
  assert.deepEqual(rows.map(row=>Number(row.printing.split("/")[1])),exactCollectors);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,exactCollectors.length);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,exactCollectors.length);
  for(const row of rows){
    const collector=row.printing.split("/")[1];
    assert([base,variants].includes(row.publisherEvidenceUrl));
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,/^https:\/\/media\.wizards\.com\/2022\/2x2\/en_[A-Za-z0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert.equal(row.publisherAssetWidth,265);
    assert.equal(row.publisherAssetHeight,370);
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(typeof row.publisherVisualNcc,"number");
    assert(row.publisherVisualNcc>=0.846496&&row.publisherVisualNcc<=1);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.match(row.sourceUrl,new RegExp("^https://cards\\.scryfall\\.io/art/front/"+
      row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+"\\.webp$"));
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert(row.width>=616&&row.width<=633);
    assert(row.height>=397&&row.height<=457);
    assert.equal(catalog.printings[row.sourcePrintId],row.oracleId+":front:"+row.illustrationId);
    assert.deepEqual(catalog.assets[row.oracleId+":front:"+row.illustrationId],{
      oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
      url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256
    });
  }
});

test("the reviewed 2X2 illustrations bind only exact same-illustration printings",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  assert.equal(bindings.length,163);
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,123);
  for(const [,key] of bindings)assert(exactKeys.has(key));
});

test("the 2X2 batch preserves complete exact full-card fallback evidence",()=>{
  assert(catalog.coverage.approvedExact>=1751);
  assert(catalog.coverage.approvedIdentical>=3175);
  assert.equal(catalog.coverage.eligiblePrintings,12158);
  assert(catalog.coverage.unreviewed<=3322);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
});
