const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const gallery="https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine-multiverse-legends";
const exactCollectors=[
  ...Array.from({length:16},(_,index)=>index+1),
  ...Array.from({length:35},(_,index)=>index+18),
  ...Array.from({length:12},(_,index)=>index+54),
  68,69,72,76,79,80,81,82,88,94,100,104,106,116
];
const rows=registry.reviewedAssets.filter(row=>row.printing.startsWith("mul/")&&
  row.publisherEvidenceKind==="official-gallery-card-image");

test("the bounded Multiverse Legends gallery admits only exact reviewed faces",()=>{
  assert.deepEqual(registry.firstPartyBatches.mul,{
    basis:"wizards-fan-content-policy",
    publisherEvidenceUrl:gallery
  });
  assert.equal(rows.length,exactCollectors.length);
  assert.deepEqual(rows.map(row=>Number(row.printing.split("/")[1])),exactCollectors);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,exactCollectors.length);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,exactCollectors.length);
  for(const row of rows){
    const collector=row.printing.split("/")[1];
    assert.equal(row.publisherEvidenceUrl,gallery);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,/^https:\/\/media\.wizards\.com\/2023\/mom\/en_[a-f0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert.equal(row.publisherAssetWidth,646);
    assert.equal(row.publisherAssetHeight,902);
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

test("the reviewed MUL illustrations bind only exact same-illustration printings",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const bindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  assert.equal(bindings.length,253);
  const exactIds=new Set(rows.map(row=>row.sourcePrintId));
  assert.equal(bindings.filter(([printing])=>!exactIds.has(printing)).length,176);
  for(const [,key] of bindings)assert(exactKeys.has(key));
});

test("the unresolved Niv-Mizzet artist identity stays fail-closed",()=>{
  assert(!rows.some(row=>row.printing==="mul/53"));
  for(const id of [
    "cf0d7769-d98e-4cf2-900e-11dc74142c0d",
    "ddac4fff-0555-4b74-a818-8119fa866712",
    "3d0763ed-8ca5-4755-8c79-c20c042ad466"
  ])assert.equal(catalog.printings[id],undefined);
});
