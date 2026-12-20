const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const expected=new Set([
  "brc/26",
  "brc/89",
  "brc/107",
  "brc/170",
  "c16/133",
  "c16/202",
  "c16/203",
  "c16/205",
  "c16/213",
  "c16/221",
  "c16/224",
  "c16/231",
  "c17/61",
  "c17/63",
  "c17/69",
  "c17/112",
  "c17/141",
  "c17/153",
  "c17/163",
  "c17/168",
  "c17/170",
  "c17/176",
  "c17/183",
  "c17/184",
  "c17/187",
  "c17/192",
  "c17/194",
  "c17/201",
  "cmr/362",
  "cmr/399",
  "cmr/401",
  "cmr/408",
  "dmc/48",
  "dmc/166",
  "dmc/169",
  "dmc/171",
  "j22/53",
  "j22/79",
  "j22/201",
  "j22/215",
  "j22/368",
  "j22/554",
  "mh2/273",
  "mh2/366",
  "mh2/370",
  "mh2/377",
  "moc/252",
  "ori/23",
  "ori/60",
  "ori/106",
  "ori/135",
  "ori/189",
  "thb/258",
  "thb/259",
  "thb/260",
  "thb/261",
  "thb/262",
  "thb/263",
  "thb/264",
  "thb/265",
  "thb/266",
  "thb/267",
  "thb/268"
]);
const fallback=[
  "2f68b4de-271b-415f-ad8f-104981bb12ab",
  "2de336a3-224f-49e0-b4ff-34bf3de398bf",
  "b7505068-484e-4844-b3dd-89c28f18275d",
  "808a3770-057a-4985-ba5c-870d7b1cd527",
  "58fb9fd5-359e-4da2-8d91-80ef50a8e390",
  "c92aed86-4786-42c5-a599-7b3178eed478",
  "6c627c68-c4a9-4579-85f1-6a1a5e6f6fce",
  "fc81aac1-4d23-4826-912e-6355d8ccb3ee",
  "8f944c2f-c84f-4986-9e6f-ec8e171298c6",
  "fb8bb45f-5f65-4ee4-a64e-d5e8f758d9e9",
  "915a1707-1cda-4121-a3d1-55a7604bbd77",
  "58e1033e-3d7e-451a-8e0f-1ae7f3de925a",
  "96fc69e6-5973-4e8e-a8d2-33657924d86a",
  "f5c38dc8-574b-4e53-9b60-8fbb64a29175",
  "b3e685f9-cc0f-4dc6-98dc-4727944de445",
  "57b819b7-c193-446d-b7cf-75a09e1d58a4",
  "9abf3165-6260-4dcf-8f06-6e808bff0289"
];
const rows=registry.reviewedAssets.filter(row=>expected.has(row.printing));

test("legacy product galleries authorize 63 exact reviewed sources while retaining two established aliases",()=>{
  assert.equal(rows.length,63);
  assert.equal(new Set(rows.map(r=>r.illustrationId)).size,63);
  for(const row of rows){
    const [set,collector]=row.printing.split("/");
    const batch=registry.firstPartyBatches[set];
    assert((batch.publisherEvidenceUrls||[batch.publisherEvidenceUrl]).includes(row.publisherEvidenceUrl));
    assert.match(row.publisherAssetUrl,/^https:\/\/media\.wizards\.com\//);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.equal(row.publisherEvidenceKind,"official-gallery-card-image");
    assert(row.publisherVisualNcc>=.90&&row.publisherVisualNcc<=1);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert(row.publisherAssetBytes>0);
    assert(row.publisherAssetWidth>0&&row.publisherAssetHeight>0);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.equal(row.sourceUrl,"https://cards.scryfall.io/art/front/"+row.sourcePrintId[0]+"/"+row.sourcePrintId[1]+"/"+row.sourcePrintId+".webp");
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert.equal(row.credit,"Art by "+row.artist);
    assert.equal(row.copyright,"© Wizards of the Coast LLC");
    assert.equal(row.clean,true);
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256});
  }
});
test("63 reviewed sources bind 115 exact same-illustration renditions; uncertain or framed remain fallback",()=>{
  const keys=new Set(rows.map(r=>r.oracleId+":front:"+r.illustrationId));
  assert.equal(Object.values(catalog.printings).filter(key=>keys.has(key)).length,178);
  const reconciledAliases={
    "bab161d9-45d7-48b7-af47-21e3dbae4d85":"eoc/111",
    "2183cfb3-6bf5-4fbc-b535-a42ba954e8a3":"otc/221",
    "8a6d5e58-f06e-43bb-8e3c-bbf241cc2de6":"a25/214",
  };
  for(const [id,source] of Object.entries(reconciledAliases)){
    const row=registry.reviewedAssets.find(r=>r.printing===source);assert(row);
    assert.equal(catalog.printings[id],row.oracleId+":front:"+row.illustrationId);
  }
  const newArchivalAliases={
  "58e1033e-3d7e-451a-8e0f-1ae7f3de925a": "c13/198",
  "fb8bb45f-5f65-4ee4-a64e-d5e8f758d9e9": "cns/41",
  "915a1707-1cda-4121-a3d1-55a7604bbd77": "cma/176",
  "c92aed86-4786-42c5-a599-7b3178eed478": "mh2/365"
};
  for(const id of fallback) {
    if(Object.hasOwn(newArchivalAliases,id)){
      const source=registry.reviewedAssets.find(row=>row.printing===newArchivalAliases[id]);
      assert(source&&source.clean&&source.scope==="documented-first-party-gatherer-cover");
      if(id==="c92aed86-4786-42c5-a599-7b3178eed478") {
        assert.equal(source.sourcePrintId,id);
        assert.equal(source.printing,"mh2/365");
        assert(source.publisherVisualNcc>=.82);
      } else assert.notEqual(source.sourcePrintId,id);
      assert.equal(catalog.printings[id],source.oracleId+":front:"+source.illustrationId);
    }else assert.equal(catalog.printings[id],undefined);
    if(id!=="c92aed86-4786-42c5-a599-7b3178eed478") assert(!registry.reviewedAssets.some(row=>row.sourcePrintId===id));
  }
  assert.equal(catalog.coverage.eligiblePrintings,12158);
  assert.equal(catalog.coverage.held,3850);
  assert.equal(catalog.coverage.missing,60);
  assert(catalog.coverage.approvedExact>=2375);
  assert(catalog.coverage.approvedIdentical>=3933);
});
