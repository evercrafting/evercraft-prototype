const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const sourceIds=[
  "70c9e4fd-e987-4653-abb1-e32971745db2",
  "60335c0a-69f8-4d2a-b678-5cef647a086b",
  "8bbdc7c5-71a1-4db8-98b2-8883bf648dca",
  "83f9aeb8-05ba-49d9-a834-62f42fcd295b",
  "57afa796-db46-45ff-91bd-f02922e5f33d",
  "abf8df47-405c-42d8-be9e-0f0d0a49589b",
  "4ce5b167-df7a-499e-8dcc-7aec2e28b382",
  "0d5da41e-61a2-41fd-9d8e-83d51234cc71",
  "7fa40fde-2c11-4dec-b788-01f8d90198df",
  "6c8cc721-7a7e-4cda-817e-30e5e6cb4929",
  "8b5a1182-c707-4024-9000-de57793fba0d",
  "31f21aae-e25b-4d14-b558-a848a9372f92",
  "e375cfff-7a36-47ba-828c-c9d7402ea68b",
  "0ba5dd1a-6906-4b45-bbf7-2f10cb955083",
  "23612d91-c394-4eee-987b-b124b615de86",
  "e956c695-bf0a-430c-a14e-196ae6ab7c9f",
  "ad4d4662-2c9b-42fc-9c08-162c822f436c",
  "e7c927d6-911d-4a37-89a2-6c500edf4dd7",
  "8a448dbf-08a1-4145-a4b2-0265cc9f2e53",
  "871093cc-b545-4a6c-b6d6-a575f3cd4a70",
  "bb3e29ea-c907-4185-986c-f0dabd3b3855",
  "92a0243a-4661-4c7c-8dd2-9237bf9238de",
  "4ba8325a-1203-4125-9111-94d9e2b1f14b",
  "e574e522-2632-4cd4-8545-c582ac3b641f",
  "08bdd66e-9ca1-456e-a61c-7c96cf6f7c56",
  "82db4a41-03e8-4f0c-946c-a98fc5c9f7c8",
  "ee88c776-85f1-4beb-a814-f706f5c4f341",
  "641a3bae-9146-4e70-862a-86a56f7c3816",
  "4a3e6eb5-6d0f-4f82-86f9-bbce8d27afbb",
  "a73cf77b-3d11-47ea-9779-586ee00bf608",
  "98aeab2a-69b5-4b4f-9de4-5401d01c26e2",
  "240f10df-2115-4db3-aab6-731a413e074d",
  "b74feed4-840b-4f10-9861-7a6885ce7907",
  "bcf16fb0-f60f-4b96-b5a6-2a42ae01e8cb",
  "01084157-60e5-4693-bbec-be60b0b4e04f",
  "004af467-815a-47c0-a974-1ae49ca3a1a8",
  "63f7cf94-78f6-4f30-ab24-8b90231520f1",
  "78407de3-b97e-4e30-beea-ef268dda3042",
  "4c56d4b5-08fb-4547-91e2-6e5f8fae408d",
  "d4226842-4a97-46ae-9d16-c42b75ab8936",
  "99509da7-3e11-4c38-804b-286ce572f36e",
  "0d6cc98b-b376-40af-8308-198bab00b2b1",
  "ec79e35f-9e78-462d-8b71-4f044e2eff90",
  "811a0988-2900-426c-9413-8f1778d99678",
  "e29fefaf-0e3b-47a5-8fa3-c3053506f662",
  "bd35667d-ac93-4d04-a45f-59a74b6d0925",
  "8bbd3493-1466-4d58-b004-00627ceb4a04",
  "bd1206d4-ce7d-4504-addc-8182a586087e",
  "fc058637-a1bc-43a8-bf57-684a8ac49739",
  "48833be5-67a6-40dd-a894-f3665cbbb62a",
  "f9c7ed7d-3783-4be1-bd69-1019baf5e264"
];
const frameReceipts=[
  {
    "id": "db149aaa-3da9-48c4-92cc-b3d804285290",
    "printing": "2xm/335",
    "rejectedRendition": "https://cards.scryfall.io/art/front/d/b/db149aaa-3da9-48c4-92cc-b3d804285290.webp",
    "rejectedSha256": "2db8ddea4613aa0a3cdb4908732a0cb4b85b97a03a0e5885e5ebe9ca3689ce8a",
    "boundCleanKey": null
  },
  {
    "id": "dac080ef-8f40-43a2-8440-b457b6074b69",
    "printing": "2xm/353",
    "rejectedRendition": "https://cards.scryfall.io/art/front/d/a/dac080ef-8f40-43a2-8440-b457b6074b69.webp",
    "rejectedSha256": "38eb945ceffb979df5799a18783316ad38fff8d37edcba95d0540dfc467775f3",
    "boundCleanKey": null
  },
  {
    "id": "86f670f9-c5b7-4eb0-a7d0-d16513fadf74",
    "printing": "2xm/354",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/6/86f670f9-c5b7-4eb0-a7d0-d16513fadf74.webp",
    "rejectedSha256": "b401f817b964bca0aaa29f2576ea7b751371095d9a2d8c607df512b6da64600f",
    "boundCleanKey": null
  },
  {
    "id": "fc81aac1-4d23-4826-912e-6355d8ccb3ee",
    "printing": "bro/295",
    "rejectedRendition": "https://cards.scryfall.io/art/front/f/c/fc81aac1-4d23-4826-912e-6355d8ccb3ee.webp",
    "rejectedSha256": "38bc38bca25e34eb35cd3811475af35eabd69dbf33cd49d0ccd55e293876590a",
    "boundCleanKey": null
  },
  {
    "id": "869118c9-1ebb-42a5-8020-d043ec653241",
    "printing": "cc1/1",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/6/869118c9-1ebb-42a5-8020-d043ec653241.webp",
    "rejectedSha256": "f7922f65371dd463cb043c3382c18b72a3bbd35832262124605b5bea325bb393",
    "boundCleanKey": null
  },
  {
    "id": "2f68b4de-271b-415f-ad8f-104981bb12ab",
    "printing": "cmr/512",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/f/2f68b4de-271b-415f-ad8f-104981bb12ab.webp",
    "rejectedSha256": "216a98c316014d80fa00553d9ba028c9dda17b0202120c58f44fef0b5e28e981",
    "boundCleanKey": null
  },
  {
    "id": "2de336a3-224f-49e0-b4ff-34bf3de398bf",
    "printing": "cmr/513",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/d/2de336a3-224f-49e0-b4ff-34bf3de398bf.webp",
    "rejectedSha256": "42d162e5a2a0b2e9bdd97859ecf2a4cfc5136ea5d6ba9bdd4cc4d312654f5e11",
    "boundCleanKey": null
  },
  {
    "id": "b7505068-484e-4844-b3dd-89c28f18275d",
    "printing": "dmc/43",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/7/b7505068-484e-4844-b3dd-89c28f18275d.webp",
    "rejectedSha256": "37c6f010dab951d76d5aaedcc4f8955188c3da1d8cab786ed47b4e3f53dde431",
    "boundCleanKey": null
  },
  {
    "id": "d4dd1ee6-a9da-4c89-a3b8-b293ac28467f",
    "printing": "vow/309",
    "rejectedRendition": "https://cards.scryfall.io/art/front/d/4/d4dd1ee6-a9da-4c89-a3b8-b293ac28467f.webp",
    "rejectedSha256": "4b3ff51ecdf3506ab61b591cb77f3fb8d7fea9b4e01ff39cbc193c4811401cf1",
    "boundCleanKey": null
  },
  {
    "id": "7e8335a9-2880-4e12-8d93-b75a297272dc",
    "printing": "vow/314",
    "rejectedRendition": "https://cards.scryfall.io/art/front/7/e/7e8335a9-2880-4e12-8d93-b75a297272dc.webp",
    "rejectedSha256": "e00214ebd96c1a672e65c2644b437f4651a3c99af8b8b056ff3d126a052baf2d",
    "boundCleanKey": null
  },
  {
    "id": "7964ed78-c0c2-4555-bc25-b0eac14d0b34",
    "printing": "vow/315",
    "rejectedRendition": "https://cards.scryfall.io/art/front/7/9/7964ed78-c0c2-4555-bc25-b0eac14d0b34.webp",
    "rejectedSha256": "a67d03926da77e3400eaf2eee2819bcff20c7ba99093d3f344156d33983342f0",
    "boundCleanKey": null
  },
  {
    "id": "12c50b51-776c-472b-bda3-f7b82eebe2f4",
    "printing": "vow/316",
    "rejectedRendition": "https://cards.scryfall.io/art/front/1/2/12c50b51-776c-472b-bda3-f7b82eebe2f4.webp",
    "rejectedSha256": "f890349a4397d910c0d92a2bbf33b7128bba342d2951adf0a7978d716d64b6df",
    "boundCleanKey": null
  },
  {
    "id": "1830002a-b512-4e51-b3fa-0137d2b4c749",
    "printing": "vow/331",
    "rejectedRendition": "https://cards.scryfall.io/art/front/1/8/1830002a-b512-4e51-b3fa-0137d2b4c749.webp",
    "rejectedSha256": "e074b93495f69d7274b6083be8e747114774067568bbd2dbfc876b5f9ff36d27",
    "boundCleanKey": null
  },
  {
    "id": "c0f0004e-ee4c-4372-be5d-a5102f45210e",
    "printing": "vow/332",
    "rejectedRendition": "https://cards.scryfall.io/art/front/c/0/c0f0004e-ee4c-4372-be5d-a5102f45210e.webp",
    "rejectedSha256": "4cef25201461d2285fd9d5b1cf73b7095d02de68420da67cd423d6f89e379249",
    "boundCleanKey": null
  },
  {
    "id": "0d5552d3-6860-42e5-8a13-1d36dce77322",
    "printing": "vow/343",
    "rejectedRendition": "https://cards.scryfall.io/art/front/0/d/0d5552d3-6860-42e5-8a13-1d36dce77322.webp",
    "rejectedSha256": "267480dfdb2580d242f4c2a7451f71c7166403807ed1e278ea9588e117ffd111",
    "boundCleanKey": null
  },
  {
    "id": "aafe47a8-0223-4c0b-b6ce-e25446a07c96",
    "printing": "vow/335",
    "rejectedRendition": "https://cards.scryfall.io/art/front/a/a/aafe47a8-0223-4c0b-b6ce-e25446a07c96.webp",
    "rejectedSha256": "b463502cc005f9cc9ad5afad13c18988ab480af40e89034481110bf1cf11628d",
    "boundCleanKey": null
  }
];
const expected={
  "rows": 51,
  "bindings": 92,
  "coverage": {
    "approvedExact": 2829,
    "approvedIdentical": 4320,
    "eligiblePrintings": 12158,
    "held": 3850,
    "missing": 60,
    "uniqueIllustrations": 6087,
    "unreviewed": 1099
  },
  "sets": {
    "a25": 1,
    "brr": 1,
    "c13": 4,
    "cc1": 1,
    "cm1": 1,
    "cmd": 1,
    "ddc": 1,
    "ddl": 1,
    "ddn": 2,
    "ddq": 1,
    "dds": 4,
    "ddu": 1,
    "drb": 1,
    "mm2": 1,
    "mm3": 1,
    "mmq": 1,
    "nem": 2,
    "ody": 4,
    "pca": 3,
    "tsb": 8,
    "ulg": 2,
    "usg": 2,
    "v11": 6,
    "v16": 1
  },
  "digest": "805e81325144612fa35c6c0a8ccd1159649abcf79afae891247eb4684135f155",
  "frameAliases": 0
};
test("new exact publisher-evidenced originals resolve only their exact printing and identical illustration aliases",()=>{
  const indexed=new Map(registry.reviewedAssets.map(r=>[r.sourcePrintId,r]));
  const rows=sourceIds.map(id=>indexed.get(id)); assert.equal(rows.length,expected.rows);
  const counts={},keys=new Set();
  for(const r of rows){
    assert(r&&r.clean&&r.scope==="documented-first-party-gatherer-cover");
    const set=r.printing.split("/")[0]; counts[set]=(counts[set]||0)+1;
    const key=r.oracleId+":front:"+r.illustrationId; assert(!keys.has(key));keys.add(key);
    assert.equal(r.credit,"Art by "+r.artist);assert.equal(r.copyright,"© Wizards of the Coast LLC");
    assert.equal(r.sourceRecordUrl,"https://api.scryfall.com/cards/"+r.printing);
    assert.equal(r.publisherAssetUrl,"https://gatherer-static.wizards.com/Cards/medium/"+r.publisherResourceId+".webp");
    assert(r.publisherVisualNcc>=.82&&r.publisherVisualNcc<=1);
    assert.equal(catalog.printings[r.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{oracleId:r.oracleId,face:"front",illustrationId:r.illustrationId,url:r.sourceUrl,artist:r.artist,credit:r.credit,sha256:r.sha256});
  }
  assert.deepEqual(counts,expected.sets);
  assert.equal(Object.values(catalog.printings).filter(key=>keys.has(key)).length,expected.bindings);
  const canonical=rows.map(r=>["printing", "sourcePrintId", "oracleId", "illustrationId", "artist", "sha256", "publisherAssetSha256", "publisherMultiverseId", "publisherResourceId", "publisherEvidenceUrl", "publisherAssetUrl"].map(f=>r[f]));
  assert.equal(crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex"),expected.digest);
  assert.deepEqual(catalog.coverage,expected.coverage);
});
test("every visually framed rendition remains excluded; only independent identical sources may bind",()=>{
  assert.equal(frameReceipts.filter(r=>r.boundCleanKey).length,expected.frameAliases);
  for(const r of frameReceipts){
    assert(!registry.reviewedAssets.some(x=>x.sourceUrl===r.rejectedRendition||x.sha256===r.rejectedSha256));
    if(r.boundCleanKey){const source=catalog.assets[r.boundCleanKey];assert(source&&source.sha256!==r.rejectedSha256&&source.url!==r.rejectedRendition);assert.equal(catalog.printings[r.id],r.boundCleanKey);}
    else assert.equal(catalog.printings[r.id],undefined);
  }
});
