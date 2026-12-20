const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const pages={
  c20:"https://magic.wizards.com/en/news/card-image-gallery/commander-2020-edition",
  c21:"https://magic.wizards.com/en/news/card-image-gallery/commander-2021-edition-card-image-gallery",
  ikoBase:"https://magic.wizards.com/en/news/card-image-gallery/ikoria-lair-behemoths",
  ikoVariants:"https://magic.wizards.com/en/news/card-image-gallery/ikoria-lair-behemoths-variants-2020-04-06",
  stxBase:"https://magic.wizards.com/en/news/card-image-gallery/strixhaven-school-of-mages-card-image-gallery",
  stxVariants:"https://magic.wizards.com/en/news/card-image-gallery/strixhaven-school-of-mages-variants",
  znrBase:"https://magic.wizards.com/en/news/card-image-gallery/zendikar-rising-card-image-gallery",
  znrVariants:"https://magic.wizards.com/en/news/card-image-gallery/zendikar-rising-variants",
};

const exact=new Set([
  "c20/73","c20/95","c20/152","c20/200","c20/217","c20/218",
  "c20/225","c20/234","c20/235",
  "c21/164","c21/169","c21/185","c21/220","c21/228","c21/230","c21/237",
  "iko/299","iko/300","iko/303","iko/306","iko/308",
  "stx/277","stx/280","stx/281","stx/282","stx/283","stx/284",
  "znr/300","znr/312","znr/313",
]);
const rows=registry.reviewedAssets.filter(row=>exact.has(row.printing));
const unsuitable=new Set([
  "khm/286",...Array.from({length:34},(_,index)=>`khm/${299+index}`),
  "khm/406","iko/375","iko/378","iko/379","iko/380","iko/381","iko/383","iko/384",
]);

test("the bounded 2020-2021 product galleries admit 30 exact clean renditions",()=>{
  assert.deepEqual(registry.firstPartyBatches.c20,{
    publisherEvidenceUrl:pages.c20,publisherEvidenceUrls:[pages.c20],
    basis:"wizards-fan-content-policy",
  });
  assert.deepEqual(registry.firstPartyBatches.c21,{
    publisherEvidenceUrl:pages.c21,publisherEvidenceUrls:[pages.c21],
    basis:"wizards-fan-content-policy",
  });
  assert.deepEqual(registry.firstPartyBatches.iko,{
    publisherEvidenceUrl:pages.ikoBase,
    publisherEvidenceUrls:[pages.ikoBase,pages.ikoVariants],
    basis:"wizards-fan-content-policy",
  });
  assert.deepEqual(registry.firstPartyBatches.stx,{
    publisherEvidenceUrl:pages.stxBase,
    publisherEvidenceUrls:[pages.stxBase,pages.stxVariants],
    basis:"wizards-fan-content-policy",
  });
  assert.deepEqual(registry.firstPartyBatches.znr,{
    publisherEvidenceUrl:pages.znrBase,
    publisherEvidenceUrls:[pages.znrBase,pages.znrVariants],
    basis:"wizards-fan-content-policy",
  });
  assert.equal(rows.length,30);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,30);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,30);
  assert(!rows.some(row=>unsuitable.has(row.printing)));
  for(const row of rows){
    const [set,collector]=row.printing.split("/");
    const expectedPage=set==="c20"?pages.c20:set==="c21"?pages.c21:
      set==="iko"?pages.ikoVariants:set==="stx"?pages.stxVariants:pages.znrVariants;
    assert.equal(row.publisherEvidenceUrl,expectedPage);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,
      /^https:\/\/media\.wizards\.com\/(?:2020\/(?:iko|znr)|2021\/stx)\/en_[A-Za-z0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert(Number.isInteger(row.publisherAssetWidth)&&row.publisherAssetWidth>0);
    assert(Number.isInteger(row.publisherAssetHeight)&&row.publisherAssetHeight>0);
    assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert.equal(typeof row.publisherVisualNcc,"number");
    assert(row.publisherVisualNcc>=0.887969&&row.publisherVisualNcc<=1);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.match(row.sourceUrl,new RegExp("^https://cards\\.scryfall\\.io/art/front/"+
      row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+"\\.webp$"));
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert(row.width>=600&&row.width<=800&&row.width>row.height);
    assert(row.height>=390&&row.height<=550);
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{
      oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
      url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256,
    });
  }
});

test("the 30 reviewed illustrations add only exact same-illustration aliases",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  assert.equal(bindings.length,87);
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,57);
  for(const printing of unsuitable){
    assert.equal(registry.reviewedAssets.find(row=>row.printing===printing),undefined);
  }
});

test("the batch preserves complete exact full-card fallback evidence",()=>{
  assert.equal(catalog.coverage.approvedExact,2080);
  assert.equal(catalog.coverage.approvedIdentical,3579);
  assert.equal(catalog.coverage.eligiblePrintings,12158);
  assert.equal(catalog.coverage.unreviewed,2589);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
});
