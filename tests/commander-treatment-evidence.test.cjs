const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
// Independently compared canonical/stamped selected art to the pinned ordinary source.
// All 30 exact crops show a different gold treatment despite shared illustration IDs.
const corrected=[
  {
    "printingId": "932d4e0c-2653-4353-8e70-b7cf0f6808ed",
    "printing": "dft/427",
    "assetKey": "d8e1e9ba-708c-4f54-abc3-817004a2f2ac:front:43497431-62db-4850-b357-97c04580a745",
    "sourcePrintId": "991270fa-a391-4c2e-bd9a-19151386fb67",
    "sourceSha256": "60b844a50395a3529bc566382e06b39c9c18dd1d1ad95e3309eba1ea4e7378f0",
    "selectedArtSha256": "56e82b307211b5653934baa2fd0c65799c964c0fa1e5b7c004d476c59fabe0cb",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/9/3/932d4e0c-2653-4353-8e70-b7cf0f6808ed.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "1f73b484-1503-4899-8b6a-076e8b087810",
    "printing": "dft/434",
    "assetKey": "a3023de2-61e7-4f46-aa4a-09d08ee7d939:front:b2d3dc44-9648-4227-b139-f7135f052880",
    "sourcePrintId": "8af1dddf-6c95-448b-acc8-df5a99202e9a",
    "sourceSha256": "040729648510aaf857ca0313d6496fca8aaf6df8656633380a4c6e66ce70d87b",
    "selectedArtSha256": "51f6b90fb14b6c3085ba9cf436d272d288244ebcb9c9dbc3b3fb16ed05189c7c",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/1/f/1f73b484-1503-4899-8b6a-076e8b087810.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "40d45912-7b8d-416e-893b-1d103492a5a1",
    "printing": "dft/437",
    "assetKey": "aaafcd69-6295-4d79-8e67-98df0c9bae88:front:c6837485-7f70-43bf-8dc5-baafbab659ec",
    "sourcePrintId": "76423446-d62f-4cc5-a23a-3175be88bd73",
    "sourceSha256": "869a95119e7e54c0cbde6b3e06605430d41b3ab92ae142fd598d8d61b5a09e4a",
    "selectedArtSha256": "cfa47c653dd52971732d355697a9277cdd84f68dc54c0859b742b27a5a126163",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/4/0/40d45912-7b8d-416e-893b-1d103492a5a1.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "7642f9db-3eee-471d-ada6-60e990ec3fab",
    "printing": "dft/443",
    "assetKey": "6454c457-a278-431a-9e8d-bfd1a966bdde:front:28cf55b5-3ce4-4b1e-80e3-7f1a1e536032",
    "sourcePrintId": "893254c7-64cc-4cb9-b79f-2c41a8935ea0",
    "sourceSha256": "b5cabe51816358a4b8d7a05bffd413df2f1a030516f37248292e86ab74673c58",
    "selectedArtSha256": "bac49e2a932e8ed5425dc73ccef028801ba41f6ea99d9235f452fdb2236a8b62",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/7/6/7642f9db-3eee-471d-ada6-60e990ec3fab.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "21ed5dd3-e67b-4425-bb98-6b07db1e9d1f",
    "printing": "dft/450",
    "assetKey": "e16f79c1-ffbb-4893-b62a-d4e9d15e2b16:front:91ad605c-a582-4201-8214-a8d1cd97422e",
    "sourcePrintId": "d79ca40a-e5c0-4956-8df0-ecbd2a25656f",
    "sourceSha256": "a719b0e08472e61680b5ff3cd9a4e2a11730b39cf625255091bf13911967b08c",
    "selectedArtSha256": "1d92d7e03c96b85e7418853b8c44f029f282e7d212bef35c856bb125b0873a8e",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/2/1/21ed5dd3-e67b-4425-bb98-6b07db1e9d1f.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "a901a616-b8bb-4e10-9886-ee9c6fdc6435",
    "printing": "dft/451",
    "assetKey": "3ef03540-b538-466d-aa3c-da6750117ba4:front:3828612c-03f6-4bdb-88fd-03a0126825b3",
    "sourcePrintId": "9cbb7b4e-bd32-44a0-9396-16738c5e4381",
    "sourceSha256": "ca058e184eec63c0ea040e66cd30917ef50c92961f6514de9756facf30694e5b",
    "selectedArtSha256": "892fb11e1e8468ab0cf6bf7b5fed833f9f59a98dd6b8656ed8f0d2ed39a8281f",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/a/9/a901a616-b8bb-4e10-9886-ee9c6fdc6435.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "da8a7c1f-9d05-4a4c-bdf2-cd9ee7ed18a5",
    "printing": "dft/453",
    "assetKey": "c9fb22b4-dc22-4291-91f2-89c07cee7569:front:ca311196-f5c9-4181-9707-affe6858f756",
    "sourcePrintId": "62242a80-0444-4a0e-a868-97eabcc77648",
    "sourceSha256": "932001e067cd8639a8e87fd97e444001664d50b7d13bef3c5b297d94b3a0e0d0",
    "selectedArtSha256": "31db7e747c6cf578744c014ed6d0c4bfd73b05cd6113a49e1359a2c15644dc38",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/d/a/da8a7c1f-9d05-4a4c-bdf2-cd9ee7ed18a5.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "0a17ef59-177c-4c39-8cbb-efa8ab7ac24a",
    "printing": "dft/458",
    "assetKey": "0eb1d539-6301-46b0-903e-487eda34253f:front:f6a68c2a-26ea-4df0-8463-623eecdf356d",
    "sourcePrintId": "be626e2f-1075-4497-bd5b-bd805777afd3",
    "sourceSha256": "682a82dc51f3ae3d16736ab6fcb7bb77cc62f2c5f5f5417b57f22125f58737f3",
    "selectedArtSha256": "5f4a7fa924c846b840ac654c24c334f287ff67a271721274a70a22aca545a5b5",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/0/a/0a17ef59-177c-4c39-8cbb-efa8ab7ac24a.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "05bbbcb2-822f-4729-872b-20638e7ad155",
    "printing": "dft/462",
    "assetKey": "6c5d8599-75ca-4479-a02b-1b257b7aea57:front:cdd106c4-df50-4478-8b3d-018034fb9a48",
    "sourcePrintId": "e2f66043-0872-4334-a91f-0e9bbbdddf66",
    "sourceSha256": "68f81012fa8214d9688d993aeacb89322594726c2909165a8a96b0df76559744",
    "selectedArtSha256": "191ba3eac2014537d3a34caa4b9628d2068cd6d40ebc2beb863b04df79843294",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/0/5/05bbbcb2-822f-4729-872b-20638e7ad155.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "6d6eae8b-73de-4d79-bbe5-2921db1987b2",
    "printing": "dft/469",
    "assetKey": "b01649b8-b0b5-4cf6-aea7-291f3407859e:front:3ed20820-0125-4adb-8b1d-6f451309613c",
    "sourcePrintId": "ee5f504c-33fc-4a91-b69b-8ef555987c79",
    "sourceSha256": "2be0ca20eb23db162b94c8552fbe60372b03fea20bd07b3fe7509d8952774a59",
    "selectedArtSha256": "fbe157f175c3d28a8522337e003d6c6b126c319e63c23c6ae591c87815c0edcb",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/6/d/6d6eae8b-73de-4d79-bbe5-2921db1987b2.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "71074080-d83d-4b4a-b385-f918186530b4",
    "printing": "dft/473",
    "assetKey": "405c4a7b-dbb3-48a1-9205-7dbe6e2ad363:front:431eea63-ee50-46cb-985a-762d5216b7a1",
    "sourcePrintId": "fbdaa29b-85ff-4a06-b27e-fcdbdfd4a3fe",
    "sourceSha256": "01aa9c9c591515e3e8688315bb855c986ea6b1a4c6e3b16a099b6b659327992e",
    "selectedArtSha256": "80c4ae61a1e28da676a356e5f4a1988d653d1af0689901d25ad5ee08e69da364",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/7/1/71074080-d83d-4b4a-b385-f918186530b4.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "db48629b-dc1b-4609-aea2-e4833f66d894",
    "printing": "dft/475",
    "assetKey": "46c99d67-8307-4af0-afd0-377714806614:front:4290bbd2-2006-4eea-ba05-fbb386b5c623",
    "sourcePrintId": "0957c90f-e10d-40f8-a4be-9e9ef623dd43",
    "sourceSha256": "b635e993d8f70378b3976c33a77f52561435dacc5e63e80d8c600949808dfeb6",
    "selectedArtSha256": "5d5597198aa3452908bcc4e18565c381f53411fc40372e0b2d99fd5e927c812d",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/d/b/db48629b-dc1b-4609-aea2-e4833f66d894.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "61bc2ca6-427f-4f07-88b0-cf57a1fe74ab",
    "printing": "dft/476",
    "assetKey": "a9d60d80-bcef-45e0-8ded-d70bd3c2780f:front:060cff92-34b8-4bb3-97f2-6e4130b20244",
    "sourcePrintId": "1256d22d-a2a9-41fb-b669-0661ba230bc7",
    "sourceSha256": "dc0439d5bfc503d562be8794d5be6182d9c826dc53769ca1e92f11d2a1db91b4",
    "selectedArtSha256": "7c9e58c8c188b41bbe872dc7fe183e1fb5e01eb8bc9e71d777fc732860de0ca1",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/6/1/61bc2ca6-427f-4f07-88b0-cf57a1fe74ab.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "3655e0a5-af3e-4720-b4cf-c93ae9c10cac",
    "printing": "dft/480",
    "assetKey": "8b9734c1-7185-40f6-8582-9f87109e3a09:front:e0e9f49e-9a91-41ee-adce-50b2ad083bed",
    "sourcePrintId": "f523e96d-9df1-4854-accb-9876aef787e5",
    "sourceSha256": "5f50627789361988f39bc96e99c8715bf117b9101266eac6cd43295f3ce11e7e",
    "selectedArtSha256": "f9c9b50cffd74e6338bedf51cc656841c45abdd626bed7279f6c0da1d01e84c8",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/3/6/3655e0a5-af3e-4720-b4cf-c93ae9c10cac.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "9a86678f-e4b4-4c40-9a99-83029fd97730",
    "printing": "dft/482",
    "assetKey": "de41ad94-b9d7-4c2b-bfa6-394d18737228:front:e52c6ac3-7bf7-40d2-9d65-f4c9b3358561",
    "sourcePrintId": "cffae8d0-7b4e-42ed-8124-24a86b38f490",
    "sourceSha256": "9a886fdb940b6b53ffc369b275ee0113a26889c7b5acbe2ed3ef5a3c7fb7a143",
    "selectedArtSha256": "651b45ae5110c604d62d9d55435cd5d031763ed03cf2c5e20c926cbd7a69d978",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/9/a/9a86678f-e4b4-4c40-9a99-83029fd97730.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "46164400-0557-4c99-83d5-194dc814b46a",
    "printing": "dft/483",
    "assetKey": "45682055-d02a-450c-a41d-aa67162ff015:front:6a357f7d-ede1-47c2-8701-fb7d0928ac41",
    "sourcePrintId": "36bcd476-a236-4434-b191-5c8b6fa7be7b",
    "sourceSha256": "f27a619acc8764acf873cc27ad814d380895a542917b13184ff6cbb75f832071",
    "selectedArtSha256": "de739cce886bcab23282f796c7890ff0d4932af391a58e042e1291eedbe59549",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/4/6/46164400-0557-4c99-83d5-194dc814b46a.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "542fe4ca-d3d8-469c-b5cb-4d0824ba514b",
    "printing": "dft/484",
    "assetKey": "68c7e459-0932-4644-a3c0-9a1eae1db7a3:front:9b91b41b-e4d4-4080-8876-8dcb33fa2213",
    "sourcePrintId": "33c59c04-4c0b-4a60-826e-3a7757d0b2a2",
    "sourceSha256": "1b0da08001d5c2bcb977ebc1e7399bd4e3a49ae1985ec1b73a76280028c10d84",
    "selectedArtSha256": "7679432ec9c3044127724dfa615b1432fd6b6b05c49a62dfcdb32cdaecb6c377",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/5/4/542fe4ca-d3d8-469c-b5cb-4d0824ba514b.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "ec057f26-8d14-463b-84ce-cce82b95b08e",
    "printing": "dft/485",
    "assetKey": "b20d74a4-0e08-4779-972a-499f1a2be15a:front:e54f5805-c80b-4087-af33-d42e94c85988",
    "sourcePrintId": "f434b103-490f-424e-a0a1-efb1b931c8e6",
    "sourceSha256": "0efda14c29e3803d78c4b8c53fb388dc53a6095c1334fb4b6292f52f33efe575",
    "selectedArtSha256": "8a975f24ed8d408a94d5049a953d9a74208aa0911fe6948f203b283876a8d8b8",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/e/c/ec057f26-8d14-463b-84ce-cce82b95b08e.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "2976e7e4-c53f-47d5-9890-cd30acad4f68",
    "printing": "dft/486",
    "assetKey": "2b8c2882-dbca-466a-a0af-dd1d65edfe7c:front:c853cf43-3365-4647-adfe-bdfdbf1d9251",
    "sourcePrintId": "34e4c342-dc22-4e9c-81fc-a691ae9e21c1",
    "sourceSha256": "666be87e96c56424417fb20763dda63929f0802dcb972eded6e908da76e458fe",
    "selectedArtSha256": "944f742df91c5ab7d191f2232f5ae4eb99b77f41991792c279be2d377cc445f4",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/2/9/2976e7e4-c53f-47d5-9890-cd30acad4f68.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "63ea12cb-c927-44f4-b304-f24919b1104e",
    "printing": "dft/489",
    "assetKey": "582c7e54-d64c-4ffb-ae5f-d2752b3ed10b:front:40ba30d4-7bb8-4545-b0b8-74fa042c1ce9",
    "sourcePrintId": "5fba3820-32ba-47e9-9fa8-f985ff471b3f",
    "sourceSha256": "5824b2423142b034826955d8949e2ae6c69f6e96da31e3acf916612d36b874ad",
    "selectedArtSha256": "85f464d06f761accfa61fe52d299288890eb0cc06499a709b843c682759ee455",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/6/3/63ea12cb-c927-44f4-b304-f24919b1104e.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "36581aa3-8970-40cc-bd1c-e78787ebe441",
    "printing": "dft/491",
    "assetKey": "07e15387-f346-4fa0-b556-d1c52d4acc07:front:ee552b78-3f53-456b-9ccb-5099b833609c",
    "sourcePrintId": "2ef555b1-666d-4386-8983-0e88f9b6cdec",
    "sourceSha256": "8a13b14e37a15ca7174fda9d9f58ab3ecebb2ada366929254e4d6170d64ec6c0",
    "selectedArtSha256": "7ada621c622db97a122231a63c7be3a5f3625f778dbd17fa938241875c2c707a",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/3/6/36581aa3-8970-40cc-bd1c-e78787ebe441.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "c1bd0f7d-1686-42ae-9bea-66b96309f322",
    "printing": "dft/492",
    "assetKey": "ee89c719-5ae8-4316-bfd0-cfe3684b5859:front:8c5e3b12-252a-4b48-baaa-1c6c799e31a5",
    "sourcePrintId": "8efd8222-5c37-46d8-a2ec-1d7aae25320b",
    "sourceSha256": "6599fc2f37773a211eda38bc574ed145c0357cb71152660d268c003b674f7009",
    "selectedArtSha256": "cd110c672db9d75bd53a7dc503a88b19d476ac7729117d807a78aaba57feb28f",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/c/1/c1bd0f7d-1686-42ae-9bea-66b96309f322.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "321d595f-7efe-4004-9bbc-390b5a6eb734",
    "printing": "dft/493",
    "assetKey": "3b9bc41a-a43f-4be7-9452-f61f5ad5b482:front:35a57a59-919d-41a9-ae01-209e3fa2b141",
    "sourcePrintId": "eb523c06-6f3e-4e19-b777-19aefc4a4e02",
    "sourceSha256": "b1433544c6dc6b12e97f2ffb391bb580e81b8ac3f2403dd07b63b67a08dea5e1",
    "selectedArtSha256": "0f2e4a839520028e43a7e3c1cc88adc0ffeafe7a4bae3600bb5e731acdb517d1",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/3/2/321d595f-7efe-4004-9bbc-390b5a6eb734.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "5f93e48d-4681-4354-aa85-493a48287233",
    "printing": "dft/494",
    "assetKey": "343833c1-19fd-4e8f-b82e-0f20903caaff:front:0dba5bde-c441-45e7-93a4-aa0d9baedace",
    "sourcePrintId": "02d46d0e-3161-45b5-a49e-5cd592c67ddd",
    "sourceSha256": "7bf866b2f70cef91da355f328fcbd924d3e9b5bdd02e54b9487617a0d1ac4d66",
    "selectedArtSha256": "2dbbac09a4bb2aa64d7e0f18fb8e66efcfde9e1fb761c46bdcc91fa79299cc11",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/5/f/5f93e48d-4681-4354-aa85-493a48287233.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "f10ee92a-85cc-48cb-b0b5-8e5185781fb2",
    "printing": "dft/495",
    "assetKey": "fb82cd81-0e71-43ab-88f9-b1fa158f5138:front:3f47b8e0-4aaf-42ed-a441-6d2cb802d772",
    "sourcePrintId": "31944ea5-045d-481d-9aff-3c7ed663813a",
    "sourceSha256": "3af56c86e8877dd1f7cb2a3bb63de5adb9a81ffa618dce28dcc0f79d844003a8",
    "selectedArtSha256": "0eb380c83f9826c17fe660ef365900d2e92f4555ac2e3a8b285cfd6ddd156f39",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/f/1/f10ee92a-85cc-48cb-b0b5-8e5185781fb2.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "58d4d35a-1f7e-4c5e-a999-09ad42f8b4e2",
    "printing": "dft/519",
    "assetKey": "a3023de2-61e7-4f46-aa4a-09d08ee7d939:front:f74c60c9-79c4-4f5e-a6b7-22d860d87358",
    "sourcePrintId": "f142d6c1-90f6-49d6-861e-36e9a6fac958",
    "sourceSha256": "9e386593226d6ba69e077c41f0dc4b5bcf1f4bb6626f454b154251cae3a8f303",
    "selectedArtSha256": "db8f0df7a08fe68b255a41f1c2d5adf2adb4d6c1629e1ce6b27d1b84e2dcca0a",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/5/8/58d4d35a-1f7e-4c5e-a999-09ad42f8b4e2.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "36bd51bd-e451-4f1d-af19-bb777ec1a85c",
    "printing": "dft/538",
    "assetKey": "c9fb22b4-dc22-4291-91f2-89c07cee7569:front:6f6f7616-22e9-4f8c-bca6-2bdf1af15a25",
    "sourcePrintId": "6c4045e7-6d2c-4ef9-922e-3681fa820c4b",
    "sourceSha256": "8adb131161c8182f3a293c8220656c704ff3cade1b06a9697f4dcfdd7306f8d8",
    "selectedArtSha256": "e84509054d57585e6e9794bd7416e5716acf62a1df746ab69009744c3af39c23",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/3/6/36bd51bd-e451-4f1d-af19-bb777ec1a85c.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "c5e0ead2-933a-41ad-b1c3-0aa79cc41e93",
    "printing": "dft/546",
    "assetKey": "6c5d8599-75ca-4479-a02b-1b257b7aea57:front:d164baec-e2df-4a8c-afaf-28c26f6278ff",
    "sourcePrintId": "e5e6cbde-ce5b-4c25-9a27-715fe7abe4e4",
    "sourceSha256": "9cbd17daeed11ee3be89680fcff542ad88753a90e5d8b0722e2e8797e011f85a",
    "selectedArtSha256": "9fc8fb54db433008f9982ed54060be933a0432f5a4aa08174c23274b54355244",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/c/5/c5e0ead2-933a-41ad-b1c3-0aa79cc41e93.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "1688041b-a654-493e-bfac-247fdca68b22",
    "printing": "dft/549",
    "assetKey": "de41ad94-b9d7-4c2b-bfa6-394d18737228:front:6a03f6e0-08fd-4115-82a3-9beb2f123fde",
    "sourcePrintId": "3c8a81bf-f63c-40ca-a4da-db68df3f3e1a",
    "sourceSha256": "d6d97fc878a142df6e3179ef8d9def85b919ba850d680f4ff87c3b737de2a016",
    "selectedArtSha256": "7d31257529896b99024e53526e96da9a5d7c9cf72b575debc98304ea1c4bc946",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/1/6/1688041b-a654-493e-bfac-247fdca68b22.webp",
    "reason": "firstplacefoil-color-treatment"
  },
  {
    "printingId": "fb5f9907-e187-4c01-964c-24b3d27948b5",
    "printing": "dft/553",
    "assetKey": "07e15387-f346-4fa0-b556-d1c52d4acc07:front:41de959b-9e6a-48c3-94a8-88389e103c9a",
    "sourcePrintId": "43655ecc-af27-494f-bee7-a5542cae9b54",
    "sourceSha256": "b3ce2e7a5021d79843c4578aeae99607af7eb5aafd96b0ac2340b7a891d6575a",
    "selectedArtSha256": "090e647095827015cff0190f3e5faba9f2bcced0535b56c54fca3b7bc7d9e723",
    "selectedArtUrl": "https://cards.scryfall.io/art/front/f/b/fb5f9907-e187-4c01-964c-24b3d27948b5.webp",
    "reason": "firstplacefoil-color-treatment"
  }
];
const specialGuests={
  "cfcb3051-161f-42f8-bfec-db03b349ff00": "spg/2",
  "9e4fefce-bb3c-4eca-a182-a9d62f21d249": "spg/6",
  "a4e9002d-782c-460e-8f0c-4763fffc9e3e": "spg/7",
  "f16c4abb-917a-4bd5-b0bc-b700611cd5b9": "spg/11",
  "7ce0935c-03f7-4f8d-9141-ef612438414f": "spg/13",
  "a135d779-d223-4274-8d7f-d7b12842d93b": "spg/14",
  "95890c4e-c661-4aae-8463-d1377d9cbcaf": "spg/15",
  "78b14ae1-fc8b-43df-b6a2-e9f8edc0b8dd": "spg/16",
  "0153d1ad-c8ee-42ff-a059-b763c2cfb7be": "spg/60",
  "2624efae-9d40-4123-9c10-00f566545fe0": "spg/93",
  "23fe1f78-2bd5-49a4-977d-c0f062a48a6b": "spg/103",
  "9f1ae7a8-cb6a-4877-810a-f51a3951e7c3": "spg/128",
  "5a052dd2-6b5e-4f50-b481-7eee3d63a221": "spg/156",
  "bb2c1b81-36a5-4b4a-b561-5d5fb807c5f4": "spg/157"
};
test("only the 30 confirmed first-place foil aliases retire; exact approved gold sources replace them",()=>{
  assert.equal(corrected.length,30);
  assert.deepEqual(registry.visualRejectedBindings,corrected);
  for(const r of corrected){
    const key=r.assetKey+":print:"+r.printingId;
    assert.equal(catalog.printings[r.printingId],key,r.printing);
    assert.equal(catalog.assets[key].sha256,r.selectedArtSha256,r.printing);
    assert.equal(catalog.assets[key].url,r.selectedArtUrl,r.printing);
    assert.equal(catalog.unavailable[r.printingId],undefined,r.printing);
    assert.equal(catalog.printings[r.sourcePrintId],r.assetKey,r.printing);
    assert.equal(catalog.assets[r.assetKey].sha256,r.sourceSha256,r.printing);
    assert.notEqual(r.sourceSha256,r.selectedArtSha256,r.printing);
    assert.equal(registry.reviewedAssets.find(a=>a.sourcePrintId===r.printingId).exactTreatment,"firstplacefoil");
  }
});
test("unapproved Special Guests frames remain unmapped; independently reviewed gold never aliases",()=>{
  assert.equal(Object.keys(specialGuests).length,14);
  for(const [id,printed] of Object.entries(specialGuests)){
    if(printed==="spg/103"){
      const source=registry.reviewedAssets.find(r=>r.sourcePrintId===id);
      assert.equal(source.exactTreatment,"firstplacefoil");
      assert.equal(catalog.printings[id],source.oracleId+":front:"+source.illustrationId+":print:"+id);
    }else assert.equal(catalog.printings[id],undefined,printed);
    assert.equal(catalog.unavailable[id],undefined,printed);
  }
});
