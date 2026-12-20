const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const base="https://magic.wizards.com/en/news/card-image-gallery/dominaria-united";
const variants=base+"-variants";
const rows=registry.reviewedAssets.filter(row=>row.printing.startsWith("dmu/")&&
  row.publisherEvidenceKind==="official-gallery-card-image");

test("the bounded DMU variant gallery admits only exact reviewed showcase faces",()=>{
  assert.deepEqual(registry.firstPartyBatches.dmu,{
    basis:"wizards-fan-content-policy",
    publisherEvidenceUrl:base,
    publisherEvidenceUrls:[base,variants]
  });
  assert.equal(rows.length,41);
  assert.deepEqual(rows.map(row=>Number(row.printing.split("/")[1])),
    Array.from({length:41},(_,index)=>287+index));
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,41);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,41);
  for(const row of rows){
    const collector=row.printing.split("/")[1];
    assert.equal(row.publisherEvidenceUrl,variants);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,/^https:\/\/media\.wizards\.com\/2022\/dmu\/en_[A-Za-z0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert.equal(row.publisherAssetWidth,265);
    assert.equal(row.publisherAssetHeight,370);
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(typeof row.publisherVisualNcc,"number");
    assert(row.publisherVisualNcc>=0.7&&row.publisherVisualNcc<=1);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.equal(row.width,626);
    assert.equal(row.height,457);
    assert.equal(catalog.printings[row.sourcePrintId],row.oracleId+":front:"+row.illustrationId);
  }
});

test("uncleared DMU language and later reprint treatments remain outside the exact seeds",()=>{
  assert(!rows.some(row=>["dmu/369","dmu/435","dmu/436"].includes(row.printing)));
});
