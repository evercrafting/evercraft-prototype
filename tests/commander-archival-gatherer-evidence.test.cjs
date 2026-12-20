const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const expected={
  rows:98,
  bindings:183,
  coverage:{
    approvedExact:2782,
    approvedIdentical:4231,
    eligiblePrintings:12158,
    held:3850,
    missing:60,
    uniqueIllustrations:6087,
    unreviewed:1235
  },
  sets:{"10e":7,bok:23,chk:35,inv:13,sok:20},
  digest:"ea5106836a5e97ba064b2c7c5350886a3c220694fbbfda88394a833bfac1adf1"
};
const originalSets=new Set(Object.keys(expected.sets));

function archivalRows(){
  return registry.reviewedAssets
    .filter(row=>row.scope==="documented-first-party-gatherer-cover"&&
      originalSets.has(row.printing.split("/")[0]))
    .sort((a,b)=>a.printing.localeCompare(b.printing,undefined,{numeric:true}));
}

test("the original 98 exact first-party archival sources retain exact Gatherer identity and immutable artwork bytes",()=>{
  const rows=archivalRows();
  assert.equal(rows.length,expected.rows);
  const sets={};
  const canonical=[];
  const keys=new Set();
  for(const row of rows){
    const [set,collector]=row.printing.split("/");
    sets[set]=(sets[set]||0)+1;
    assert.equal(row.sourceRecordUrl,`https://api.scryfall.com/cards/${row.printing}`);
    assert.equal(row.approvalEvidenceUrl,"https://company.wizards.com/en/legal/fancontentpolicy");
    assert.equal(row.scope,"documented-first-party-gatherer-cover");
    assert.equal(row.publisherEvidenceKind,undefined);
    assert.equal(row.publisherSetCode,undefined);
    assert.equal(row.publisherSetName,undefined);
    assert.equal(row.publisherCollectorNumber,undefined);
    assert.equal(row.publisherArtist,undefined);
    assert.equal(row.publisherCardName,undefined);
    assert.equal(row.publisherCardSlug,undefined);
    assert.equal(row.publisherAssetContentType,undefined);
    assert.match(row.publisherEvidenceUrl,/^https:\/\/gatherer\.wizards\.com\/[A-Z0-9]+\/en-us\/[0-9]+\/[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(row.publisherAssetUrl,`https://gatherer-static.wizards.com/Cards/medium/${row.publisherResourceId}.webp`);
    assert.match(row.publisherResourceId,/^[A-F0-9]{64}$/);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert(row.publisherAssetBytes>500&&row.publisherAssetBytes<=20*1024*1024);
    assert(row.publisherVisualNcc>=0.82&&row.publisherVisualNcc<=1);
    assert.equal(row.credit,`Art by ${row.artist}`);
    assert.equal(row.copyright,"© Wizards of the Coast LLC");
    const key=`${row.oracleId}:front:${row.illustrationId}`;
    assert(!keys.has(key),`duplicate archival key ${key}`);
    keys.add(key);
    assert.deepEqual(catalog.assets[key],{
      oracleId:row.oracleId,
      face:"front",
      illustrationId:row.illustrationId,
      url:row.sourceUrl,
      artist:row.artist,
      credit:row.credit,
      sha256:row.sha256
    });
    assert.equal(catalog.printings[row.sourcePrintId],key);
    canonical.push([
      row.printing,row.sourcePrintId,row.oracleId,row.illustrationId,row.artist,row.sha256,
      row.publisherAssetSha256,row.publisherMultiverseId,row.publisherResourceId,
      row.publisherEvidenceUrl,row.publisherAssetUrl
    ]);
  }
  assert.deepEqual(sets,expected.sets);
  assert.equal(crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex"),expected.digest);
});
test("the archival batch adds only its exact and verified identical bindings while preserving the catalog partition",()=>{
  const rows=archivalRows();
  const keys=new Set(rows.map(row=>`${row.oracleId}:front:${row.illustrationId}`));
  let bindings=0;
  for(const [printing,key] of Object.entries(catalog.printings)){
    if(!keys.has(key)) continue;
    bindings++;
    const descriptor=catalog.assets[key];
    assert(descriptor,printing);
    assert.equal(descriptor.face,"front");
  }
  assert.equal(bindings,expected.bindings);
  assert.deepEqual(catalog.coverage,expected.coverage);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical+
    catalog.coverage.held+catalog.coverage.missing+catalog.coverage.unreviewed,
    catalog.coverage.eligiblePrintings);
});
