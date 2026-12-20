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
const counts={otc:5,woc:6,drc:1,dft:1,lci:2,blb:0,dsk:0,mh3:2,eoe:0,eoc:2};
const bindings={otc:15,woc:18,drc:2,dft:2,lci:6,blb:0,dsk:0,mh3:5,eoe:0,eoc:15};
const rows=registry.reviewedAssets.filter(row=>
  Object.hasOwn(pages,row.printing.split("/",1)[0])&&
  row.publisherEvidenceKind==="contentful-official-card-image"&&!row.exactTreatment);

test("ten bounded first-party product lanes retain 19 artwork-only sources after exact visual correction",()=>{
  assert.equal(rows.length,19);
  assert.equal(new Set(rows.map(row=>row.sourcePrintId)).size,19);
  assert.equal(new Set(rows.map(row=>row.illustrationId)).size,19);
  assert.equal(new Set(rows.map(row=>row.publisherEntryId)).size,19);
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

test("the 19 retained sources bind 63 exact-or-identical renditions",()=>{
  for(const code of Object.keys(pages)){
    const scoped=rows.filter(row=>row.printing.startsWith(code+"/"));
    const keys=new Set(scoped.map(row=>row.oracleId+":front:"+row.illustrationId));
    assert.equal(Object.values(catalog.printings).filter(key=>keys.has(key)).length,bindings[code]);
  }
});

test("previously unpictured companion faces require new exact evidence and scale remains fail-closed",()=>{
  const unpictured=[










"b7505068-484e-4844-b3dd-89c28f18275d",
"55cc167d-b701-444b-9eb9-f0ee1bdfa762",


  ];
  // Newly verified archival and legacy galleries resolve these prior unknown identities.
  const newlyResolved={
  "ab866ec4-dcb4-47ef-8de1-a369986609c0": "onc/1",
  "2b5df03d-2463-468b-b444-d946eeb1c96d": "onc/2",
  "80c72839-0fa6-4b5f-83b7-6553ebf09bef": "onc/3",
  "fb1d33b2-9082-4043-8e52-a5c2f3a174ba": "onc/4",
  "923eb713-c955-4e12-8a8f-df3b4b361487": "onc/25",
  "7aa01ab4-26b0-49dc-8514-b3850d355a21": "onc/28",
  "66d32d60-4e08-49aa-857f-da92dc7c01d0": "onc/1",
  "95bfd968-5671-46ec-8f06-4becd441aa7c": "onc/2",
  "8bde5feb-e58a-41e4-bdfd-b302bc5b0f87": "onc/25",
  "bf7a75a5-a21a-44e9-9e42-b3496cbbd307": "onc/1",
  "36db5cb3-b301-4601-9adc-193f682e2c45": "onc/2",
  "348e0927-1d8f-4723-879d-f7e95ac60c27": "onc/3",
  "6d97fa12-b4c0-49fe-98fd-dc560f43a79c": "onc/4",
  "79afcfb3-7483-491c-87df-f8ce01c37eb0": "onc/28",
  "54fb3f4c-44fb-4afe-9fab-204ef98995c3": "brc/26",
  "9096ca18-bfc0-4533-b2d4-56035c3d9348": "brc/26",
  "f6726c12-d484-4ab7-9d5d-2a1561602d3b": "brc/89",
  "82f6a6c6-2755-4a6b-a9f9-06cae30be4e0": "brc/107",
  "0dce1a0c-66e9-469b-9d74-7b58fdde8ded": "c16/133",
  "2d7373e7-385f-4887-b1c7-af6d422dd70a": "c16/221",
  "513fd010-db79-4aa4-8186-776fc3e27750": "brc/170",
  "48e60dff-8ac0-4e70-a7a8-a177e9e6847b": "dmc/48",
  "ae580392-9fd1-4f51-aa2b-8fdabb177132": "dmc/48",
  "78660bdf-0edb-4fd0-a737-1c95f93cced1": "dmc/166",
  "e8efe72d-3c01-4dd6-b3dd-0382ac09dc52": "dmc/169",
  "eea2cdad-529a-499f-8be7-53f939153b7e": "dmc/171"
};
  for(const [id,source] of Object.entries(newlyResolved)){
    const row=registry.reviewedAssets.find(r=>r.printing===source);assert(row);
    assert.equal(catalog.printings[id],row.oracleId+":front:"+row.illustrationId);
  }
  for(const printing of unpictured) assert.equal(catalog.printings[printing],undefined);
  assert.deepEqual(catalog.coverage,{
    approvedExact:2753,approvedIdentical:4279,eligiblePrintings:12158,
    held:3850,missing:60,uniqueIllustrations:6087,unreviewed:1216,
  });
  const registryBytes=Buffer.from(JSON.stringify(registry));
  const catalogBytes=Buffer.from(JSON.stringify(catalog));
  assert(registry.reviewedAssets.length<=16000);
  assert(registryBytes.length<=24*1024*1024);
  assert(catalogBytes.length<=24*1024*1024);
  assert(zlib.gzipSync(registryBytes).length<=6*1024*1024);
  assert(zlib.gzipSync(catalogBytes).length<=6*1024*1024);
});
