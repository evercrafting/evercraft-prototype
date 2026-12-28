const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const pages={
  mom:[
    "https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine",
    "https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine-variants",
  ],
  mat:[
    "https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine-the-aftermath",
    "https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine-the-aftermath-variants",
  ],
};
const unsuitable=new Set(["mom/308","mom/338","mom/339","mom/340","mom/341","mom/342"]);
const rows=registry.reviewedAssets.filter(row=>
  ["mom/","mat/"].some(prefix=>row.printing.startsWith(prefix))&&
  row.publisherEvidenceKind==="official-gallery-card-image");

test("the bounded MOM and MAT galleries admit 50 exact clean renditions",()=>{
  for(const code of ["mom","mat"]){
    assert.deepEqual(registry.firstPartyBatches[code],{
      publisherEvidenceUrl:pages[code][0],publisherEvidenceUrls:pages[code],
      basis:"wizards-fan-content-policy",
    });
  }
  assert.equal(rows.length,50);
  assert.equal(rows.filter(row=>row.printing.startsWith("mom/")).length,29);
  assert.equal(rows.filter(row=>row.printing.startsWith("mat/")).length,21);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,rows.length);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,rows.length);
  for(const row of rows){
    const code=row.printing.split("/")[0];
    const collector=row.printing.split("/")[1];
    assert(pages[code].includes(row.publisherEvidenceUrl));
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,
      new RegExp("^https://media\\.wizards\\.com/2023/"+code+"/en_[a-f0-9]+\\.png$"));
    assert.equal(row.publisherAssetContentType,"image/png");
    assert.equal(row.publisherAssetWidth,646);
    assert.equal(row.publisherAssetHeight,902);
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(typeof row.publisherVisualNcc,"number");
    assert(row.publisherVisualNcc>=0.851912&&row.publisherVisualNcc<=1);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.match(row.sourceUrl,new RegExp("^https://cards\\.scryfall\\.io/art/front/"+
      row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+"\\.webp$"));
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert(row.width>=560&&row.width<=745);
    assert(row.height>=390&&row.height<=460);
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{
      oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
      url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256,
    });
  }
});

test("MOM and MAT bind only identical illustrations and retain unsuitable crops",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  assert.equal(bindings.length,73);
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,23);
  for(const printing of unsuitable){
    assert.equal(registry.reviewedAssets.find(row=>row.printing===printing),undefined);
  }
});

test("the MOM and MAT batch preserves complete full-card evidence and scale bounds",()=>{
  assert.equal(catalog.coverage.eligiblePrintings,12158);
  assert.equal(catalog.coverage.uniqueIllustrations,6087);
  assert(catalog.coverage.approvedExact>=2139);
  assert(catalog.coverage.approvedIdentical>=3627);
  assert(catalog.coverage.unreviewed<=2482);
  assert.equal(catalog.coverage.held,3850);
  assert.equal(catalog.coverage.missing,60);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
  assert(registry.reviewedAssets.length<=16000);
  assert(Buffer.byteLength(JSON.stringify(registry))<=24*1024*1024);
  assert(Buffer.byteLength(JSON.stringify(catalog))<=24*1024*1024);
});
