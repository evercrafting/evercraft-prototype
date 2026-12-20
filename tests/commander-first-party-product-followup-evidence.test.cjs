const test=require("node:test");
const assert=require("node:assert/strict");
const zlib=require("node:zlib");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const pages={
  otc:"https://magic.wizards.com/en/products/outlaws-of-thunder-junction/card-image-gallery",
  woc:"https://magic.wizards.com/en/products/wilds-of-eldraine/card-image-gallery",
  drc:"https://magic.wizards.com/en/products/aetherdrift/card-image-gallery",
  dft:"https://magic.wizards.com/en/products/aetherdrift/card-image-gallery",
  lci:"https://magic.wizards.com/en/products/the-lost-caverns-of-ixalan/card-image-gallery",
  blb:"https://magic.wizards.com/en/products/bloomburrow/card-image-gallery",
  dsk:"https://magic.wizards.com/en/products/duskmourn-house-of-horror/card-image-gallery",
  mh3:"https://magic.wizards.com/en/products/modern-horizons-3/card-image-gallery",
  eoe:"https://magic.wizards.com/en/products/edge-of-eternities/card-image-gallery",
  eoc:"https://magic.wizards.com/en/products/edge-of-eternities/card-image-gallery",
};
const counts={otc:9,woc:7,drc:5,dft:3,lci:4,blb:6,dsk:6,mh3:7,eoe:9,eoc:6};
const bindings={otc:19,woc:20,drc:6,dft:6,lci:8,blb:6,dsk:6,mh3:10,eoe:9,eoc:19};
const rows=registry.reviewedAssets.filter(row=>
  Object.hasOwn(pages,row.printing.split("/",1)[0])&&
  row.publisherEvidenceKind==="contentful-official-card-image");

test("ten bounded first-party product lanes admit 62 new exact illustrations",()=>{
  assert.equal(rows.length,62);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,62);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,62);
  assert.equal(new Set(rows.map(row=>row.publisherEntryId)).size,62);
  for(const [code,page] of Object.entries(pages)){
    const query=page+"?cigset="+code.toUpperCase();
    assert.deepEqual(registry.firstPartyBatches[code],{
      publisherEvidenceUrl:page,
      publisherEvidenceUrls:[page,query],
      basis:"wizards-fan-content-policy",
    });
    const scoped=rows.filter(row=>row.printing.startsWith(code+"/"));
    assert.equal(scoped.length,counts[code]);
    for(const row of scoped){
      assert.equal(row.publisherEvidenceUrl,query);
      assert.equal(row.publisherCollectorNumber,row.printing.split("/")[1]);
      assert.equal(row.publisherArtist,row.artist);
      assert.match(row.publisherEntryId,/^[A-Za-z0-9]{20,24}$/);
      assert.match(row.publisherAssetUrl,
        /^https:\/\/media\.wizards\.com\/20(?:23|24|25)\/[a-z0-9]+\/.+\.(?:png|webp)$/);
      assert.equal(row.publisherAssetContentType,
        row.publisherAssetUrl.endsWith(".webp")?"image/webp":"image/png");
      assert(Number.isInteger(row.publisherAssetBytes)&&row.publisherAssetBytes>0);
      assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
      assert.equal(row.publisherAssetWidth,744);
      assert.equal(row.publisherAssetHeight,1039);
      assert(row.publisherVisualNcc>=0.996897&&row.publisherVisualNcc<=1);
      assert(row.publisherArtVisualNcc>=0&&row.publisherArtVisualNcc<=1);
      const key=row.oracleId+":front:"+row.illustrationId;
      assert.equal(catalog.printings[row.sourcePrintId],key);
      assert.deepEqual(catalog.assets[key],{
        oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,
        url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256,
      });
    }
  }
});

test("the 62 new sources bind 109 exact-or-identical renditions",()=>{
  for(const code of Object.keys(pages)){
    const scoped=rows.filter(row=>row.printing.startsWith(code+"/"));
    const keys=new Set(scoped.map(row=>row.oracleId+":front:"+row.illustrationId));
    assert.equal(Object.values(catalog.printings).filter(key=>keys.has(key)).length,bindings[code]);
  }
});

test("unpictured companion faces stay full-card-only and scale remains fail-closed",()=>{
  const unpictured=[
    "ab866ec4-dcb4-47ef-8de1-a369986609c0","2b5df03d-2463-468b-b444-d946eeb1c96d",
    "80c72839-0fa6-4b5f-83b7-6553ebf09bef","fb1d33b2-9082-4043-8e52-a5c2f3a174ba",
    "923eb713-c955-4e12-8a8f-df3b4b361487","7aa01ab4-26b0-49dc-8514-b3850d355a21",
    "66d32d60-4e08-49aa-857f-da92dc7c01d0","95bfd968-5671-46ec-8f06-4becd441aa7c",
    "8bde5feb-e58a-41e4-bdfd-b302bc5b0f87","bf7a75a5-a21a-44e9-9e42-b3496cbbd307",
    "36db5cb3-b301-4601-9adc-193f682e2c45","348e0927-1d8f-4723-879d-f7e95ac60c27",
    "6d97fa12-b4c0-49fe-98fd-dc560f43a79c","79afcfb3-7483-491c-87df-f8ce01c37eb0",
    "54fb3f4c-44fb-4afe-9fab-204ef98995c3","9096ca18-bfc0-4533-b2d4-56035c3d9348",
    "f6726c12-d484-4ab7-9d5d-2a1561602d3b","82f6a6c6-2755-4a6b-a9f9-06cae30be4e0",
    "0dce1a0c-66e9-469b-9d74-7b58fdde8ded","2d7373e7-385f-4887-b1c7-af6d422dd70a",
    "513fd010-db79-4aa4-8186-776fc3e27750","b7505068-484e-4844-b3dd-89c28f18275d",
    "48e60dff-8ac0-4e70-a7a8-a177e9e6847b","55cc167d-b701-444b-9eb9-f0ee1bdfa762",
    "ae580392-9fd1-4f51-aa2b-8fdabb177132","78660bdf-0edb-4fd0-a737-1c95f93cced1",
    "e8efe72d-3c01-4dd6-b3dd-0382ac09dc52","eea2cdad-529a-499f-8be7-53f939153b7e",
  ];
  for(const printing of unpictured) assert.equal(catalog.printings[printing],undefined);
  assert.deepEqual(catalog.coverage,{
    approvedExact:2372,approvedIdentical:3854,eligiblePrintings:12158,
    held:3850,missing:60,uniqueIllustrations:6087,unreviewed:2022,
  });
  const registryBytes=Buffer.from(JSON.stringify(registry));
  const catalogBytes=Buffer.from(JSON.stringify(catalog));
  assert(registry.reviewedAssets.length<=16000);
  assert(registryBytes.length<=24*1024*1024);
  assert(catalogBytes.length<=24*1024*1024);
  assert(zlib.gzipSync(registryBytes).length<=6*1024*1024);
  assert(zlib.gzipSync(catalogBytes).length<=6*1024*1024);
});
