const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const rights=require("../data/commander-artwork-rights.json"),catalog=require("../data/commander-artwork.json");
const expected={
  "dft/427": {
    "id": "932d4e0c-2653-4353-8e70-b7cf0f6808ed",
    "oracleId": "d8e1e9ba-708c-4f54-abc3-817004a2f2ac",
    "illustrationId": "43497431-62db-4850-b357-97c04580a745",
    "artist": "Kai Carpenter",
    "sha256": "56e82b307211b5653934baa2fd0c65799c964c0fa1e5b7c004d476c59fabe0cb",
    "publisherAssetSha256": "9819a07a05331c751f396101f2fe193d1b2c01dbf47518e4243da3cc530cf868",
    "publisherEntryId": "4laY9EcUN5zWBga3agZDnT",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_273e76c01d.png",
    "publisherVisualNcc": 0.9951
  },
  "dft/434": {
    "id": "1f73b484-1503-4899-8b6a-076e8b087810",
    "oracleId": "a3023de2-61e7-4f46-aa4a-09d08ee7d939",
    "illustrationId": "b2d3dc44-9648-4227-b139-f7135f052880",
    "artist": "Stephan Martiniere",
    "sha256": "51f6b90fb14b6c3085ba9cf436d272d288244ebcb9c9dbc3b3fb16ed05189c7c",
    "publisherAssetSha256": "6032a6870631b54cabd4fa7597725910d30228f51dc7df574614f425a3fb3611",
    "publisherEntryId": "3zVVSHZNOGFAEjIwoLlKDr",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_7063110866.png",
    "publisherVisualNcc": 0.995953
  },
  "dft/437": {
    "id": "40d45912-7b8d-416e-893b-1d103492a5a1",
    "oracleId": "aaafcd69-6295-4d79-8e67-98df0c9bae88",
    "illustrationId": "c6837485-7f70-43bf-8dc5-baafbab659ec",
    "artist": "Justyna Dura",
    "sha256": "cfa47c653dd52971732d355697a9277cdd84f68dc54c0859b742b27a5a126163",
    "publisherAssetSha256": "2544a454ef84c1815c28a7251040996d2e999c01f7c57db97446521b797db1c6",
    "publisherEntryId": "5QZIFkbB597B7pecveWhZ4",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_cdc166ef1d.png",
    "publisherVisualNcc": 0.995492
  },
  "dft/443": {
    "id": "7642f9db-3eee-471d-ada6-60e990ec3fab",
    "oracleId": "6454c457-a278-431a-9e8d-bfd1a966bdde",
    "illustrationId": "28cf55b5-3ce4-4b1e-80e3-7f1a1e536032",
    "artist": "Izzy",
    "sha256": "bac49e2a932e8ed5425dc73ccef028801ba41f6ea99d9235f452fdb2236a8b62",
    "publisherAssetSha256": "392df1284306acd0641f9530323643612a4596cd954ee82319ecebb63c282674",
    "publisherEntryId": "39Ec4lVXQVeaNlBba49rsM",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_ca7a97c3c4.png",
    "publisherVisualNcc": 0.995696
  },
  "dft/450": {
    "id": "21ed5dd3-e67b-4425-bb98-6b07db1e9d1f",
    "oracleId": "e16f79c1-ffbb-4893-b62a-d4e9d15e2b16",
    "illustrationId": "91ad605c-a582-4201-8214-a8d1cd97422e",
    "artist": "Scott M. Fischer",
    "sha256": "1d92d7e03c96b85e7418853b8c44f029f282e7d212bef35c856bb125b0873a8e",
    "publisherAssetSha256": "689b6214c983c8807d97cbe4be1bbd8d9011ff7d1d17ec8017c0a1d129602d3c",
    "publisherEntryId": "4mk9ViKF53ECQ0cWhyws9l",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_3b263a7b0e.png",
    "publisherVisualNcc": 0.995038
  },
  "dft/451": {
    "id": "a901a616-b8bb-4e10-9886-ee9c6fdc6435",
    "oracleId": "3ef03540-b538-466d-aa3c-da6750117ba4",
    "illustrationId": "3828612c-03f6-4bdb-88fd-03a0126825b3",
    "artist": "Michele Giorgi",
    "sha256": "892fb11e1e8468ab0cf6bf7b5fed833f9f59a98dd6b8656ed8f0d2ed39a8281f",
    "publisherAssetSha256": "0dcc775d5490aeb083cfcf0a07ac51321f784480ae705898431459ecbded46c8",
    "publisherEntryId": "4yXYItdzTLN277UnoVVBIV",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_38521ad987.png",
    "publisherVisualNcc": 0.995485
  },
  "dft/453": {
    "id": "da8a7c1f-9d05-4a4c-bdf2-cd9ee7ed18a5",
    "oracleId": "c9fb22b4-dc22-4291-91f2-89c07cee7569",
    "illustrationId": "ca311196-f5c9-4181-9707-affe6858f756",
    "artist": "Helge C. Balzer",
    "sha256": "31db7e747c6cf578744c014ed6d0c4bfd73b05cd6113a49e1359a2c15644dc38",
    "publisherAssetSha256": "821ee9b172626189a5730480ffa1bc1819d7f6440d05a8b0dd4252a6fa6e23d2",
    "publisherEntryId": "28RMzDkGwrQGPK9urEbwE9",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_a10ac200b2.png",
    "publisherVisualNcc": 0.99559
  },
  "dft/458": {
    "id": "0a17ef59-177c-4c39-8cbb-efa8ab7ac24a",
    "oracleId": "0eb1d539-6301-46b0-903e-487eda34253f",
    "illustrationId": "f6a68c2a-26ea-4df0-8463-623eecdf356d",
    "artist": "Borja Pindado",
    "sha256": "5f4a7fa924c846b840ac654c24c334f287ff67a271721274a70a22aca545a5b5",
    "publisherAssetSha256": "d2d63466eef06f60a86db5cdeccc0ccede5aceab861d2e36d02d1da668d03468",
    "publisherEntryId": "3RYXk1DR4eK5KDRWQjQyGP",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_e7ee37a78c.png",
    "publisherVisualNcc": 0.995203
  },
  "dft/462": {
    "id": "05bbbcb2-822f-4729-872b-20638e7ad155",
    "oracleId": "6c5d8599-75ca-4479-a02b-1b257b7aea57",
    "illustrationId": "cdd106c4-df50-4478-8b3d-018034fb9a48",
    "artist": "Chris Rallis",
    "sha256": "191ba3eac2014537d3a34caa4b9628d2068cd6d40ebc2beb863b04df79843294",
    "publisherAssetSha256": "454b7ae489b4bfc529ec44f33a8d5cad70644271eae472ca72dd11afd90b0948",
    "publisherEntryId": "GHpdd11Z7prJfyicCbYLO",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_c27c70d3e7.png",
    "publisherVisualNcc": 0.995055
  },
  "dft/469": {
    "id": "6d6eae8b-73de-4d79-bbe5-2921db1987b2",
    "oracleId": "b01649b8-b0b5-4cf6-aea7-291f3407859e",
    "illustrationId": "3ed20820-0125-4adb-8b1d-6f451309613c",
    "artist": "Julia Metzger",
    "sha256": "fbe157f175c3d28a8522337e003d6c6b126c319e63c23c6ae591c87815c0edcb",
    "publisherAssetSha256": "e2c7e12ec50784267103152baa3b2d048367a62a8d2b583000b967c636be1070",
    "publisherEntryId": "6kR6mWG6bwOaI4JdGewfg4",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_b31f1571cb.png",
    "publisherVisualNcc": 0.994886
  },
  "dft/473": {
    "id": "71074080-d83d-4b4a-b385-f918186530b4",
    "oracleId": "405c4a7b-dbb3-48a1-9205-7dbe6e2ad363",
    "illustrationId": "431eea63-ee50-46cb-985a-762d5216b7a1",
    "artist": "Loïc Canavaggia",
    "sha256": "80c4ae61a1e28da676a356e5f4a1988d653d1af0689901d25ad5ee08e69da364",
    "publisherAssetSha256": "2a7d26f6185d89865d0148066b135a98435d57f8074886eb9bf6d3e5afeb4cbc",
    "publisherEntryId": "DSv03VtQT9MEwKIv5iSn7",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_a9062d6938.png",
    "publisherVisualNcc": 0.995339
  },
  "dft/475": {
    "id": "db48629b-dc1b-4609-aea2-e4833f66d894",
    "oracleId": "46c99d67-8307-4af0-afd0-377714806614",
    "illustrationId": "4290bbd2-2006-4eea-ba05-fbb386b5c623",
    "artist": "Mirko Failoni",
    "sha256": "5d5597198aa3452908bcc4e18565c381f53411fc40372e0b2d99fd5e927c812d",
    "publisherAssetSha256": "d501e33b9dcaf9d4b9fb3e53447327bc70b4938579de5b495e8e928b6fc868d4",
    "publisherEntryId": "3RL3UReULxmaJRRJfd8L3R",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_130224d0b7.png",
    "publisherVisualNcc": 0.995772
  },
  "dft/476": {
    "id": "61bc2ca6-427f-4f07-88b0-cf57a1fe74ab",
    "oracleId": "a9d60d80-bcef-45e0-8ded-d70bd3c2780f",
    "illustrationId": "060cff92-34b8-4bb3-97f2-6e4130b20244",
    "artist": "Mirko Failoni",
    "sha256": "7c9e58c8c188b41bbe872dc7fe183e1fb5e01eb8bc9e71d777fc732860de0ca1",
    "publisherAssetSha256": "e9e115b82c3f301cdd10bd9f7f74c960c0504244a73659dd56074ea6b73a0135",
    "publisherEntryId": "1xO4PCy0sjnSyiUX9Opviv",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_d46a79188b.png",
    "publisherVisualNcc": 0.994984
  },
  "dft/480": {
    "id": "3655e0a5-af3e-4720-b4cf-c93ae9c10cac",
    "oracleId": "8b9734c1-7185-40f6-8582-9f87109e3a09",
    "illustrationId": "e0e9f49e-9a91-41ee-adce-50b2ad083bed",
    "artist": "Javier Charro",
    "sha256": "f9c9b50cffd74e6338bedf51cc656841c45abdd626bed7279f6c0da1d01e84c8",
    "publisherAssetSha256": "cacb738f6c6cc93fa415961d45841d49edcedf19a191a468d2687c5dde783be4",
    "publisherEntryId": "7mFMtEd1HCzJtDyAJi07t1",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_faa2fe90e5.png",
    "publisherVisualNcc": 0.994806
  },
  "dft/482": {
    "id": "9a86678f-e4b4-4c40-9a99-83029fd97730",
    "oracleId": "de41ad94-b9d7-4c2b-bfa6-394d18737228",
    "illustrationId": "e52c6ac3-7bf7-40d2-9d65-f4c9b3358561",
    "artist": "Maaz Ali Khan",
    "sha256": "651b45ae5110c604d62d9d55435cd5d031763ed03cf2c5e20c926cbd7a69d978",
    "publisherAssetSha256": "d666cc5ff1f8415bf9ffc3944d93671a2984373df86e95523871f53b9fb52a2b",
    "publisherEntryId": "7mJA4NPMC1iptQ764UWyEm",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_8eb1dc8841.png",
    "publisherVisualNcc": 0.996203
  },
  "dft/483": {
    "id": "46164400-0557-4c99-83d5-194dc814b46a",
    "oracleId": "45682055-d02a-450c-a41d-aa67162ff015",
    "illustrationId": "6a357f7d-ede1-47c2-8701-fb7d0928ac41",
    "artist": "Michal Ivan",
    "sha256": "de739cce886bcab23282f796c7890ff0d4932af391a58e042e1291eedbe59549",
    "publisherAssetSha256": "e0384d41d4f770276b5c254dab4a8fb17d4ec57d5bd1e799e0a065b1584fd123",
    "publisherEntryId": "5ZS9yY4oXSx7P8CjABiKP8",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_0a57bc8e29.png",
    "publisherVisualNcc": 0.99553
  },
  "dft/484": {
    "id": "542fe4ca-d3d8-469c-b5cb-4d0824ba514b",
    "oracleId": "68c7e459-0932-4644-a3c0-9a1eae1db7a3",
    "illustrationId": "9b91b41b-e4d4-4080-8876-8dcb33fa2213",
    "artist": "Ernanda Souza",
    "sha256": "7679432ec9c3044127724dfa615b1432fd6b6b05c49a62dfcdb32cdaecb6c377",
    "publisherAssetSha256": "455d2d9f111a8387c229ae15357d84683c39a1037f07d86cf2551336c2e5464c",
    "publisherEntryId": "6fyCGFDk8l19r3fmHXeDUx",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_5001223ffb.png",
    "publisherVisualNcc": 0.995447
  },
  "dft/485": {
    "id": "ec057f26-8d14-463b-84ce-cce82b95b08e",
    "oracleId": "b20d74a4-0e08-4779-972a-499f1a2be15a",
    "illustrationId": "e54f5805-c80b-4087-af33-d42e94c85988",
    "artist": "Zezhou Chen",
    "sha256": "8a975f24ed8d408a94d5049a953d9a74208aa0911fe6948f203b283876a8d8b8",
    "publisherAssetSha256": "9a01eaa99e97ded22349441d6fe9c046fdf4482a1e5032ff8f33716ae0506534",
    "publisherEntryId": "1TwNYbhrXpFVvqpggCdXCt",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_5f7d3e5d67.png",
    "publisherVisualNcc": 0.995516
  },
  "dft/486": {
    "id": "2976e7e4-c53f-47d5-9890-cd30acad4f68",
    "oracleId": "2b8c2882-dbca-466a-a0af-dd1d65edfe7c",
    "illustrationId": "c853cf43-3365-4647-adfe-bdfdbf1d9251",
    "artist": "Ron Spencer",
    "sha256": "944f742df91c5ab7d191f2232f5ae4eb99b77f41991792c279be2d377cc445f4",
    "publisherAssetSha256": "4079e98dafa3c279f72eaa983dc7191b9edebec25e3a6619346e6128d874ba04",
    "publisherEntryId": "4zqdVIUpSfDoQ37Du6MyN3",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_c9a4504ecd.png",
    "publisherVisualNcc": 0.995339
  },
  "dft/489": {
    "id": "63ea12cb-c927-44f4-b304-f24919b1104e",
    "oracleId": "582c7e54-d64c-4ffb-ae5f-d2752b3ed10b",
    "illustrationId": "40ba30d4-7bb8-4545-b0b8-74fa042c1ce9",
    "artist": "Wayne Reynolds",
    "sha256": "85f464d06f761accfa61fe52d299288890eb0cc06499a709b843c682759ee455",
    "publisherAssetSha256": "2cb789fd3bccccefac23b9f2ce9bf78b8740e5d498fe673d136df1a0d5da2479",
    "publisherEntryId": "3uQw4GA5oAgPVLMSwkyLTr",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_c9528955fc.png",
    "publisherVisualNcc": 0.995107
  },
  "dft/491": {
    "id": "36581aa3-8970-40cc-bd1c-e78787ebe441",
    "oracleId": "07e15387-f346-4fa0-b556-d1c52d4acc07",
    "illustrationId": "ee552b78-3f53-456b-9ccb-5099b833609c",
    "artist": "Valera Lutfullina",
    "sha256": "7ada621c622db97a122231a63c7be3a5f3625f778dbd17fa938241875c2c707a",
    "publisherAssetSha256": "517a036c025913fd503fb2251d671eae4b9a4846f0776c179e130865363da97b",
    "publisherEntryId": "2EY6oTbSS2O6tlrfaS1TAo",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_fb77f5b963.png",
    "publisherVisualNcc": 0.995141
  },
  "dft/492": {
    "id": "c1bd0f7d-1686-42ae-9bea-66b96309f322",
    "oracleId": "ee89c719-5ae8-4316-bfd0-cfe3684b5859",
    "illustrationId": "8c5e3b12-252a-4b48-baaa-1c6c799e31a5",
    "artist": "Chris Rallis",
    "sha256": "cd110c672db9d75bd53a7dc503a88b19d476ac7729117d807a78aaba57feb28f",
    "publisherAssetSha256": "e53767e4af501a6211e99599ad8e27266fa7c7584730aee691313055f8570dd1",
    "publisherEntryId": "4LbpykGL6SW9yqNh8XoIL2",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_f1608f8e76.png",
    "publisherVisualNcc": 0.994861
  },
  "dft/493": {
    "id": "321d595f-7efe-4004-9bbc-390b5a6eb734",
    "oracleId": "3b9bc41a-a43f-4be7-9452-f61f5ad5b482",
    "illustrationId": "35a57a59-919d-41a9-ae01-209e3fa2b141",
    "artist": "Kai Carpenter",
    "sha256": "0f2e4a839520028e43a7e3c1cc88adc0ffeafe7a4bae3600bb5e731acdb517d1",
    "publisherAssetSha256": "ecac78a9eb30b1436578657a71225ed2ea4aec77b3b4a4d9075da7406c41554e",
    "publisherEntryId": "71prVRi32OjGupCPpGpPzj",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_81ba8f2efe.png",
    "publisherVisualNcc": 0.99511
  },
  "dft/494": {
    "id": "5f93e48d-4681-4354-aa85-493a48287233",
    "oracleId": "343833c1-19fd-4e8f-b82e-0f20903caaff",
    "illustrationId": "0dba5bde-c441-45e7-93a4-aa0d9baedace",
    "artist": "Daren Bader",
    "sha256": "2dbbac09a4bb2aa64d7e0f18fb8e66efcfde9e1fb761c46bdcc91fa79299cc11",
    "publisherAssetSha256": "537f97b14753e55e7de463ad34a2ed58ed9a04fac263fb2ee50612367c4006a0",
    "publisherEntryId": "7ynvXQVr2qazWQumkAeY3P",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_d53d67980a.png",
    "publisherVisualNcc": 0.995608
  },
  "dft/495": {
    "id": "f10ee92a-85cc-48cb-b0b5-8e5185781fb2",
    "oracleId": "fb82cd81-0e71-43ab-88f9-b1fa158f5138",
    "illustrationId": "3f47b8e0-4aaf-42ed-a441-6d2cb802d772",
    "artist": "Leroy Steinmann",
    "sha256": "0eb380c83f9826c17fe660ef365900d2e92f4555ac2e3a8b285cfd6ddd156f39",
    "publisherAssetSha256": "26f11a94e97b6e18f3684889a0a21bce2331bb25e3aa584e025dbfdbc215ce25",
    "publisherEntryId": "6YUrKe5dz6cgLFVg0kStN4",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_4dff2fa378.png",
    "publisherVisualNcc": 0.995016
  },
  "dft/519": {
    "id": "58d4d35a-1f7e-4c5e-a999-09ad42f8b4e2",
    "oracleId": "a3023de2-61e7-4f46-aa4a-09d08ee7d939",
    "illustrationId": "f74c60c9-79c4-4f5e-a6b7-22d860d87358",
    "artist": "William Tempest",
    "sha256": "db8f0df7a08fe68b255a41f1c2d5adf2adb4d6c1629e1ce6b27d1b84e2dcca0a",
    "publisherAssetSha256": "5ed66d5cfc90339c1e19de54a3c1aeec752b60b13be463b16095b1a8de96c76d",
    "publisherEntryId": "2Yno4QrJbt4vi7B9FJvyYV",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_ec065758a0.png",
    "publisherVisualNcc": 0.996176
  },
  "dft/538": {
    "id": "36bd51bd-e451-4f1d-af19-bb777ec1a85c",
    "oracleId": "c9fb22b4-dc22-4291-91f2-89c07cee7569",
    "illustrationId": "6f6f7616-22e9-4f8c-bca6-2bdf1af15a25",
    "artist": "CatDirty",
    "sha256": "e84509054d57585e6e9794bd7416e5716acf62a1df746ab69009744c3af39c23",
    "publisherAssetSha256": "b4fed5341b9b76a9c3db3f2371ff8476e6e62277bdd72da6999a215675b81778",
    "publisherEntryId": "3sbxlyt7oB76TAAKJ1vgT1",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_07a007f5d1.png",
    "publisherVisualNcc": 0.996536
  },
  "dft/546": {
    "id": "c5e0ead2-933a-41ad-b1c3-0aa79cc41e93",
    "oracleId": "6c5d8599-75ca-4479-a02b-1b257b7aea57",
    "illustrationId": "d164baec-e2df-4a8c-afaf-28c26f6278ff",
    "artist": "Massiveface",
    "sha256": "9fc8fb54db433008f9982ed54060be933a0432f5a4aa08174c23274b54355244",
    "publisherAssetSha256": "0ad3ef232be53bc62d4531b2dd71b0e37172f5a4d8c1fdcd23da8028e3903a7c",
    "publisherEntryId": "6rj3D04htf1dEDIg0SzCmf",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_a4af844eac.png",
    "publisherVisualNcc": 0.998305
  },
  "dft/549": {
    "id": "1688041b-a654-493e-bfac-247fdca68b22",
    "oracleId": "de41ad94-b9d7-4c2b-bfa6-394d18737228",
    "illustrationId": "6a03f6e0-08fd-4115-82a3-9beb2f123fde",
    "artist": "Florian Bertmer",
    "sha256": "7d31257529896b99024e53526e96da9a5d7c9cf72b575debc98304ea1c4bc946",
    "publisherAssetSha256": "e47d36706ce6713f63ec74f755f26bf90534bdb09036baf759453494ce7527d1",
    "publisherEntryId": "1XlMMB8PUImaOniBBoRTCw",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_1d4ac64b01.png",
    "publisherVisualNcc": 0.998408
  },
  "dft/553": {
    "id": "fb5f9907-e187-4c01-964c-24b3d27948b5",
    "oracleId": "07e15387-f346-4fa0-b556-d1c52d4acc07",
    "illustrationId": "41de959b-9e6a-48c3-94a8-88389e103c9a",
    "artist": "Benjamin Ee",
    "sha256": "090e647095827015cff0190f3e5faba9f2bcced0535b56c54fca3b7bc7d9e723",
    "publisherAssetSha256": "a2e86a62999b15217bfc26eb9b0b78398f9b35a20d4b91f4aabe50c1dc2589af",
    "publisherEntryId": "5kREWbIP6g8jDVh2Uyj2go",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_0fd75bdb05.png",
    "publisherVisualNcc": 0.995642
  },
  "spg/103": {
    "id": "23fe1f78-2bd5-49a4-977d-c0f062a48a6b",
    "oracleId": "50b14338-9318-4327-a1dd-c0ef38903cc4",
    "illustrationId": "d1b26c0a-902c-4e8c-84dd-9cfa97453c8b",
    "artist": "Imiri Sakabashira",
    "sha256": "0aa758fc372fdb5bce5b8b3b797589ce7129954f44a9b14cce919eedb98b225d",
    "publisherAssetSha256": "ea4b9367ff61eb54954f44e2290d6e993e520286b1ba177573e921f728b24d42",
    "publisherEntryId": "6oaKi8cqgoKC8Q0xqIMa2G",
    "publisherAssetUrl": "https://media.wizards.com/2024/dft/jX9KWo03DWpL/en_a259ce9bfb.png",
    "publisherVisualNcc": 0.996348
  }
};
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const block=source.slice(source.indexOf("const commanderArtworkPublished="),source.indexOf("function exactDeckCardPreview("));
const runtime=vm.runInNewContext(block+`
  (rightsText,catalogText,changedText)=>{
    const registry=validateCommanderArtworkRegistry(JSON.parse(rightsText));
    if(!registry)return null;
    const baseline=validateCommanderArtworkCatalog(JSON.parse(catalogText),registry,{bundled:true});
    if(!baseline)return null;
    return changedText===undefined?true:validateCommanderArtworkCatalog(JSON.parse(changedText),registry,{previous:baseline})===null;
  }
`);
test("31 exact gold source rights and immutable evidence preserve native distinct treatment",()=>{
  const rows=rights.reviewedAssets.filter(r=>r.exactTreatment==="firstplacefoil");
  assert.equal(rows.length,31);
  assert.equal(Object.keys(expected).length,31);
  for(const r of rows){
    const e=expected[r.printing];assert(e,r.printing);
    for(const field of ["oracleId","illustrationId","artist","sha256","publisherAssetSha256","publisherEntryId","publisherAssetUrl","publisherVisualNcc"])
      assert.equal(r[field],e[field],r.printing+" "+field);
    assert.equal(r.sourcePrintId,e.id);
    assert.equal(r.publisherArtist,r.artist);
    assert(r.publisherVisualNcc>=0.994806);
    const key=r.oracleId+":front:"+r.illustrationId+":print:"+r.sourcePrintId;
    assert.equal(catalog.printings[r.sourcePrintId],key);
    assert.equal(catalog.assets[key].sha256,r.sha256);
    assert.equal(Object.values(catalog.printings).filter(k=>k===key).length,1);
  }
  assert(!catalog.printings["f85dac5a-c6fa-4a86-9fe3-7a17db06f07c"],"DFT/525 publisher artist capitalization is unresolved");
  assert(!catalog.printings["2624efae-9d40-4123-9c10-00f566545fe0"],"SPG/93 ordinary form must not acquire gold art");
});
test("runtime rejects old ordinary alias, gold alias injection, or unauthorized alternate source",()=>{
  const r=rights.visualRejectedBindings[0],exact=catalog.printings[r.printingId];
  const serialize=JSON.stringify;
  assert.equal(runtime(serialize(rights),serialize(catalog)),true);
  const old=structuredClone(catalog);old.printings[r.printingId]=r.assetKey;
  assert.equal(runtime(serialize(rights),serialize(catalog),serialize(old)),true);
  const bad=structuredClone(catalog);bad.printings["f85dac5a-c6fa-4a86-9fe3-7a17db06f07c"]=exact;
  bad.coverage.approvedIdentical++;bad.coverage.unreviewed--;
  assert.equal(runtime(serialize(rights),serialize(catalog),serialize(bad)),true);
  const malformed=structuredClone(rights);
  const replacement=malformed.reviewedAssets.find(x=>x.sourcePrintId===r.printingId);
  replacement.sha256=r.sourceSha256;
  assert.equal(runtime(serialize(malformed),serialize(catalog)),null);
});
