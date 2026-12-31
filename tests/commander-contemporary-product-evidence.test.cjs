const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
// Fixed, manually reviewed, native-edge and official exact-card evidence captured Dec 20, 2026.
const expected={
  "fra/221": {
    "sourcePrintId": "3983d71e-3c23-4b36-b331-08e0707d8245",
    "oracleId": "ceeeacbc-01b0-4421-aaca-2ce6cdbe45d7",
    "illustrationId": "23b30eec-1f8c-46a7-8c44-193d2198fe4d",
    "artist": "Tuan Duong Chu",
    "sha256": "84dc1539dd59c75659aee0f040cb80b2ba6988b7f5f5e6eeed8a0d4ff00b70ab",
    "publisherAssetSha256": "c2ad0f46f40b2c1f5891ecb7622749aa948a8f4f4aebd56ffa41a0353adb3e69",
    "publisherEntryId": "71ExJyKQYBEpfEViXysu8r",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/reality-fracture/card-image-gallery?cigset=FRA",
    "publisherAssetUrl": "https://media.wizards.com/2026/fra/MIRQX4Ud43/en_uHxJTmJUSD.webp",
    "aliases": []
  },
  "fra/241": {
    "sourcePrintId": "04c816fb-5951-4db1-8834-ed3f0b36bfe1",
    "oracleId": "ed66cd31-958f-4b28-82a3-e04acc819afc",
    "illustrationId": "22a8b961-660b-4a7d-aa55-bcd9178f9ac2",
    "artist": "Jehan Choo",
    "sha256": "71eb742e2e9888cc2fdab8d4422f63c9e2aa4108dddf8c932ceda0d84174c88a",
    "publisherAssetSha256": "c7243d5d253a202cfd0edc4d88b6bf72ce73018d978c3ae7a98387771dd7b7f5",
    "publisherEntryId": "1rvD0pusoUDZuVkPnz40Ky",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/reality-fracture/card-image-gallery?cigset=FRA",
    "publisherAssetUrl": "https://media.wizards.com/2026/fra/MIRQX4Ud43/en_iSHIztK7p6.webp",
    "aliases": []
  },
  "fra/403": {
    "sourcePrintId": "c4061059-9fdc-4bc2-b099-a06ddf3869f6",
    "oracleId": "4421ab7d-6d9b-4edd-b5a0-53a8ed84da6f",
    "illustrationId": "0dcad679-5745-4162-9ab1-81043b6ed04d",
    "artist": "Ikumi Nakamura",
    "sha256": "f2d52771c5a4a4f3072d3087cd58f51c6d0d696da8470efad1ffc8fd4c4ff8f9",
    "publisherAssetSha256": "baabb3e482ad9aadc2c3fc1ec8f82eb8211fab5f1b52cf35cae000489421eab9",
    "publisherEntryId": "8HwR609OBDrGBr3s80TyV",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/reality-fracture/card-image-gallery?cigset=FRA",
    "publisherAssetUrl": "https://media.wizards.com/2026/fra/j8KZMXQ2SP/en_yQ5cEKGZuG.webp",
    "aliases": [
      "be305eb6-13b6-4b5d-9ca0-2dd4cafd0ac7"
    ]
  },
  "fra/408": {
    "sourcePrintId": "b770dda5-d248-427b-a393-eecc0b325364",
    "oracleId": "0f8de7f0-c61d-415d-b4db-4959374343da",
    "illustrationId": "aef2d62d-c1b1-42d3-b3fc-96d9d41530e4",
    "artist": "konomura",
    "sha256": "2a0c38f2feaff15ee4b7c71180eda32fa4e15eb43945b7cec2e2942934675fc5",
    "publisherAssetSha256": "edb70285689eef6161538e22595ec2c91d300fb087ad4e4e4f9a0f3581afe579",
    "publisherEntryId": "6jghoNYicOaTfqW7BiJLd6",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/reality-fracture/card-image-gallery?cigset=FRA",
    "publisherAssetUrl": "https://media.wizards.com/2026/fra/jj47dDe90Dll/en_mdLM40ZNnl.webp",
    "aliases": [
      "3cf001dd-52b8-48d8-a13d-cd0dc16003d8"
    ]
  },
  "fra/411": {
    "sourcePrintId": "96984957-a126-46cb-a753-1be89f74b9d4",
    "oracleId": "020d561b-2e5d-439e-9e6a-318d23e73542",
    "illustrationId": "d0696340-e746-43fe-ad7a-d96d4508e513",
    "artist": "SUSHIZAWA",
    "sha256": "93839181da49793467726ae2e06bfe9972a59cfa59c15e17e31509f9e3cb17f2",
    "publisherAssetSha256": "76f8b4c419adf2e07160d6ba44b2f8ca04b9646eb5a3290bcd43451314f651e0",
    "publisherEntryId": "7FhFTj7NX037sKy6j88aUi",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/reality-fracture/card-image-gallery?cigset=FRA",
    "publisherAssetUrl": "https://media.wizards.com/2026/fra/jj47dDe90Dll/en_2k1TV5flaf.webp",
    "aliases": [
      "c6b00951-3f30-4846-b5fa-1f1d45dfd340"
    ]
  },
  "fra/419": {
    "sourcePrintId": "a0686b23-2220-405b-8bc5-980f18af5fef",
    "oracleId": "bda098cb-31ec-41a1-a9d7-122877cc69d2",
    "illustrationId": "1f271896-68d3-486d-8d6d-6376f08f7b75",
    "artist": "AKAGI",
    "sha256": "2616aaab4ea927fe47fdaad1b12c1ffdb61835dbb5b73f33fe627aee973ebf40",
    "publisherAssetSha256": "ecfba2d6899f8faf121c6323b02f998021e4095f32235b6266d9816101af48fa",
    "publisherEntryId": "3G6FgaFxPCIjdIjPDsP10P",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/reality-fracture/card-image-gallery?cigset=FRA",
    "publisherAssetUrl": "https://media.wizards.com/2026/fra/jj47dDe90Dll/en_DlBKCBxdE7.webp",
    "aliases": [
      "480c8ceb-41df-4f83-a6b3-f7f8518ff602"
    ]
  },
  "frc/4": {
    "sourcePrintId": "b0db02cb-d029-46d5-9df2-dee980047758",
    "oracleId": "3b21abb0-9a58-4e62-9650-4b04ce2bfb12",
    "illustrationId": "9b840c1e-d081-4174-aca3-1b6416a587cc",
    "artist": "Josiah \"Jo\" Cameron",
    "sha256": "69fdae645526ba9ef7d7da585be8cf458c3be379eadfd5a74d919977551c5098",
    "publisherAssetSha256": "fbf11a743b3ffd59b4d249903d5a6b0d34b051115c0adfd5e013a5403c9efe0d",
    "publisherEntryId": "4ZxpBClvHRS5hMQkXkFQXe",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/reality-fracture/card-image-gallery?cigset=FRC",
    "publisherAssetUrl": "https://media.wizards.com/2026/fra/1pQfLhnAEk/en_ys9XAZDznD.webp",
    "aliases": [
      "77a1ef5a-9ebf-4e23-97c6-39ff744c84da"
    ]
  },
  "soc/7": {
    "sourcePrintId": "0742f19d-179c-43c4-ab95-4160c56b4384",
    "oracleId": "5c40a8d4-6969-4d71-aba5-5c7e4109b7d5",
    "illustrationId": "33c39d59-c72e-4ecd-9924-270b5d144e8a",
    "artist": "Darren Tan",
    "sha256": "473cc827d5d2d7d98d4810ef1dee3c814eacad38ca82a76d04045126fad897a5",
    "publisherAssetSha256": "53a79c71c66a50ffddf978f74896904423eabf194d3fa4a372a18d688a443850",
    "publisherEntryId": "3UTt6MnMuwxlz08POczgtm",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/secrets-of-strixhaven/card-image-gallery?cigset=SOC",
    "publisherAssetUrl": "https://media.wizards.com/2026/sos/bAWIitAmwi/en_3pgfF6vRjV.webp",
    "aliases": []
  },
  "soc/333": {
    "sourcePrintId": "8a7fc460-fc49-480f-8ee2-28a173509f0b",
    "oracleId": "2ef0961a-0543-4371-8c2a-333881b735e5",
    "illustrationId": "7a6bfd5f-8881-4061-9790-3627cc5b01d6",
    "artist": "Valera Lutfullina",
    "sha256": "509da22eb84ca1ef81a5f5592b09ac78290645afca51baebd13d4aca61bd8d91",
    "publisherAssetSha256": "59442348e863efa71b134bce90c443dfdba7fd4fa51c00ca9c02668761922bec",
    "publisherEntryId": "4YwX89A7qFx09I9T6lzb09",
    "publisherEvidenceUrl": "https://magic.wizards.com/en/products/secrets-of-strixhaven/card-image-gallery?cigset=SOC",
    "publisherAssetUrl": "https://media.wizards.com/2026/sos/VdqypEq04I/en_I5kZIgRbbM.webp",
    "aliases": [
      "2c5a7550-fe1a-4797-9583-70ab56cfac0d"
    ]
  }
};
const visualRejected={
  "fra/412": "19e9f3f3-2a6a-4787-8b8c-2e27ce38fb4c",
  "frc/1": "55cd03d9-2535-4cf3-a8b2-1418e1190f4a",
  "frc/2": "e969d1f3-9595-498b-81cb-6cf4df2cad5d",
  "frc/92": "4fc478a2-7cf8-4946-a631-51bd4f1823e6",
  "soc/1": "9fe237b8-c02c-41ea-9fc4-b771b91d2157",
  "soc/2": "d47ebf19-b3fa-48a2-851a-254d32b0305a",
  "soc/3": "86f97dd8-8647-4938-aee0-690bb715f88b",
  "soc/4": "76b6c35a-bb92-4ad3-8f85-88b9bafc6266",
  "soc/5": "916d3e31-3243-47b3-b7d2-ce9a6dd47aba",
  "soc/6": "a2d14b99-15e2-4e96-89a2-7e0ee5dc059f",
  "soc/8": "a5b3dbb2-c090-4118-9e47-56c16202572c",
  "soc/9": "c133a860-7b8d-485d-b9a2-bf8ae3a68f47",
  "soc/10": "605afac4-d2e5-4e68-97d2-3ac2ead5f3a9",
  "soc/41": "94cf1461-5e4f-4980-8ef9-293421af621f",
  "soc/61": "11dee8bb-a19a-44a7-aa19-55cdd3a0bcf6",
  "sos/284": "44fe9413-99a6-40e9-85b6-f9ba9bd4de86",
  "sos/285": "472a4348-a1cc-4fb7-a801-9ac1d0f3eb05",
  "sos/286": "17dff19f-e732-44a3-907d-fa2982389653",
  "sos/287": "9477f2f4-2d82-412c-9af8-df66a3c457be",
  "sos/288": "cc22696c-a9ef-48b7-a74a-7dd0a9c3d1bb",
  "sos/289": "d3605e6f-ea75-4c86-9ffa-79355a4695e5",
  "sos/298": "df4fa3ab-30e3-4e82-a8b8-4fbaeab7870b"
};
test("nine exact contemporary Commander illustrations retain collector, publisher, bytes, and six same-illustration bindings",()=>{
  const exact=Object.keys(expected);
  assert.equal(exact.length,9);
  let bindings=0;
  for(const printing of exact){
    const fixture=expected[printing];
    const row=registry.reviewedAssets.find(r=>r.printing===printing);
    assert(row,printing);
    for(const field of ["sourcePrintId","oracleId","illustrationId","artist","sha256","publisherAssetSha256","publisherEntryId","publisherEvidenceUrl","publisherAssetUrl"]){
      assert.equal(row[field],fixture[field],printing+" "+field);
    }
    assert.equal(row.clean,true);
    assert.equal(row.publisherEvidenceKind,"contentful-official-card-image");
    assert.equal(row.publisherCollectorNumber,printing.split("/")[1]);
    assert.equal(row.publisherArtist,row.artist);
    assert(row.publisherVisualNcc>=.99&&row.publisherVisualNcc<=1);
    const code=printing.split("/")[0];
    const batch=registry.firstPartyBatches[code];
    assert.equal(batch.basis,"wizards-fan-content-policy");
    assert(batch.publisherEvidenceUrls.includes(row.publisherEvidenceUrl));
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.assets[key].sha256,row.sha256);
    assert.equal(catalog.assets[key].url,row.sourceUrl);
    assert.equal(catalog.assets[key].artist,row.artist);
    for(const id of [fixture.sourcePrintId,...fixture.aliases]){
      assert.equal(catalog.printings[id],key);
      bindings++;
    }
  }
  assert.equal(bindings,15);
});
test("visible printed rails, rounded frames, and uncertain art edges never become art-only sources",()=>{
  assert.equal(Object.keys(visualRejected).length,22);
  for(const [printing,id] of Object.entries(visualRejected)){
    assert(!registry.reviewedAssets.some(r=>r.sourcePrintId===id),printing);
    assert.equal(catalog.printings[id],undefined,printing);
  }
});
