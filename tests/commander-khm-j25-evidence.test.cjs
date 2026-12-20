const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const ids=[
  "21a0e852-7855-4a6b-8eca-191a8e83023a",
  "f2fd4bf5-7ed6-4a90-b0ba-ba886342859a",
  "21b78c55-20cf-4a65-b50b-2f8093465646",
  "724c26fb-6908-47e3-bc81-6c369b043d3c",
  "ea4a20e1-4d45-46ee-a1ea-206743b98acc",
  "3aae2ff2-5bd3-4f8f-9726-c81035c16137",
  "a1091e0e-a179-4241-8be0-ea92d86f4c08",
  "d0ab6308-f54a-4196-a2ce-b18ea08d6fb6",
  "f5f1809c-fadb-4974-ae94-292e5d97afb8",
  "61c1b191-e471-479b-96a8-6d0325965767",
  "7231c1b0-0352-4dfd-9f29-143ae6d49b76",
  "9a129db8-e2ba-4a40-b218-e43d3b9e59f3",
  "505ffef6-511b-4eca-85e1-195a56004611",
  "d68ce39b-0847-4132-b3b5-8bc25f2e7be9",
  "5deb74ff-15df-4894-b074-9a98731bd2c0",
  "bcc67204-59dc-4cd9-8809-e85fba85fd7d",
  "8e44f75c-adf0-410c-96f8-ac3ec1148da2",
  "c7db2091-2888-46d4-8f4a-49f55dc80cd8",
  "3c101b5a-30f8-4496-994a-de017cb294b9",
  "d582b933-adbe-4706-a3c9-c19b6c52fd72",
  "3584c119-8302-40ed-8949-1a8de4b15e0d",
  "a4f53a56-eb8e-44cd-ab13-8ac068052c68",
  "790377ad-2b1b-48b7-8ca1-49d56a907162",
  "0d6094b0-72a1-4f1b-9067-b1c97238d005",
  "0c7d8714-a0ef-4ae8-909b-60f3319c646c"
];
const fallback=[
  "86528590-6ff1-4dfa-adf2-6de05ff7b89c",
  "feddb683-a8f8-4def-bd3e-6d630c42cd34",
  "c717b484-4b88-4073-a185-71b6085e7324",
  "4654f703-db16-4221-8ec2-bc6832b4ef83",
  "b751cf69-0a02-4cd2-abd4-cdb65ca620a8",
  "9b660733-6ed4-49a6-ae4c-e9e4f9c851cf",
  "d2d1b1a2-3861-4fbb-955b-4f3f8fcca9a7",
  "9d700064-1fda-4de0-9576-17a3faa5f04c",
  "ddfef9b6-4c78-49ac-b97c-5ddbbd8be7ef",
  "9ff4efdf-c0bb-443a-a100-2f3850571e91",
  "e3e5c965-a689-4726-b8c2-63b836895939",
  "6656a371-639f-4e4b-889f-4ee0bc085030",
  "29945a0a-5d40-4305-b996-579177c8e8bf",
  "54dccbc0-528c-4e99-a6db-f2373978fe5f",
  "ab551f0e-7a9c-4c99-b199-042ab018dd9a",
  "5af80f3b-229d-43f8-976e-50bee70b32e7",
  "ced8571a-24e1-45be-8698-3314b663940a",
  "57a7d7e5-428d-4f42-8f13-9908fc65dcb4",
  "2bb2319b-e23b-46df-87e6-c256f0cb111e",
  "950ecba7-90b1-42bc-a5f4-ab8d9e9607ee",
  "aabe2c58-620a-4caa-880f-326676422fe7",
  "08eb31f3-7686-4d6b-a0e4-5d6ece6fba82",
  "f6db03ef-db89-43c4-89b4-d48e0620e101",
  "edac3fd7-8124-4614-ae50-651608d45adb",
  "9ec8cdd5-e55b-40e0-a61e-f28890f5628d",
  "8fc37772-7052-46a9-a34e-f982331595a3",
  "bfc779ac-a418-4cd0-aa73-8d0d91d51f1c",
  "37533179-8e58-40bc-af16-0d2c58b773ba",
  "876ad1df-e926-4d89-aad7-499a37b27f4c",
  "b8832509-497d-4253-bbb1-92adfb69368f",
  "f47d29bb-8710-4a3d-8789-38956fa7a2be",
  "46ecbec4-0f29-4795-a16c-15e7ca55af4f",
  "45b31046-d84d-4afa-a207-bb6cccac4339",
  "5ec553af-5254-4812-bb68-cd6d853f693a",
  "ebd1fc45-531e-4e0c-9e1b-c665447e88ef",
  "ff018fe2-9feb-431d-b4c5-61b2ed0d919d",
  "b7412d90-b864-4a9c-9f8b-a28e86b9a03d"
];
const rows=registry.reviewedAssets.filter(r=>ids.includes(r.sourcePrintId));
test("exact Kaldheim and Foundations Jumpstart sources preserve selected illustrations",()=>{
  assert.equal(rows.length,25);
  assert.equal(new Set(rows.map(r=>r.illustrationId)).size,25);
  assert.equal(rows.filter(r=>r.printing==="khm/286").length,0);
  assert.equal(rows.filter(r=>r.printing.startsWith("j25/")).length,25);
  for(const row of rows){
    const [code,collector]=row.printing.split("/");
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,row.artist);
    assert.equal(row.credit,"Art by "+row.artist);
    assert.equal(row.sourceRecordUrl,"https://api.scryfall.com/cards/"+row.printing);
    assert.equal(row.copyright,"© Wizards of the Coast LLC");
    assert(row.clean);
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert(row.publisherVisualNcc>=.999566&&row.publisherVisualNcc<=1);

    assert.equal(row.publisherEvidenceUrl,"https://magic.wizards.com/en/products/foundations/card-image-gallery?cigset=J25");
    assert.equal(row.publisherEvidenceKind,"contentful-official-card-image");
    assert.match(row.publisherEntryId,/^[A-Za-z0-9]{20,24}$/);
    assert(row.publisherVisualNcc>=.999566);
    const key=row.oracleId+":front:"+row.illustrationId;
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256});
  }
  const keys=new Set(rows.map(r=>r.oracleId+":front:"+r.illustrationId));
  assert.equal(Object.values(catalog.printings).filter(key=>keys.has(key)).length,26);
});
test("Kaldheim framed or uncertain sources remain exact full-card fallback",()=>{
  for(const id of fallback)assert.equal(catalog.printings[id],undefined);
  assert.equal(catalog.coverage.held,3850);
  assert.equal(catalog.coverage.missing,60);
  assert.equal(catalog.coverage.approvedExact+catalog.coverage.approvedIdentical,6117);
  assert.equal(catalog.coverage.unreviewed,2131);
});
