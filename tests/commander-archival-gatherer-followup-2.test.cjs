const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const sourceIds=[
  "316b1fd1-5ec4-4bdc-938b-cbace1bb3f42",
  "ccca800f-e850-4bec-95d0-70280b51b7a7",
  "7d9e0a23-d2a8-40a6-9076-ed6fb539141b",
  "e390bc78-31ad-4131-a9e4-93ee0c7c2f34",
  "d8ee09fe-46d7-492b-a2f3-3fb0c3f83f07",
  "018a66fc-e7aa-42df-a622-50743cb20183",
  "fb169fa2-c92e-45f7-89a2-0ca0e3910a1c",
  "f54eb705-6326-4bac-bf0e-68d42db7a270",
  "6832e495-7ee9-43e0-94ea-03c88344080e",
  "2a0417bf-b735-46d7-9985-2d991051020f",
  "8dfcb129-4665-40e4-b5cb-a79f3f40ae5c",
  "34ea44f2-cb2f-4b86-83fc-fe507f05bb9d",
  "f9f3869d-dbc1-42bb-aa43-8e4c2e79cfc1",
  "1691145e-e9c2-45e7-be35-83245a6e5eaf",
  "c7c91a0a-2f14-4131-8ca7-1d0046a8edd2",
  "6cb72a64-89e7-4b0e-a3d3-1309829071d2",
  "813f1967-c048-4e6e-9720-216773fde47e",
  "d37cdd3e-4303-4391-aff4-4a543e65a836",
  "4c3ae3db-c14a-4ffc-805c-a3a51da9370d",
  "b2b365b0-6949-41d2-be60-eb2162b1f882",
  "18df285f-4cb9-4998-bd26-eefbe28f80c7",
  "25a8c801-df0c-402b-a41c-4703a2abfb66",
  "5a4c4be4-06ae-4737-a3b0-818edadaf2e0",
  "c638677c-2b92-4d0c-b61c-598b5a843844",
  "57ae2417-b859-4254-a3a5-6bff159447ca",
  "6ea5dbba-6114-4d97-9363-817ab9e896d3",
  "bbac6d75-59ab-4d7d-87ae-46875abf8cc7",
  "ce0c3b45-cf1d-4d85-9fe3-fb26b4b15dfd",
  "1cbf8933-32a1-4892-9bdc-89464ed9ce1b",
  "f1175357-01fe-438c-93bc-09e29ed8c9cb",
  "3e2011f0-a640-4579-bd67-1dfbc09b8c09",
  "350580d8-45db-4428-a292-cc4802bf1e4d",
  "91971e19-61ce-45ac-b700-9ffca5091a27",
  "2b7eed1e-7b28-4900-a6ac-67f167476c11",
  "bd79e83a-a34b-472c-9317-12af4ed2ca28",
  "81f93ac5-d149-4ccf-8b99-13ecf3190c29",
  "490994c6-9fef-482b-835d-a64350bfaa8d",
  "7c4a08e9-06c7-43e9-a855-4f507a35ae8b",
  "d83a5785-a9a9-4a07-82c7-97dc5b9a2475",
  "9eb856e6-8f63-4048-9818-cc3e65748855",
  "149ce3cc-5df6-4158-b732-5bd2c1b3007f",
  "41b930ee-e16b-4612-87de-c03ecc6ff6db",
  "fa36b142-e67e-49da-9080-c5994e275266",
  "fa1190a4-3d7e-4500-991f-e36ec3d1d9dc",
  "69c8fcdb-4798-4961-995a-e128a3ff431a",
  "4cc198d8-1f27-482d-8f5d-21e02c59797a",
  "a8648734-ed6c-471f-91a1-6b710bbaf370",
  "ff5987ab-570a-426c-ae4a-a270fac6b346",
  "52705c53-883e-4b6a-9c08-3fa35f6f17d5",
  "ab70c262-37a9-4dcd-80bb-d4422368eade",
  "27427233-da58-45af-ade8-e0727929efaa",
  "75ec8548-5790-4eac-8780-cdd126438192",
  "3607f6a9-b8d2-4119-9f70-95dcedc0662d",
  "ed4cc273-adc3-4f46-9743-134b552d1d56",
  "1cf96a59-8b7d-4a5b-adfd-17eeedd95db5",
  "ad9e647d-903f-4a77-a56c-cd5c0c2f12cf",
  "1c8c41dd-8551-4ce8-a9be-9b9f65718852",
  "c8b432a7-53da-4480-b571-e6feb1364a3a",
  "13f4bafe-0d21-47ba-8f16-0274107d618c",
  "814245de-6105-43ef-acbf-d12d304b6331",
  "da70a20f-213e-4d79-a46f-1ef1fc3f4a51",
  "32c16e1b-f4ce-409f-928a-42c666adac9d",
  "80b9ea46-ae9b-4729-b206-0ba3ddc7660d",
  "fb1aefaf-1b96-4c08-a73e-98e401655965",
  "a08a1377-dede-47c8-8447-c9df125f3b14",
  "abc382f3-fdb9-4987-acf4-bf1ac4fd2ef7",
  "a79662d5-3b6f-4c5a-8540-63c201027b66",
  "2e2a0e9e-0e45-4af1-9f03-6fd3652933f9",
  "7b215968-93a6-4278-ac61-4e3e8c3c3943",
  "5d393da0-4cb6-4ae8-b747-8e6d0fa7f55a",
  "755e0fbf-4f00-4b05-a535-27e78e96d6b6",
  "5a293c45-1e73-4527-be2f-2dcd5c47b610",
  "11616853-34b1-4bb1-9590-461e12970ec3",
  "c046dfb0-9ca3-4219-a6b0-d7503bc2fbd0",
  "06d4fbe1-8a2f-4958-bb85-1a1e5f1e8d87",
  "0049e68d-0caf-474f-9523-dad343f1250a",
  "f53d8540-fb6d-4d4c-b467-ebfbfa53c880",
  "ba98d363-194b-4bc0-b9fe-987c498ab6fa",
  "f26da029-9c95-4e9b-9a1b-62048c16acaf",
  "670c3106-71fc-464e-8c94-81bf7fafc3e6",
  "e83851a1-e4e8-49ec-af5c-4efe86fa51ad",
  "34e9aa86-1a31-4c0f-928d-923f066286b6",
  "ef0dbb08-d124-46da-bfb1-af7ef4a18179",
  "17a278d0-f601-4d57-bc3d-2972f8602a69",
  "900d3af7-a03f-4173-8a8a-bd146dec9c0f",
  "d27ff523-0ff3-480d-ae95-ff5e04483e40",
  "44dcab01-1d13-4dfc-ae2f-fbaa3dd35087",
  "ce6adcfe-b0f7-4a96-bab2-f76c84ef5ca6",
  "7f2caba5-9f30-4b5e-833e-68c85a47ef7c",
  "6da09233-952f-4784-995e-0d85d8b56637",
  "d1bf777a-a232-4504-afbb-13d2f79b4355",
  "da4438fe-b11b-4adb-b8dd-b44e12ef6124",
  "c6a0b40e-7a43-4722-b787-a5d7ec6453ac",
  "30dc237e-b28a-4b65-9790-6b434828bf2e",
  "0dcdad71-323e-41e0-a1b3-9fd5b753e71c",
  "84abfc59-10a7-4cb5-9cdd-81797116c810",
  "4e3c30c7-c52e-41a0-b7c2-21d39c05160b",
  "82b80a09-7e75-4091-a60e-04aff79339a3",
  "9d1d9d86-5666-4e59-9766-137657b4e040",
  "de53d083-251e-42a4-9e2e-c2978c80615b",
  "3c16915b-c50d-4fb5-830f-9ca4597a9c0f",
  "3926f037-aaec-416e-a486-b59aae6faf44",
  "502740bf-0bff-4358-8996-1a27e5f0343f",
  "7297dd81-8367-42e9-abf9-9227e202e7ae",
  "3229ca5a-5340-48b8-bd46-b0b924c8faf7",
  "887cac61-2001-4bd1-aeeb-20149ebc5856",
  "a9821970-a5da-4045-93d8-f58c9e5797c1",
  "e81ecdc5-d2c7-4292-9b59-fd6bf3ba29d5",
  "d7b7d726-c395-4af4-aa6a-e8e0c0582a1f",
  "3bfcbeab-7a1e-4dcf-99bf-98f42c2b6a6f",
  "859aab70-8192-414c-839b-dd0fbcbd8bf1",
  "bca84fc4-4710-44c8-b90a-73ef888714d8",
  "8319b155-0fba-4d30-9481-bf01afbd3457"
];
const frameReceipts=[
  {
    "id": "8a62032f-19cb-4bbb-9298-28e19c8ea189",
    "printing": "bbd/255",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/a/8a62032f-19cb-4bbb-9298-28e19c8ea189.webp",
    "rejectedSha256": "fa9c1fc53c8661f1c15877ebfdf0a6f2456a79761fd7acfc6a2d56c88ff9ad75",
    "boundCleanKey": null
  },
  {
    "id": "7a9a3aeb-a316-4b1e-927b-36c3f999f2c3",
    "printing": "fut/28",
    "rejectedRendition": "https://cards.scryfall.io/art/front/7/a/7a9a3aeb-a316-4b1e-927b-36c3f999f2c3.webp",
    "rejectedSha256": "5408aa75388037ecc06e028a263be862c21a62ee02c1f042823247cd77a78715",
    "boundCleanKey": null
  },
  {
    "id": "789e690b-e4f3-499e-aa58-97c3b63b8d32",
    "printing": "bbd/2",
    "rejectedRendition": "https://cards.scryfall.io/art/front/7/8/789e690b-e4f3-499e-aa58-97c3b63b8d32.webp",
    "rejectedSha256": "5763c6d79e8085488a4f5ea1c0fa6ad6f629a55a081ee881d09f213f3c031874",
    "boundCleanKey": null
  },
  {
    "id": "213d6fb8-5624-4804-b263-51f339482754",
    "printing": "c18/43",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/1/213d6fb8-5624-4804-b263-51f339482754.webp",
    "rejectedSha256": "7dab805246dafd6c73f174d321d3f69a8aedd7c70123cf4d563f4ef4cd9dd3d0",
    "boundCleanKey": null
  },
  {
    "id": "406a3ae5-f57e-40ff-8eac-a01781f2329f",
    "printing": "clb/738",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/0/406a3ae5-f57e-40ff-8eac-a01781f2329f.webp",
    "rejectedSha256": "778ed0b251aefcfced57734579e8c6fe1ff617b72327525d2e419696bd6e7259",
    "boundCleanKey": null
  },
  {
    "id": "bcf0514e-63b3-4695-93ae-527524d48c25",
    "printing": "clb/805",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/c/bcf0514e-63b3-4695-93ae-527524d48c25.webp",
    "rejectedSha256": "a088bdb78f8290e8275dc635a7bd2a52b1a7e67e75603d8260b91c3f2b9ef9f2",
    "boundCleanKey": null
  },
  {
    "id": "799538af-e497-457b-b096-ee6f342f51b5",
    "printing": "fut/51",
    "rejectedRendition": "https://cards.scryfall.io/art/front/7/9/799538af-e497-457b-b096-ee6f342f51b5.webp",
    "rejectedSha256": "5c3c38e68496b079cb76c0e31a7c1da98957c418488a0acf8803d820c9bc6215",
    "boundCleanKey": null
  },
  {
    "id": "be8061c6-21b8-4146-8917-c73a82060ffe",
    "printing": "bbd/1",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/e/be8061c6-21b8-4146-8917-c73a82060ffe.webp",
    "rejectedSha256": "ebe55186c09c7981ec94350618e1754575b0acaa993eadd5228d836d88069e47",
    "boundCleanKey": null
  },
  {
    "id": "41d7ff4b-c454-4282-ab7c-438e22bbb779",
    "printing": "bbd/256",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/1/41d7ff4b-c454-4282-ab7c-438e22bbb779.webp",
    "rejectedSha256": "ba929739c742120133e9ccdfe665c0ea76cad3e35bc9030ff04d959a42140f48",
    "boundCleanKey": null
  },
  {
    "id": "ca095559-ac77-4186-8d9b-b75ce0607582",
    "printing": "c18/44",
    "rejectedRendition": "https://cards.scryfall.io/art/front/c/a/ca095559-ac77-4186-8d9b-b75ce0607582.webp",
    "rejectedSha256": "2a17ee532bbf1de910fec8d4bd9f355309a2e279866407ee625bf25012ef0190",
    "boundCleanKey": null
  },
  {
    "id": "0b06bd73-c45a-4560-bd8d-413608c5f89e",
    "printing": "fut/123",
    "rejectedRendition": "https://cards.scryfall.io/art/front/0/b/0b06bd73-c45a-4560-bd8d-413608c5f89e.webp",
    "rejectedSha256": "5b40e7478efc097903bf9fa077199dea9d99f4f4660198a8d9d4b685024e05ca",
    "boundCleanKey": null
  },
  {
    "id": "1a74fcde-7685-402c-9b2a-245aa75d75c1",
    "printing": "fut/142",
    "rejectedRendition": "https://cards.scryfall.io/art/front/1/a/1a74fcde-7685-402c-9b2a-245aa75d75c1.webp",
    "rejectedSha256": "f0730c92846d8885f35a25b26a18b7a18ce48d5a8f67d7c1ea1a7ded1410d895",
    "boundCleanKey": null
  },
  {
    "id": "e4f67cb8-3f67-45f8-81fd-ac9335e83ad8",
    "printing": "lcc/19",
    "rejectedRendition": "https://cards.scryfall.io/art/front/e/4/e4f67cb8-3f67-45f8-81fd-ac9335e83ad8.webp",
    "rejectedSha256": "62d1d96b48ff9c9277024d7ddd0c040a3b1b780abd22964b8949b8a1269549d5",
    "boundCleanKey": null
  },
  {
    "id": "e3be21c3-9b83-430b-be0a-792de9a680e3",
    "printing": "lgn/47",
    "rejectedRendition": "https://cards.scryfall.io/art/front/e/3/e3be21c3-9b83-430b-be0a-792de9a680e3.webp",
    "rejectedSha256": "5cac6b23aee0d0dc593fb3929ed196b290f1f38cac4ead2937ff7971ad7368be",
    "boundCleanKey": "7bf0e628-06b5-4e12-a526-a2bce08844f2:front:e90195a4-7efd-43c3-8242-712df38e107a"
  },
  {
    "id": "5f7045c1-839b-4cc7-a97d-c098edcd770c",
    "printing": "lcc/20",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/f/5f7045c1-839b-4cc7-a97d-c098edcd770c.webp",
    "rejectedSha256": "9431f5b9783625f2eee6921f8c4bd519ba31a7dcce5e16b00900d8e97dc0c8f6",
    "boundCleanKey": null
  },
  {
    "id": "4d6c2d5c-b3ce-4c38-9af2-7c61f322923b",
    "printing": "lcc/17",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/d/4d6c2d5c-b3ce-4c38-9af2-7c61f322923b.webp",
    "rejectedSha256": "a9f85f963ec64c01747ec93bb46465f3aa9636b791ea30f22bcb95b828921ec2",
    "boundCleanKey": null
  },
  {
    "id": "314d5e89-55f7-42b4-af19-d4d0f499a265",
    "printing": "ons/89",
    "rejectedRendition": "https://cards.scryfall.io/art/front/3/1/314d5e89-55f7-42b4-af19-d4d0f499a265.webp",
    "rejectedSha256": "0dd578e7cb6e27064c6893baeeaa420ca5b7ee04f0251965d45982965ac76d96",
    "boundCleanKey": null
  },
  {
    "id": "3e48715c-6ff7-4b0c-aa7e-a2c901215426",
    "printing": "ons/282",
    "rejectedRendition": "https://cards.scryfall.io/art/front/3/e/3e48715c-6ff7-4b0c-aa7e-a2c901215426.webp",
    "rejectedSha256": "9edb7ffab4716a830d620db1449fbcee8a33cb5ccb228a182ed8be6a0a2a07c4",
    "boundCleanKey": "665b8bbf-c30b-4875-a5c2-fc3b9767ecac:front:48a5c11e-df43-41e4-aee8-f05c69820c6d"
  },
  {
    "id": "150d5229-b1a5-42cf-bf6a-04d246f1124f",
    "printing": "ons/268",
    "rejectedRendition": "https://cards.scryfall.io/art/front/1/5/150d5229-b1a5-42cf-bf6a-04d246f1124f.webp",
    "rejectedSha256": "3e12f0094453e264c984010392e38abb2bc079f36ecdcd674c6ce443545951a8",
    "boundCleanKey": "8b21146d-3e92-46e7-b5d9-8240fba5088e:front:2877ad25-1e26-4d31-94d4-e374f734543d"
  },
  {
    "id": "2e261489-8dde-4594-8868-69f432f03d03",
    "printing": "tdc/1",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/e/2e261489-8dde-4594-8868-69f432f03d03.webp",
    "rejectedSha256": "c79fbf4f05fc5d6d81a9ea115fa88f49b7e5ce9f0e1f01497040267e85af26dd",
    "boundCleanKey": null
  },
  {
    "id": "b5d1955a-9ff0-4f8b-9af8-341371957299",
    "printing": "tdc/8",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/5/b5d1955a-9ff0-4f8b-9af8-341371957299.webp",
    "rejectedSha256": "f6deaff344a439481267644a804985657c4e9945770faf32c06fe10a12f0cc6c",
    "boundCleanKey": null
  },
  {
    "id": "81564970-23ad-41a3-b5e0-21bdf13f6248",
    "printing": "tsr/336",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/1/81564970-23ad-41a3-b5e0-21bdf13f6248.webp",
    "rejectedSha256": "525f6dbe560fbbf567cd37986031f9d277881b9b0ee74e2c78608c998696f970",
    "boundCleanKey": "a1e232c0-dc38-47be-a5a0-f68bc1d86a29:front:b7ae43df-a9b6-4e11-9053-a4309c0e9df0"
  },
  {
    "id": "a3db1928-86f2-4606-ad2d-4b7dfd7e5d6b",
    "printing": "big/51",
    "rejectedRendition": "https://cards.scryfall.io/art/front/a/3/a3db1928-86f2-4606-ad2d-4b7dfd7e5d6b.webp",
    "rejectedSha256": "d19f9d3e7893a8171668550e0d5184b090a0b8c35f4a4b4c27b6c34da5222971",
    "boundCleanKey": null
  }
];
const expected={
  "rows": 113,
  "bindings": 235,
  "coverage": {
    "approvedExact": 2827,
    "approvedIdentical": 4320,
    "eligiblePrintings": 12158,
    "held": 3850,
    "missing": 60,
    "uniqueIllustrations": 6087,
    "unreviewed": 1101
  },
  "sets": {
    "ala": 1,
    "apc": 2,
    "avr": 1,
    "bfz": 2,
    "big": 1,
    "bng": 4,
    "c19": 1,
    "cm2": 1,
    "cns": 1,
    "dgm": 5,
    "dis": 4,
    "dom": 1,
    "dst": 1,
    "dtk": 4,
    "ema": 1,
    "emn": 1,
    "eve": 1,
    "exo": 1,
    "frf": 4,
    "gpt": 4,
    "grn": 3,
    "gtc": 2,
    "isd": 1,
    "jou": 5,
    "jud": 4,
    "khc": 1,
    "ktk": 2,
    "lgn": 1,
    "lrw": 5,
    "m13": 1,
    "m15": 2,
    "m19": 1,
    "mbs": 2,
    "mh1": 5,
    "mor": 3,
    "mrd": 1,
    "nph": 1,
    "ogw": 5,
    "one": 1,
    "ons": 2,
    "plc": 3,
    "rix": 2,
    "rna": 3,
    "roe": 1,
    "rtr": 1,
    "scg": 2,
    "shm": 2,
    "soi": 1,
    "tor": 4,
    "uma": 1,
    "wwk": 1,
    "zen": 1,
    "znc": 2
  },
  "digest": "1763ac160ad80bdffb9bece2f533a5677a381f661ad03bccffa36d51dee4040d",
  "frameAliases": 4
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
