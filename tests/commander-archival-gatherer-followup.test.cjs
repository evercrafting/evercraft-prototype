const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const sets={cma:8,dmr:10,mh2:1,rav:7,tsp:8};
const frameReceipts=[
  {
    "id": "7f40d25a-6966-4a5c-83d8-01d37a8379c6",
    "printing": "dmr/265",
    "rejectedRendition": "https://cards.scryfall.io/art/front/7/f/7f40d25a-6966-4a5c-83d8-01d37a8379c6.webp",
    "rejectedSha256": "5f55b5743a084b88607cde260aff4cf44a75086a1e4b58bc82353ea08210bfed",
    "boundCleanKey": "ad39e859-e4a6-49cc-b738-4578a5250538:front:5ad66f51-adf0-45a9-b18b-b6afa37415d7"
  },
  {
    "id": "4ef603c2-b09c-40e9-b3ab-fceb4964aafd",
    "printing": "dmr/315",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/e/4ef603c2-b09c-40e9-b3ab-fceb4964aafd.webp",
    "rejectedSha256": "7008fdf977408d957311d0491e844d3d06c990b806b2827f9cfca9383e7272ef",
    "boundCleanKey": "a1e232c0-dc38-47be-a5a0-f68bc1d86a29:front:b7ae43df-a9b6-4e11-9053-a4309c0e9df0"
  },
  {
    "id": "a62b7671-efde-40b2-9cb1-76339d614d29",
    "printing": "dmr/328",
    "rejectedRendition": "https://cards.scryfall.io/art/front/a/6/a62b7671-efde-40b2-9cb1-76339d614d29.webp",
    "rejectedSha256": "91991eeaec80eb06de4d85efef2020f075d98dd2478cb30b817d3d909458ad78",
    "boundCleanKey": "bdb94ccd-1bb5-4bb7-9539-e1b1c97c19c5:front:608cad70-d781-46fd-814a-34e22fdb6e01"
  },
  {
    "id": "11ef4c48-978c-41f5-b347-230433326f7c",
    "printing": "dmr/344",
    "rejectedRendition": "https://cards.scryfall.io/art/front/1/1/11ef4c48-978c-41f5-b347-230433326f7c.webp",
    "rejectedSha256": "bec12c784c72adcddda5fcbe0daf9684479f1a459a6ebc63267880c38e741dda",
    "boundCleanKey": "8b21146d-3e92-46e7-b5d9-8240fba5088e:front:2877ad25-1e26-4d31-94d4-e374f734543d"
  },
  {
    "id": "2f75fe15-5499-4dfe-917d-adfeccd6838a",
    "printing": "dmr/355",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/f/2f75fe15-5499-4dfe-917d-adfeccd6838a.webp",
    "rejectedSha256": "0e01fad12b18ff5fae46431bc6bb1b73d0d83276fef0f577e3b25a704c5826aa",
    "boundCleanKey": "8ead94c5-8447-4f20-87ec-efdccde689fc:front:3104bba0-12ea-4378-be30-6a5c45acff04"
  },
  {
    "id": "27600b4d-ade5-428a-8eb7-d7c387573a91",
    "printing": "dmr/364",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/7/27600b4d-ade5-428a-8eb7-d7c387573a91.webp",
    "rejectedSha256": "5c611e1c7cda70db239787306e0b07b1aa18e0d70cebeaa339158c8a03201d3c",
    "boundCleanKey": "61d94fe7-b559-4bd4-94a7-f4ed4c853b4b:front:91263829-6fd5-468c-b3a7-2ce0128e36d7"
  },
  {
    "id": "1c0a3c92-826e-491a-8e80-7861e5b199c2",
    "printing": "dmr/366",
    "rejectedRendition": "https://cards.scryfall.io/art/front/1/c/1c0a3c92-826e-491a-8e80-7861e5b199c2.webp",
    "rejectedSha256": "e1911ef2b409a2e91f41e848c4df8532fa26e8fa0f56855132238d57bb5de266",
    "boundCleanKey": "97e5d788-2dd3-4c8e-9ab6-f4ea9c7a9a3d:front:e9c93cb6-d694-4747-9ae4-2c9ef21b581c"
  },
  {
    "id": "6b989b3f-2eec-4593-ac39-daa8e9ca0daa",
    "printing": "dmr/368",
    "rejectedRendition": "https://cards.scryfall.io/art/front/6/b/6b989b3f-2eec-4593-ac39-daa8e9ca0daa.webp",
    "rejectedSha256": "6be529e8b3b3d12f7e49db8ba86eac29fddaf2a7a143031b764987e4f1fa06d6",
    "boundCleanKey": "b8aac8e8-4588-4cb9-8b95-5c4abab1c48b:front:f953c973-6870-4a10-9ea2-f408ec5b66ac"
  },
  {
    "id": "e3e5de65-5b64-4a32-8c7c-8a7c84f406a8",
    "printing": "dmr/373",
    "rejectedRendition": "https://cards.scryfall.io/art/front/e/3/e3e5de65-5b64-4a32-8c7c-8a7c84f406a8.webp",
    "rejectedSha256": "198ada37887095f953f3bea75eda778eced746ea85765ca794f517705d8c84b6",
    "boundCleanKey": "4a6e367c-7bc9-44a3-8ede-f2d0651abad3:front:d1227725-fca6-420e-8fb3-75796e1fc411"
  },
  {
    "id": "17188ab9-0fd1-43af-be3b-6e37c55cda9c",
    "printing": "dmr/374",
    "rejectedRendition": "https://cards.scryfall.io/art/front/1/7/17188ab9-0fd1-43af-be3b-6e37c55cda9c.webp",
    "rejectedSha256": "5f96cd3134a6d23ecdc2be636f3e2f40fe94767d0ff30d73a80f35edcd7e1158",
    "boundCleanKey": "d7950018-d744-48a8-81aa-0d8384703f48:front:261da4b7-edd5-42be-8865-d32884f57498"
  },
  {
    "id": "44899568-7aac-47ae-9f7d-b5414f65625b",
    "printing": "dmr/413",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/4/44899568-7aac-47ae-9f7d-b5414f65625b.webp",
    "rejectedSha256": "673d11d95abe27e8c13a22a4f6777e27484acfd71c70d29e178ce9172b5b1f4a",
    "boundCleanKey": null
  },
  {
    "id": "f0e626cc-b01a-4e20-9414-8ba6347041f0",
    "printing": "dmr/423",
    "rejectedRendition": "https://cards.scryfall.io/art/front/f/0/f0e626cc-b01a-4e20-9414-8ba6347041f0.webp",
    "rejectedSha256": "e92dd873dbd141d3376f34f5dbd2e922d71cb358f85096d25fb256860d53ff60",
    "boundCleanKey": null
  },
  {
    "id": "46958867-db3b-416f-afc5-fbf241c29b7d",
    "printing": "dmr/424",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/6/46958867-db3b-416f-afc5-fbf241c29b7d.webp",
    "rejectedSha256": "305aebf473efae098a7b57478c16fabc3e11bf3b8fb973968bed16d7bb7d40c2",
    "boundCleanKey": null
  },
  {
    "id": "09ed98e1-898b-494b-a27d-7c1ab28cd9f1",
    "printing": "dmr/431",
    "rejectedRendition": "https://cards.scryfall.io/art/front/0/9/09ed98e1-898b-494b-a27d-7c1ab28cd9f1.webp",
    "rejectedSha256": "4388a8119b5450cb319d4dc5e839c740ba86fc41e80a1e75fa2cdeaa71f58425",
    "boundCleanKey": null
  },
  {
    "id": "6accaee3-8941-4409-bc1e-46a5b653d411",
    "printing": "dmr/446",
    "rejectedRendition": "https://cards.scryfall.io/art/front/6/a/6accaee3-8941-4409-bc1e-46a5b653d411.webp",
    "rejectedSha256": "a08da797ee9cfeb58987de4164e1a8478218068a557283d8de4086b11f58b4f6",
    "boundCleanKey": null
  },
  {
    "id": "86528590-6ff1-4dfa-adf2-6de05ff7b89c",
    "printing": "khm/286",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/6/86528590-6ff1-4dfa-adf2-6de05ff7b89c.webp",
    "rejectedSha256": "da4260960cc51b2fe4336b66f980ab0017fd0eb37d82c253b8327d3aa6e67a78",
    "boundCleanKey": null
  },
  {
    "id": "feddb683-a8f8-4def-bd3e-6d630c42cd34",
    "printing": "khm/299",
    "rejectedRendition": "https://cards.scryfall.io/art/front/f/e/feddb683-a8f8-4def-bd3e-6d630c42cd34.webp",
    "rejectedSha256": "67d9c0d56b273ba3beacfe7e063e46fb56dc8e715efa28202d2634649890f804",
    "boundCleanKey": null
  },
  {
    "id": "c717b484-4b88-4073-a185-71b6085e7324",
    "printing": "khm/300",
    "rejectedRendition": "https://cards.scryfall.io/art/front/c/7/c717b484-4b88-4073-a185-71b6085e7324.webp",
    "rejectedSha256": "ccbdefcaba9a72e8673921489609912a53a38ca86bcb9da1f1cb49718986a080",
    "boundCleanKey": null
  },
  {
    "id": "4654f703-db16-4221-8ec2-bc6832b4ef83",
    "printing": "khm/301",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/6/4654f703-db16-4221-8ec2-bc6832b4ef83.webp",
    "rejectedSha256": "4ac90a20890ec02d7f8bafba7bc96ca8f9c5e84bde73f41c5620f319a9b266b0",
    "boundCleanKey": null
  },
  {
    "id": "b751cf69-0a02-4cd2-abd4-cdb65ca620a8",
    "printing": "khm/302",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/7/b751cf69-0a02-4cd2-abd4-cdb65ca620a8.webp",
    "rejectedSha256": "3ebc8633d5f00920de313ae78c99cbc8123fe8b3058b5a68b7330648a56b8127",
    "boundCleanKey": null
  },
  {
    "id": "9b660733-6ed4-49a6-ae4c-e9e4f9c851cf",
    "printing": "khm/303",
    "rejectedRendition": "https://cards.scryfall.io/art/front/9/b/9b660733-6ed4-49a6-ae4c-e9e4f9c851cf.webp",
    "rejectedSha256": "5b343fc51c83532ca377fce8bb5a9f1632d5e45ed9f9931d666d1d0d7af2c8af",
    "boundCleanKey": null
  },
  {
    "id": "d2d1b1a2-3861-4fbb-955b-4f3f8fcca9a7",
    "printing": "khm/304",
    "rejectedRendition": "https://cards.scryfall.io/art/front/d/2/d2d1b1a2-3861-4fbb-955b-4f3f8fcca9a7.webp",
    "rejectedSha256": "5caef49c4f38a74d563bae1edd92cee9b22dba2e140ab8eaf1ecaf49db08fae6",
    "boundCleanKey": null
  },
  {
    "id": "9d700064-1fda-4de0-9576-17a3faa5f04c",
    "printing": "khm/305",
    "rejectedRendition": "https://cards.scryfall.io/art/front/9/d/9d700064-1fda-4de0-9576-17a3faa5f04c.webp",
    "rejectedSha256": "b201567da2b9bb69036b5362bfa674ac61f7b743c00228756419a6f368f234fb",
    "boundCleanKey": null
  },
  {
    "id": "ddfef9b6-4c78-49ac-b97c-5ddbbd8be7ef",
    "printing": "khm/306",
    "rejectedRendition": "https://cards.scryfall.io/art/front/d/d/ddfef9b6-4c78-49ac-b97c-5ddbbd8be7ef.webp",
    "rejectedSha256": "251de93bcba5a1d760d54cf76b27c34974d512e3a25d625b99a21437db973484",
    "boundCleanKey": null
  },
  {
    "id": "9ff4efdf-c0bb-443a-a100-2f3850571e91",
    "printing": "khm/307",
    "rejectedRendition": "https://cards.scryfall.io/art/front/9/f/9ff4efdf-c0bb-443a-a100-2f3850571e91.webp",
    "rejectedSha256": "2ea33c8fc95a59f01daa6b1645e526e97a5a05739e1fee065d254dea821a687c",
    "boundCleanKey": null
  },
  {
    "id": "6656a371-639f-4e4b-889f-4ee0bc085030",
    "printing": "khm/309",
    "rejectedRendition": "https://cards.scryfall.io/art/front/6/6/6656a371-639f-4e4b-889f-4ee0bc085030.webp",
    "rejectedSha256": "8fab5ac8f140ad4e5b6321dcff8bc431634df294ed29ed6f05153239a816dc22",
    "boundCleanKey": null
  },
  {
    "id": "29945a0a-5d40-4305-b996-579177c8e8bf",
    "printing": "khm/310",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/9/29945a0a-5d40-4305-b996-579177c8e8bf.webp",
    "rejectedSha256": "fa153ce87460f84bbc1479991c9f33ba0b4b0be1cc42bf58482a3d11cc713b0c",
    "boundCleanKey": null
  },
  {
    "id": "54dccbc0-528c-4e99-a6db-f2373978fe5f",
    "printing": "khm/311",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/4/54dccbc0-528c-4e99-a6db-f2373978fe5f.webp",
    "rejectedSha256": "54db9ea972d175a1a40392fd85d9a823910ebc362c68fc9b467757aa718d328f",
    "boundCleanKey": null
  },
  {
    "id": "ab551f0e-7a9c-4c99-b199-042ab018dd9a",
    "printing": "khm/312",
    "rejectedRendition": "https://cards.scryfall.io/art/front/a/b/ab551f0e-7a9c-4c99-b199-042ab018dd9a.webp",
    "rejectedSha256": "dafc63e7302ff598b9eb9984fa3e6e359cb33b151992c36d668b856bf24b0a3c",
    "boundCleanKey": null
  },
  {
    "id": "5af80f3b-229d-43f8-976e-50bee70b32e7",
    "printing": "khm/313",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/a/5af80f3b-229d-43f8-976e-50bee70b32e7.webp",
    "rejectedSha256": "abc94e6a58f9e0da22d7b571e6d6c9d2a97a1b1e8424d7fd66cf4513fa3e390b",
    "boundCleanKey": null
  },
  {
    "id": "ced8571a-24e1-45be-8698-3314b663940a",
    "printing": "khm/314",
    "rejectedRendition": "https://cards.scryfall.io/art/front/c/e/ced8571a-24e1-45be-8698-3314b663940a.webp",
    "rejectedSha256": "afa2f11672e7a89222b8dc62de8920d01852e10d8dc2248cab727c5b17e1ef93",
    "boundCleanKey": null
  },
  {
    "id": "57a7d7e5-428d-4f42-8f13-9908fc65dcb4",
    "printing": "khm/315",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/7/57a7d7e5-428d-4f42-8f13-9908fc65dcb4.webp",
    "rejectedSha256": "b2e59d6008d404baaeed1dbb4e17541e6c5e59a094990e2c9ae02a5000604808",
    "boundCleanKey": null
  },
  {
    "id": "2bb2319b-e23b-46df-87e6-c256f0cb111e",
    "printing": "khm/316",
    "rejectedRendition": "https://cards.scryfall.io/art/front/2/b/2bb2319b-e23b-46df-87e6-c256f0cb111e.webp",
    "rejectedSha256": "0b34ec2294c35a5441db912b6df593250ed644712bf5a17ad5e20f4fa29ef075",
    "boundCleanKey": null
  },
  {
    "id": "950ecba7-90b1-42bc-a5f4-ab8d9e9607ee",
    "printing": "khm/317",
    "rejectedRendition": "https://cards.scryfall.io/art/front/9/5/950ecba7-90b1-42bc-a5f4-ab8d9e9607ee.webp",
    "rejectedSha256": "9e278d9a1d61d008aad1dc86b337d35299748b8ecf82200f1ed5c673fe121221",
    "boundCleanKey": null
  },
  {
    "id": "aabe2c58-620a-4caa-880f-326676422fe7",
    "printing": "khm/318",
    "rejectedRendition": "https://cards.scryfall.io/art/front/a/a/aabe2c58-620a-4caa-880f-326676422fe7.webp",
    "rejectedSha256": "998a814732e25d6238ff2e3f30f063db9c3a858e471fd29717bb9ed4fc361bff",
    "boundCleanKey": null
  },
  {
    "id": "08eb31f3-7686-4d6b-a0e4-5d6ece6fba82",
    "printing": "khm/319",
    "rejectedRendition": "https://cards.scryfall.io/art/front/0/8/08eb31f3-7686-4d6b-a0e4-5d6ece6fba82.webp",
    "rejectedSha256": "c87db999997cb770244aec8e703e2b0266342374b45e2011af7fb3538197c299",
    "boundCleanKey": null
  },
  {
    "id": "f6db03ef-db89-43c4-89b4-d48e0620e101",
    "printing": "khm/320",
    "rejectedRendition": "https://cards.scryfall.io/art/front/f/6/f6db03ef-db89-43c4-89b4-d48e0620e101.webp",
    "rejectedSha256": "50e650fb173876d160507b784357b2e547c5f94c570838b9267ed4057f227fae",
    "boundCleanKey": null
  },
  {
    "id": "edac3fd7-8124-4614-ae50-651608d45adb",
    "printing": "khm/321",
    "rejectedRendition": "https://cards.scryfall.io/art/front/e/d/edac3fd7-8124-4614-ae50-651608d45adb.webp",
    "rejectedSha256": "53dfc9953e678f210de206efe1e2f97955104cd752d66b1aa00da3fe96325ca4",
    "boundCleanKey": null
  },
  {
    "id": "9ec8cdd5-e55b-40e0-a61e-f28890f5628d",
    "printing": "khm/322",
    "rejectedRendition": "https://cards.scryfall.io/art/front/9/e/9ec8cdd5-e55b-40e0-a61e-f28890f5628d.webp",
    "rejectedSha256": "c75b5c74c254576d59dce77f5720328af3fc76f065ee410e21835a50ea95669e",
    "boundCleanKey": null
  },
  {
    "id": "8fc37772-7052-46a9-a34e-f982331595a3",
    "printing": "khm/323",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/f/8fc37772-7052-46a9-a34e-f982331595a3.webp",
    "rejectedSha256": "4e5e9352e273b8475475ed9540aecf57ea47ae094d2962a54c185c50ef82ae52",
    "boundCleanKey": null
  },
  {
    "id": "bfc779ac-a418-4cd0-aa73-8d0d91d51f1c",
    "printing": "khm/324",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/f/bfc779ac-a418-4cd0-aa73-8d0d91d51f1c.webp",
    "rejectedSha256": "b09f1fe4378d8e2d03af8a140fb757b40ca7a37ec58287b589ccb3c5367dc3e4",
    "boundCleanKey": null
  },
  {
    "id": "37533179-8e58-40bc-af16-0d2c58b773ba",
    "printing": "khm/325",
    "rejectedRendition": "https://cards.scryfall.io/art/front/3/7/37533179-8e58-40bc-af16-0d2c58b773ba.webp",
    "rejectedSha256": "d182b2e3232935f709df52405bce28447384c29444780745c136dfcc49bd1f21",
    "boundCleanKey": null
  },
  {
    "id": "876ad1df-e926-4d89-aad7-499a37b27f4c",
    "printing": "khm/326",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/7/876ad1df-e926-4d89-aad7-499a37b27f4c.webp",
    "rejectedSha256": "7a4282260f3544ce9210c59d2a51c091fcea860715bae50e1781f7c1b3560d73",
    "boundCleanKey": null
  },
  {
    "id": "b8832509-497d-4253-bbb1-92adfb69368f",
    "printing": "khm/327",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/8/b8832509-497d-4253-bbb1-92adfb69368f.webp",
    "rejectedSha256": "96def95d1fc85886ac5ea7ada0f422ccd4a167ff8eb572d469f95a5703d4b96b",
    "boundCleanKey": null
  },
  {
    "id": "46ecbec4-0f29-4795-a16c-15e7ca55af4f",
    "printing": "khm/329",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/6/46ecbec4-0f29-4795-a16c-15e7ca55af4f.webp",
    "rejectedSha256": "3783cdc53e7af092623fccc210c4a8c28c18bf7d51ca0ebf4609dfdf47a5ec1b",
    "boundCleanKey": null
  },
  {
    "id": "45b31046-d84d-4afa-a207-bb6cccac4339",
    "printing": "khm/330",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/5/45b31046-d84d-4afa-a207-bb6cccac4339.webp",
    "rejectedSha256": "7324dcbaa78281b7307bd8361c91fb70a8a504252a65bab6974e0b96889838b9",
    "boundCleanKey": null
  },
  {
    "id": "5ec553af-5254-4812-bb68-cd6d853f693a",
    "printing": "khm/331",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/e/5ec553af-5254-4812-bb68-cd6d853f693a.webp",
    "rejectedSha256": "2550440ad937ebfc6f4b33a8704b1a8dafbde54cbb74d20b885fc0e0ef8e48df",
    "boundCleanKey": null
  },
  {
    "id": "ebd1fc45-531e-4e0c-9e1b-c665447e88ef",
    "printing": "khm/332",
    "rejectedRendition": "https://cards.scryfall.io/art/front/e/b/ebd1fc45-531e-4e0c-9e1b-c665447e88ef.webp",
    "rejectedSha256": "9b76e26e1a9fac17af32483d14a0f133382e42e62aa3f85fc9b1d245f1ee9574",
    "boundCleanKey": null
  },
  {
    "id": "d6a6cfc8-32c0-4f73-a36e-b45f6b71d6d0",
    "printing": "m3c/9",
    "rejectedRendition": "https://cards.scryfall.io/art/front/d/6/d6a6cfc8-32c0-4f73-a36e-b45f6b71d6d0.webp",
    "rejectedSha256": "1ab17fa6074bc4c4e264ecaaebeae4229ba3486579c23e050b0414a59887b1df",
    "boundCleanKey": null
  },
  {
    "id": "57ac4344-937d-4861-99e1-db8ff3fd2e4d",
    "printing": "m3c/10",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/7/57ac4344-937d-4861-99e1-db8ff3fd2e4d.webp",
    "rejectedSha256": "763f3f7859b6e97fe5662fd7e01f74b04e8f502d0b59375bfa401bc3bc16aebf",
    "boundCleanKey": null
  },
  {
    "id": "7df31ed9-7375-48d3-a344-1b20d1d5037c",
    "printing": "m3c/11",
    "rejectedRendition": "https://cards.scryfall.io/art/front/7/d/7df31ed9-7375-48d3-a344-1b20d1d5037c.webp",
    "rejectedSha256": "220d12d65783e44c983b9067109fc979789c95dfb3e26a9f9bc73b6ae0a9eea4",
    "boundCleanKey": null
  },
  {
    "id": "fefadcd8-cdf7-4080-bc34-5ce8f02c383e",
    "printing": "m3c/12",
    "rejectedRendition": "https://cards.scryfall.io/art/front/f/e/fefadcd8-cdf7-4080-bc34-5ce8f02c383e.webp",
    "rejectedSha256": "5dc43dae303a19f72bdbfa653fa58aaca7c008a8d6e8316a9d96430ff0a06776",
    "boundCleanKey": null
  },
  {
    "id": "949ce545-4d5b-4329-a44e-5486fd3bebe6",
    "printing": "m3c/13",
    "rejectedRendition": "https://cards.scryfall.io/art/front/9/4/949ce545-4d5b-4329-a44e-5486fd3bebe6.webp",
    "rejectedSha256": "c3ca3136bc64ac93af64face9a10aec62e59027ab95c2bf422579c3f1c9394f4",
    "boundCleanKey": null
  },
  {
    "id": "c5c9b663-135a-4bd7-81d9-fa6a5331ef57",
    "printing": "m3c/14",
    "rejectedRendition": "https://cards.scryfall.io/art/front/c/5/c5c9b663-135a-4bd7-81d9-fa6a5331ef57.webp",
    "rejectedSha256": "7ef32f777c5c104afcf6d669a5fcf500e06e7e4624664680012b799617fb1254",
    "boundCleanKey": null
  },
  {
    "id": "0be45f11-e89b-4f21-9166-e67929f87636",
    "printing": "m3c/15",
    "rejectedRendition": "https://cards.scryfall.io/art/front/0/b/0be45f11-e89b-4f21-9166-e67929f87636.webp",
    "rejectedSha256": "0ab1b2a4c51ac382edf87595e0cfa774648e020821535dbb91816436cd81efe4",
    "boundCleanKey": null
  },
  {
    "id": "5edd2be5-7923-4488-9e27-c366873b2322",
    "printing": "m3c/16",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/e/5edd2be5-7923-4488-9e27-c366873b2322.webp",
    "rejectedSha256": "f47c8243ed64fac0a20e74c1112772fa66389ad8ec44e66421f12a29ca20f2be",
    "boundCleanKey": null
  },
  {
    "id": "808a3770-057a-4985-ba5c-870d7b1cd527",
    "printing": "mh2/306",
    "rejectedRendition": "https://cards.scryfall.io/art/front/8/0/808a3770-057a-4985-ba5c-870d7b1cd527.webp",
    "rejectedSha256": "65917b8ac6f6521cde111ca0b4df8d2e8fc32eb576680c587b42785a647e903e",
    "boundCleanKey": null
  },
  {
    "id": "f5c38dc8-574b-4e53-9b60-8fbb64a29175",
    "printing": "mh2/312",
    "rejectedRendition": "https://cards.scryfall.io/art/front/f/5/f5c38dc8-574b-4e53-9b60-8fbb64a29175.webp",
    "rejectedSha256": "00036733fe3dc13df6d16a869242ebed2c96e0fe3d9be2b99923f3627d48a9fb",
    "boundCleanKey": null
  },
  {
    "id": "b3e685f9-cc0f-4dc6-98dc-4727944de445",
    "printing": "mh2/315",
    "rejectedRendition": "https://cards.scryfall.io/art/front/b/3/b3e685f9-cc0f-4dc6-98dc-4727944de445.webp",
    "rejectedSha256": "cb0b107f23d13a9ffb08e91fd17539b6d57bc1111934f01a808d9be3bd158d33",
    "boundCleanKey": null
  },
  {
    "id": "57b819b7-c193-446d-b7cf-75a09e1d58a4",
    "printing": "mh2/316",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/7/57b819b7-c193-446d-b7cf-75a09e1d58a4.webp",
    "rejectedSha256": "07c85e5cd5bed0842de570fc5459b5e6f9ae9aa4b8f4c1bd5b40678ad310e66c",
    "boundCleanKey": null
  },
  {
    "id": "9abf3165-6260-4dcf-8f06-6e808bff0289",
    "printing": "mh2/318",
    "rejectedRendition": "https://cards.scryfall.io/art/front/9/a/9abf3165-6260-4dcf-8f06-6e808bff0289.webp",
    "rejectedSha256": "39659b7852eeb0970bc856a2c06a2a2a988d0658447a84e77e5dd5e500bc8563",
    "boundCleanKey": null
  },
  {
    "id": "58fb9fd5-359e-4da2-8d91-80ef50a8e390",
    "printing": "mh2/319",
    "rejectedRendition": "https://cards.scryfall.io/art/front/5/8/58fb9fd5-359e-4da2-8d91-80ef50a8e390.webp",
    "rejectedSha256": "36251e59f130ff42adff2a7df4b83e989c9ab8a9d4ae194cedd9489a9a9349d5",
    "boundCleanKey": null
  },
  {
    "id": "6c627c68-c4a9-4579-85f1-6a1a5e6f6fce",
    "printing": "mh2/368",
    "rejectedRendition": "https://cards.scryfall.io/art/front/6/c/6c627c68-c4a9-4579-85f1-6a1a5e6f6fce.webp",
    "rejectedSha256": "22f05850a9f69c81ca089460f07a0599ce61fd327d2905f8f946f8559cdb8daa",
    "boundCleanKey": null
  },
  {
    "id": "3981fc94-efb5-4256-8adb-4538515a085c",
    "printing": "neo/378",
    "rejectedRendition": "https://cards.scryfall.io/art/front/3/9/3981fc94-efb5-4256-8adb-4538515a085c.webp",
    "rejectedSha256": "ceeaa76a3b5a4fe603f04e236c14c67173393a61748cd6fc5a0601a67fed22bb",
    "boundCleanKey": null
  },
  {
    "id": "4457ff96-a65d-4e9f-bb99-ac5226446263",
    "printing": "vow/293",
    "rejectedRendition": "https://cards.scryfall.io/art/front/4/4/4457ff96-a65d-4e9f-bb99-ac5226446263.webp",
    "rejectedSha256": "e13550fb7c0b18b104ba8a665a6463dce35eb2713b70ab785f053a2b9d482a3f",
    "boundCleanKey": null
  }
];
test("34 reconciled exact original-Magic source records grant only 87 exact or identical printing bindings",()=>{
  const rows=registry.reviewedAssets.filter(r=>r.scope==="documented-first-party-gatherer-cover"&&Object.hasOwn(sets,r.printing.split("/")[0]));
  assert.equal(rows.length,34);
  const count={}, keys=new Set();
  for(const r of rows){
    const set=r.printing.split("/")[0]; count[set]=(count[set]||0)+1;
    const key=r.oracleId+":front:"+r.illustrationId;
    assert(!keys.has(key));keys.add(key);
    assert.equal(r.clean,true);
    assert.equal(r.credit,"Art by "+r.artist);
    assert.equal(r.copyright,"© Wizards of the Coast LLC");
    assert.equal(r.sourceRecordUrl,"https://api.scryfall.com/cards/"+r.printing);
    assert.equal(r.publisherAssetUrl,"https://gatherer-static.wizards.com/Cards/medium/"+r.publisherResourceId+".webp");
    assert(r.publisherVisualNcc>=.82&&r.publisherVisualNcc<=1);
    assert.equal(catalog.printings[r.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{oracleId:r.oracleId,face:"front",illustrationId:r.illustrationId,url:r.sourceUrl,artist:r.artist,credit:r.credit,sha256:r.sha256});
  }
  assert.deepEqual(count,sets);
  assert.equal(Object.values(catalog.printings).filter(k=>keys.has(k)).length,87);
  const canonical=rows.map(r=>["printing", "sourcePrintId", "oracleId", "illustrationId", "artist", "sha256", "publisherAssetSha256", "publisherMultiverseId", "publisherResourceId", "publisherEvidenceUrl", "publisherAssetUrl"].map(f=>r[f]));
  assert.equal(crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex"),"9553d5d6696899f7e81c291afa08636881a8f4bd9a0dc85805ec3b8ca69df3e0");
});
test("65 printed-frame renditions are never used as artwork; ten independently clean exact aliases remain permitted",()=>{
  assert.equal(frameReceipts.length,65);
  assert.equal(frameReceipts.filter(r=>r.boundCleanKey).length,10);
  for(const r of frameReceipts){
    assert(!registry.reviewedAssets.some(x=>x.sourceUrl===r.rejectedRendition||x.sha256===r.rejectedSha256));
    if(r.boundCleanKey){
      assert.equal(catalog.printings[r.id],r.boundCleanKey);
      const source=catalog.assets[r.boundCleanKey];
      assert(source&&source.sha256!==r.rejectedSha256&&source.url!==r.rejectedRendition);
    }else assert.equal(catalog.printings[r.id],undefined);
  }
});
