const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const base="https://magic.wizards.com/en/news/card-image-gallery/commander-legends-battle-for-baldurs-gate";
const variants=base+"-variants";
const commander=base+"-commander-card-image-gallery";
const evidence=[base,variants,commander];
const rows=registry.reviewedAssets.filter(row=>row.printing.startsWith("clb/")&&
  row.publisherEvidenceKind==="official-gallery-card-image");

test("the three bounded Baldur's Gate galleries admit only exact clean reviewed faces",()=>{
  assert.deepEqual(registry.firstPartyBatches.clb,{
    publisherEvidenceUrl:base,
    publisherEvidenceUrls:evidence,
    basis:"wizards-fan-content-policy"
  });
  assert.equal(rows.length,164);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,rows.length);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,rows.length);
  assert(!rows.some(row=>["clb/738","clb/805"].includes(row.printing)),
    "Will and Rowan crops retain card chrome and stay out of artwork-only release");
  for(const row of rows){
    const collector=row.printing.split("/")[1];
    assert(evidence.includes(row.publisherEvidenceUrl));
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,/^https:\/\/media\.wizards\.com\/2022\/clb\/en_[A-Za-z0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert.equal(row.publisherAssetWidth,265);
    assert.equal(row.publisherAssetHeight,370);
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(typeof row.publisherVisualNcc,"number");
    assert(row.publisherVisualNcc>=0.824815&&row.publisherVisualNcc<=1);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.match(row.sourceUrl,new RegExp("^https://cards\\.scryfall\\.io/art/front/"+
      row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+"\\.webp$"));
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert(row.width>=626&&row.width<=745);
    assert(row.height>=390&&row.height<=457);
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{
      oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
      url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256
    });
  }
});

test("the reviewed CLB illustrations bind only exact same-illustration printings",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  assert.equal(bindings.length,347);
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,183);
});

test("the CLB batch preserves complete exact full-card fallback evidence",()=>{
  assert(catalog.coverage.approvedExact>=1915);
  assert(catalog.coverage.approvedIdentical>=3358);
  assert.equal(catalog.coverage.eligiblePrintings,12158);
  assert(catalog.coverage.unreviewed<=2975);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
});
