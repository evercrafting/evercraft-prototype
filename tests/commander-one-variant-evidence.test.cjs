const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const base="https://magic.wizards.com/en/news/card-image-gallery/phyrexia-all-will-be-one";
const variants=base+"-variants";
const exactCollectors=[298,299,301,302,303,305,306,307,309,311,312,315,316,317,318,
  319,320,321,322,323,324,330,331,332,333,334,345,346,349,350,354,356,357,406,
  407,415,416];
const identicalCollectors=[411,412,419,420,421,423,424,427,431,433,437,438,439,441,
  448,449,456,458,459,460,461,462,465,468,469,470,474,475,477,478];
const rows=registry.reviewedAssets.filter(row=>row.printing.startsWith("one/")&&
  row.publisherEvidenceKind==="official-gallery-card-image");

test("the bounded ONE variant gallery admits only exact reviewed variant faces",()=>{
  assert.deepEqual(registry.firstPartyBatches.one,{
    basis:"wizards-fan-content-policy",
    publisherEvidenceUrl:base,
    publisherEvidenceUrls:[base,variants]
  });
  assert.equal(rows.length,exactCollectors.length);
  assert.deepEqual(rows.map(row=>Number(row.printing.split("/")[1])),exactCollectors);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,exactCollectors.length);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,exactCollectors.length);
  for(const row of rows){
    const collector=row.printing.split("/")[1];
    assert.equal(row.publisherEvidenceUrl,variants);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.match(row.publisherAssetUrl,/^https:\/\/media\.wizards\.com\/2023\/one\/en_[a-f0-9]+\.png$/);
    assert.equal(row.publisherAssetContentType,"image/png");
    assert.equal(row.publisherAssetWidth,744);
    assert.equal(row.publisherAssetHeight,1039);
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

test("the reviewed ONE illustrations bind only their exact same-illustration printings",()=>{
  const exactKeys=new Set(rows.map(row=>row.oracleId+":front:"+row.illustrationId));
  const oneBindings=Object.entries(catalog.printings).filter(([,key])=>exactKeys.has(key));
  assert.equal(oneBindings.length,exactCollectors.length+identicalCollectors.length);

  const expected=new Set([...rows.map(row=>row.sourcePrintId)]);
  const aliases=oneBindings.filter(([printing])=>!expected.has(printing));
  assert.equal(aliases.length,identicalCollectors.length);
  for(const [,key] of aliases) assert(exactKeys.has(key));
});

test("base Elesh Norn requires independent exact Gatherer evidence, not the unmatched gallery",()=>{
  assert(!rows.some(row=>row.printing==="one/10"));
  const id="44dcab01-1d13-4dfc-ae2f-fbaa3dd35087";
  const source=registry.reviewedAssets.find(row=>row.sourcePrintId===id);
  assert(source&&source.clean&&source.printing==="one/10"&&source.scope==="documented-first-party-gatherer-cover");
  assert.equal(source.sha256,"7c49af2e102e0011cc43b6a86de8057af0dd882f080fd096e4669c0bd6bc6a18");
  assert(source.publisherVisualNcc>=.82);
  assert.equal(catalog.printings[id],source.oracleId+":front:"+source.illustrationId);
});
