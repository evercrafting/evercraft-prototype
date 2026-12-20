const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const sources={
  "2xm/41": "f0a1b06cfa85acf51d0f57e4933b47498822883fdd3a8814436cf4604296aba5",
  "2xm/149": "42f016c7cb1a7a480d050b694b4b66b620c26d21fb576b5519ac3f738b3855e2",
  "2xm/205": "00c2a01634d80beb7297752fbe21fec4a0c523f58db8dfc4686eab26d5aecec8",
  "2xm/213": "ee0db95e7a62d3b4113e71e6f87dd1f01a7ac6d77d9877afba3f26f58e8af80c",
  "2xm/214": "11305b57e436945b8dd5b7b8f7310bf596381bd050eb5d1a5865b7a580adc5a3",
  "2xm/218": "4e1ec53941883f72696cf6759c1984ba66f1e7852e1a4b922ad1e500570fb128",
  "2xm/226": "b9e481880e55f5e7400e78b6f103134cc2f7d0dc72873aecbb845ac2e5a6fb8a",
  "a25/63": "8e002af8bbdf617631535f9292d9d8846ec092c742cd08e4a8686387a0c64c3e",
  "a25/94": "cc39b0467a724df59ebd20c5a21e195068d0239f49f56d1a07601fdeb29089d8",
  "a25/119": "3a5d7f4dc3beda02793a1e02bbecaa7e613c42b5089ca787a7548a74742c7137",
  "a25/174": "f1ddfc531c9c99c076f94c503e7726e4b45956d2b82c3096b87641779b8a6057",
  "a25/196": "0db5229bd781635f30b3850bb2fa9874f3f27f1e9cea51807212c75594e74259",
  "a25/200": "b8a3a79fcdcd28b2db26297d96fe50da96ecb432a90448f3a1eb88c9039eaecd",
  "a25/205": "f0c711779bd5482a935971022eeafb234db4a354ba07c29d5553ce74bc7f3be0",
  "a25/209": "99628b545f2846e4154ac6c6100a345841b69b594166854929c795fe725d5c55",
  "a25/214": "f73323833509d7bafb892e03f2fe1fec0e62737ad7fb464ad581590f83d92ce9",
  "a25/218": "398d280d847ab4d2c50095489eb138b7848e36fe5bd2ef51b792ec93e1d034b6",
  "ima/39": "bf1981dd96ec34530d505d20dae4786642653ede90f3c1f16070026112cb1f13",
  "ima/75": "ddbc38f7bf43f360d05983360b22f2012aaff8b44062deedc141ea294e4447a6",
  "ima/95": "a22a13ae45a6b4903e9bf51784ac785699df34490d2f46e07f82344e52074b02",
  "ima/101": "8323fe1a06069a4987cb95f88296463de319318c3b33667d20ff8646b6c881ac",
  "ima/136": "191e7d9006c80fab7ed90ad2b33d0e3d21975b4b65b888119bad1a1cea5e718a",
  "ima/172": "8c94055f52c9e6a0c2d4a5fd90d6bdce439b30597fbe0258981f0f2fbda4972c",
  "ima/193": "23228d0c64b5c3139a2f45368ba2d3a83a1e420df7081b15480b7a009d88680a",
  "ima/205": "3a3447156a3f473fea7c47cb45e040c7322aeee5f65a1681abbaffbe1164212a",
  "ima/206": "ef3b3eef913429dabd6c9c0b5e79dd5dc386bde4be5e94a884e24d66561869be",
  "onc/1": "c5a009c309c234dc4d9c90549cd3522f61a79884fe0a67490fc8529f96fc33a9",
  "onc/2": "1de25295c557e4ba3b36950d2859875fa742a053c8575856fa3b991ed64dafaf",
  "onc/3": "aca35f098614b3c0849d036c34d2bfdcec6b0d4e4f25c375115b2e366c64d068",
  "onc/4": "23b97eb877b9c33346e1f498266971564f3b289f3b8a5b05feb8620dd91fd78a",
  "onc/25": "a720136376d18641f84f6506938175685e6b9f7fb30624e6c8318b7acb24607b",
  "onc/28": "bc861891a0353c9ce544a61508c7ce48c62b37f0c42d1766b5b23286b2de75da",
  "tsr/15": "e9319f62e7ed7acd574ef04c2e2c9fae1c8dc819d7d9ab1ff3a0871b7a4bc2dc",
  "tsr/27": "88f4ffbcf308c06979b07d8ebb4dabe0c4986509d94b4859f83c328d5f0e8da7",
  "tsr/91": "85eed96ce1b3e75ddee926b06449272ac213439628a9b79b396c4d7961ca426d",
  "tsr/125": "23c90857df3ee791ab7e4d391fe86bfa54b037f833c5f2a61a55ee35f559b662",
  "tsr/172": "474e8eeb7440abec4129dbf674ba316d21a5bf890eb4e3044f78f7ec5f0cc8b8",
  "tsr/238": "5dac2d4c11c7aa666af47e2b5468ceca9f1b2eb070398472fa33a9c9842cf91e",
  "tsr/251": "d66bdda92cb858248d8afafcdb25ced06fbe8c4a65e2344a2ac753e9158bcf0c",
  "tsr/255": "b1d0306efa3354d7ccc659b30918a762e84e37548963e23fed3ed875eccee091",
  "tsr/256": "eb3264552bef794fb1a545813bab2f31f2bec81d4f18c71185d4b039d71aaefc",
  "tsr/259": "7f3879390ec755a27709ce4f17c0ecff0b07b7ac988832024a349fa72907abaf",
  "tsr/260": "3c6a8886c8c3ef1d3c8e6194d4d9320b8c5822aa42a9a6cd17d49ae7dbf5a00a",
  "tsr/261": "9bbc76170f2230f8232c812a0d9a7e6ac93cb9760a0a18c77b82f53960f3ef1a"
};
const unsuitable={
  "7f40d25a-6966-4a5c-83d8-01d37a8379c6": "dmr/265",
  "4ef603c2-b09c-40e9-b3ab-fceb4964aafd": "dmr/315",
  "a62b7671-efde-40b2-9cb1-76339d614d29": "dmr/328",
  "11ef4c48-978c-41f5-b347-230433326f7c": "dmr/344",
  "2f75fe15-5499-4dfe-917d-adfeccd6838a": "dmr/355",
  "27600b4d-ade5-428a-8eb7-d7c387573a91": "dmr/364",
  "1c0a3c92-826e-491a-8e80-7861e5b199c2": "dmr/366",
  "6b989b3f-2eec-4593-ac39-daa8e9ca0daa": "dmr/368",
  "e3e5de65-5b64-4a32-8c7c-8a7c84f406a8": "dmr/373",
  "17188ab9-0fd1-43af-be3b-6e37c55cda9c": "dmr/374",
  "44899568-7aac-47ae-9f7d-b5414f65625b": "dmr/413",
  "f0e626cc-b01a-4e20-9414-8ba6347041f0": "dmr/423",
  "095b6fd9-d0e5-4026-895a-851a462cbf90": "tsr/333",
  "8a30fe7c-3c6b-4d05-adb7-9f87df29cd3b": "tsr/346"
};
const corrected={
  "blb/287": "1ad25dcd635bf40778986f990aaee03e528798a35ed4978da52170b87a142be2",
  "blb/288": "bca9b47da8dac0defb00a892c102540bc0fb1cff11b4fd9fda08ba2d378361ba",
  "blb/289": "14746791a10cc251e39706964b7b18170d8eda4a2ca859ecfe32a1cd759dddab",
  "blb/291": "371961a06aadb828938abc11f4f04a5e1239e93bd5df89528e458311053dea9e",
  "blb/293": "c057f5c751a2988c35dcce3dc5a9eacd1439a8e5c0115be8cd5127dbcb4b6575",
  "blb/294": "2556c7327b813c8d8a02b06d53cc56946b9097a3854259e67eaf6473515d49f8",
  "dft/308": "ef66321f81fee9294d753eb5e60a76d05ee9e8b1836e11c4c094799715075238",
  "dft/399": "4799a06dbaa5c8a66cc2b1ec137173ebe9e362c1cedfd7b13cafd061d572aa63",
  "drc/1": "83444b72ac8e8450d1f41c6b3696dcd24041e3008758de2c3d0666e1cc0aee43",
  "drc/2": "8822ae5b9a61656a986856c42c31cb26e3766932460417df55dd03430585c5fc",
  "drc/3": "4a35e4604c099b54a1a9d2a102ce95a44a7b6a9546b8e01c1a2c13731d0dbb23",
  "drc/4": "b9ace0ef5922338c6ebb201309ea2f6a2d442f782b65165433faab55c3e16c41",
  "dsk/362": "081c9cff1a13dc0f2901279e563681ffca0a2eb548003b1fde4213a91af525a0",
  "dsk/363": "15e4fb85f0f8b2584fe06b31d9ae2cd749be7578594e12f1f2464a123ae44004",
  "dsk/364": "1d0a08be489983619adfba6739ff9d42a65a85eec3d296c4bb9e3e03336c9635",
  "dsk/365": "98c8f4ff099d2e393ff46f910de676d794f07932347ffea28541900630a7da1e",
  "dsk/366": "96b9ab9f377780fac7fde237d22c1bb9cfa6b7b48da488984f16a585da563c06",
  "dsk/367": "f7b9ac3c95600320b934ddbc80546331f2a01215fe8e9b432f8ca6417bd49879",
  "eoc/1": "b1075ed4399f221dc3138e741826b0d6ece88d4286c405555093fae6419919d5",
  "eoc/2": "fec8be35d0be1e53d48873cad2cb6991bced1fbeab6269ba76786324bc9658c7",
  "eoc/3": "faf688d97434ce55dd33dfcc41cfd4b6488f1134cec7085997c2430ecee8449f",
  "eoc/4": "36f416970b74edfec2b4daae632e71e1ad8f9a8ddad06cb2450bc1e774afb259",
  "eoe/289": "df3521151fcca5f759c8d251f1b04e4a18484439a501b003565d8ed1ac57212f",
  "eoe/290": "ec2a609c5ebaf0a08fd794bcbae482f226cdb68b803a7260fd4debd7bf8875f2",
  "eoe/292": "996be808265049e75ce449fb769ee9537ea9b406a8608785c569e9f806db4d46",
  "eoe/294": "c78122dadcdf2d6e6d2f029dec5c452a2189220239ebb0cd303e1ea468d0bea2",
  "eoe/296": "c7519eaf979dfe248a1744fe6477ba0acb8fd24e093b64e6710353af0d6861ac",
  "eoe/298": "667bf0d6c44d5c3b138744b4facc34d7b1296946d13ddfce689f8007ff1da178",
  "eoe/300": "d695a211f4309038f56a22c5d6a49e767f010322c9cc5fbf2344ffa9399c346a",
  "eoe/301": "fe79d2709b720f5452a06efca1ef2ee6b6dac62a1acbb7a26a8eb739e508301e",
  "eoe/302": "65bdfd88bb2260b6619d4b79e5cf5d830c98b4b078694a8548075fca8f2dac08",
  "lci/301": "0a9425c2f927c5bbef07b3d42563bd994b32482ca0a18db0f5421d33a4111695",
  "lci/330": "7d3f9f3445d55fd59a432de90c38e234325ee7454e62e7bc5aca68f144de5457",
  "mh3/343": "9c460f6bf1cd404cac47a2fdda13eb3b9386e8592ad95340f8fd0fe0ba0c452e",
  "mh3/365": "df9676d628fd14e07a6fb7d55b6422337b3743f22f1dd62f9a1cfc1a654c9e63",
  "mh3/368": "58dd64e09514907bf4bad9e6e62770d11490db3154e1d9be1631343ea23d25c6",
  "mh3/372": "76fcb6a22ce3224af0a18fe8c298ffe42e350eb09ede7f5f5e85cfcc2b5f1d7c",
  "mh3/375": "62f90f6d3be6e25b2764d68dc62efc77c6c70d4674dfa11f2a36e92ff28c0567",
  "otc/1": "de8827b6a63a37609894a3493d7eb67d9e491db8ad3b4223ea1f871999ad4f04",
  "otc/2": "e7d09cb5f55a533792331a084e820cc6f7c5232faf8386d64c6029c72d74149f",
  "otc/3": "f7d40e61229858b0c1a9ea20c5ef82fb27952ddf6b1515bcc019595b7c6f0eff",
  "otc/4": "74c88f8fa548a4342f3f702d350069838f8cf5bbf615805a176788e85dd7d2b3",
  "woc/37": "98b3ae3c3e6bc09a09bbad03ae39ad8cb49cd3357878223a5fed53842686e7f9"
};
const oldBindings={
  "02645651-cd55-4bd0-8a4d-fa257270a0e0": "db266661-f783-4907-9e52-6963eec05431:front:3c7dd69b-d4ed-4cea-98b4-70492b91dcd6",
  "03a7e79f-625a-49ac-9cb1-e1fe5f51f5a0": "7923ef4a-b1be-4f6a-b17b-4eab101390de:front:9a20cf66-fe56-496e-adac-5ef0f156af25",
  "0ac72836-a656-4bdb-adc8-04cf20b77aba": "a0be9bb2-3234-4c6c-b8ce-0879b1f43003:front:f49e36a9-9e5c-4e31-ac83-4455a3af7fd3",
  "0fc98b72-d268-4ce5-93b4-57c812a24eff": "020de6d7-f5a2-4036-ad25-451e5977b4d4:front:8dff3532-f9a1-4c71-8f3a-07193b1f9bf2",
  "18df72be-07d2-4412-b36d-a45119763db3": "b8a0b967-3b5b-46f5-830b-5c8f1037784a:front:7de7c07c-9dc5-4654-b578-605300235f9b",
  "1ce8da0e-7822-4e8b-b073-5d4edcb38c59": "c027f369-e445-46a8-94ad-93396321295a:front:4f3ebdab-bc89-464d-9925-e70687a7c31d",
  "1db4440e-0107-434d-9d8e-77a11bc0245a": "92bf8f05-cbfd-42d8-8bc1-d7f2e46f9872:front:533bb873-a30b-49db-8902-bd44de944b46",
  "2a8a7696-b5d9-4378-9d5c-2c9007e4df63": "8d0da2f9-0e05-4a94-8d42-fd57d06b09ba:front:190d355b-590e-41ad-862a-37dd00ae9aa7",
  "307a859e-eb80-4af6-b731-92e4767b5100": "7a884166-de5a-43ba-8855-4999f39f2059:front:cc32c468-69f0-44da-8846-668681124df9",
  "3cba1ffa-9b43-41f9-a5ea-57cd48013c1c": "618a2272-62e0-4d0e-834d-7b81719eba12:front:f99a0b0d-e214-4273-9ccd-e8f0b33d410a",
  "3d99587a-7fb1-41fc-b7ea-1178f9625081": "97a84e9d-bfc4-4ca2-b1e8-908dba56ccdb:front:eba36c4e-6b7d-418a-933c-7e8a33d4f43a",
  "468e5d5a-01cc-4d01-88fb-ab556e2383cb": "d460a9e2-5a7d-4562-880e-45174be19a9d:front:15a5eb02-4797-4188-8428-ae95491ed690",
  "46900ec7-eb18-45c4-8e90-a48b665cfdee": "554df866-3dbb-4811-8573-6033481591aa:front:3600c1be-b0fe-4e14-b047-16bcde162ab9",
  "4a62293d-63a7-4038-b3e9-197bb2b9ec90": "76f5445a-5193-4794-8593-b44f961334b6:front:9fe3d42d-c123-4b1b-9fd2-769d0f9013a8",
  "53bd9149-e157-4f0b-becf-0b64f47dbad3": "de58fa4b-eeeb-4dc8-aab9-6521b15678cc:front:6316a243-b20d-4d1b-9199-bd8d04a4ce1e",
  "55e6c31b-f9e9-4e42-a875-985d99300d9d": "4e5e0b22-ee5a-4c19-be95-2f9bd50641bc:front:c8f54151-fc2a-4253-bca9-64dacf22b6fa",
  "5fea0781-e933-47ef-9414-92c8652a7778": "20f602b3-814f-406c-b7eb-2d1fc98f8cf1:front:d151b62b-6170-499f-9c42-94f5d8fa6b31",
  "6b913e79-a9f6-44d4-bb37-c4f6f66b8151": "8d6f82d9-5c5b-4c41-8857-c0936f2d894c:front:3a54592b-de4e-4216-b95d-9d6b6c354ab0",
  "7782562f-cd13-4770-930c-95ad4263f24d": "cb8d80c9-ed58-4f2d-aa8c-c383370c7f1a:front:6ae47cbf-4dec-423b-acaf-ba8e459b1518",
  "7fe19f52-ae23-4a23-800d-f3cf186279f2": "aaafcd69-6295-4d79-8e67-98df0c9bae88:front:dadb1ab3-5039-4270-b9a4-ef7300ec042a",
  "79e4242c-a53a-4287-976b-8e545888a1fa": "e7dfe47f-41fc-4071-9ad3-96cd8d9be52e:front:74887f49-96d5-4451-9be5-5d59a4e6e830",
  "7cf9f742-a662-46b3-84e1-1609177d0c8a": "5a9baafb-bffd-4e28-bbe1-b4154cd86bf3:front:40b0715d-10dc-46aa-8b2c-6f9a29c2d730",
  "8327b4b6-058e-448b-99ca-7d2de52d3b4c": "aaafcd69-6295-4d79-8e67-98df0c9bae88:front:dadb1ab3-5039-4270-b9a4-ef7300ec042a",
  "89b61123-b10f-4bcf-b5f9-1f302f9b22d1": "1f3c3365-7dc8-47e1-b304-2a09aa229292:front:af39ea85-a766-4664-acd8-9bf778013c9a",
  "8a325a92-522b-4f2d-a3dd-2a9eb56d1478": "cbe3a4e7-5dbe-4f58-8ee6-a1762b65acfd:front:342cc563-243c-4af2-bd2e-c7b376171dbf",
  "952cef59-bc7a-48e0-b05a-d9bdd6e05927": "a311daab-40dc-4433-9ed8-feab7c558bbf:front:858d7284-b211-41bc-b595-74ebd961da66",
  "968fb6d4-f4b9-4c8d-b296-fea002a8c003": "c4175a34-70bb-47e5-8406-efdc4d2cd079:front:a6e2488b-82b1-4590-aff5-1adb86b810aa",
  "97e0d6ca-eed9-4b57-a34a-0105c41b20b9": "62511d43-8eaf-405a-9c81-7bd593d3a01e:front:74aa3994-9785-41b1-8d1a-068259683aa7",
  "98e7fb9e-44c2-4fa6-8d81-895f909ea9b7": "39e32fdf-93bf-4390-8275-0d7d10ad7360:front:76552f9a-943d-47a6-8e30-94027d56adf2",
  "9c39b081-ad53-4c43-93f4-3a4ebb24299b": "9e597063-c077-4236-a9e4-b0721b24677f:front:d9b5963c-fa61-4fe8-b836-46ddd900c241",
  "a7a4f3bf-ab87-4732-827b-09f23fecf44c": "e7dfe47f-41fc-4071-9ad3-96cd8d9be52e:front:74887f49-96d5-4451-9be5-5d59a4e6e830",
  "a94a4760-cf43-4f27-96e1-be9d13611d99": "b5ae8016-92ed-4ae8-83a8-65068defc616:front:5ea2ac96-af25-4da0-8359-18e51a39e74a",
  "bfd53428-56c3-4c99-828d-665e3c2d15a8": "129476ae-9dab-4e04-8e8e-f249afd56ff9:front:aa2f3db9-0fa4-47a2-b311-ed629ee4df86",
  "c0629894-0b72-4abe-9771-03becfdb241c": "3dc43ffe-f6b0-4cdc-86b3-01c0f41df0ae:front:ea047d42-16bb-4e2a-bd0f-e259d46c7c59",
  "c8af5a2b-b87e-4ee2-88bd-f80670559875": "6c044dd1-8938-4d62-a7b2-e2298de08f70:front:e6b1f4d4-572e-4994-b81e-057a333291e4",
  "cabf4bdb-160a-4d0e-aa07-87bb74aef34a": "ed43f1f9-ef96-47bc-8a54-e59154319f9d:front:8360b99a-52ff-4477-b065-59645490aba8",
  "de4ef78d-ba5e-415e-9684-816464c5611a": "f7f435bc-1716-4412-9505-a1f2f2d83d08:front:77039fe6-1675-4906-ad6d-8d4cdf10caf5",
  "df9da428-3af7-4027-b3f0-9138d953c37b": "027989e7-20c4-4773-b6b4-20337cc5fe8c:front:2608605d-d1e9-480b-b4eb-0b2aedabc763",
  "e97f7f80-51f0-4366-a094-ee75ce03adb4": "9b0af3ad-1b4d-4480-af91-fe9baee5d1c5:front:bf770173-0598-4ad3-92ee-ab2463934634",
  "ed4f107a-ce90-464c-8be0-eb6c1db0f80f": "22f0dbbb-9d8d-42bc-8903-fc0b65e00952:front:668a97ac-16b4-4dd2-9829-9a8c1c9070fa",
  "ef099f25-2b0b-4028-8490-fbc859e35f6c": "cb8d80c9-ed58-4f2d-aa8c-c383370c7f1a:front:b69b4245-169d-4156-ac17-39a0cf7a6284",
  "f2d563b1-f03b-4ce3-9de0-05dab257b67c": "3ef03540-b538-466d-aa3c-da6750117ba4:front:8334124b-b796-4985-aa5a-cd1508bc95c3",
  "f4542e4f-2fb7-4036-aefc-291f5c010ca8": "50120e90-2fdf-43c1-93e2-2230ee4e63fc:front:d011d1bd-5a5d-4238-9008-1df5a4b40826",
  "f4b46b1f-0cfe-42cc-aac5-e6912b2f9fd2": "31cb87bf-1020-4fd5-95f7-8ecb197d823b:front:15a7faea-6d44-4830-8985-b56c21a79ef4",
  "f82bb486-7009-4b53-973f-477fc13ad7e7": "f47e4c56-0a0b-422d-bf3d-7a20ee289f15:front:e073511f-889e-4b8e-a9eb-9e5dd0bc078e",
  "f85dac5a-c6fa-4a86-9fe3-7a17db06f07c": "3ef03540-b538-466d-aa3c-da6750117ba4:front:8334124b-b796-4985-aa5a-cd1508bc95c3"
};

test("44 new clean exact archival faces require separately verified matching publisher assets",()=>{
  assert.equal(Object.keys(sources).length,44);
  for(const [printing,sha256] of Object.entries(sources)){
    const row=registry.reviewedAssets.find(r=>r.printing===printing);assert(row,printing);
    assert.equal(row.sha256,sha256);
    assert.equal(row.publisherCollectorNumber,printing.split("/")[1]);
    assert.equal(row.publisherArtist,row.artist);
    assert.equal(row.publisherEvidenceKind,"official-gallery-card-image");
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert(row.publisherVisualNcc>=.90&&row.publisherVisualNcc<=1);
    const batch=registry.firstPartyBatches[printing.split("/")[0]];
    assert((batch.publisherEvidenceUrls||[batch.publisherEvidenceUrl]).includes(row.publisherEvidenceUrl));
    assert.equal(catalog.printings[row.sourcePrintId],row.oracleId+":front:"+row.illustrationId);
  }
  const newArchivalAliases={
  "095b6fd9-d0e5-4026-895a-851a462cbf90": "frf/87",
  "11ef4c48-978c-41f5-b347-230433326f7c": "dmr/166",
  "17188ab9-0fd1-43af-be3b-6e37c55cda9c": "dmr/206",
  "1c0a3c92-826e-491a-8e80-7861e5b199c2": "dmr/198",
  "27600b4d-ade5-428a-8eb7-d7c387573a91": "dmr/196",
  "2f75fe15-5499-4dfe-917d-adfeccd6838a": "dmr/187",
  "4ef603c2-b09c-40e9-b3ab-fceb4964aafd": "dmr/110",
  "6b989b3f-2eec-4593-ac39-daa8e9ca0daa": "dmr/200",
  "7f40d25a-6966-4a5c-83d8-01d37a8379c6": "dmr/12",
  "a62b7671-efde-40b2-9cb1-76339d614d29": "dmr/133",
  "e3e5de65-5b64-4a32-8c7c-8a7c84f406a8": "dmr/205"
};
  for(const id of Object.keys(unsuitable)){
    if(Object.hasOwn(newArchivalAliases,id)){
      const source=registry.reviewedAssets.find(row=>row.printing===newArchivalAliases[id]);
      assert(source&&source.clean&&source.sourcePrintId!==id);
      assert.equal(catalog.printings[id],source.oracleId+":front:"+source.illustrationId);
      continue;
    }
    if(id==="8a30fe7c-3c6b-4d05-adb7-9f87df29cd3b"){
      assert.equal(catalog.printings[id],"a34b7416-cfe3-4a1e-a8c1-a3056b747519:front:2f24da4d-3bdd-4bbc-95bc-4bafbce23f50");
      assert(registry.reviewedAssets.some(row=>row.printing==="chk/175"&&
        `${row.oracleId}:front:${row.illustrationId}`===catalog.printings[id]));
    }else assert.equal(catalog.printings[id],undefined);
  }
});

test("43 explicitly corrected framed sources and all 46 former bindings remain intact-card fallback",()=>{
  assert.equal(registry.visualRejectedAssets.length,43);
  assert.equal(Object.keys(oldBindings).length,46);
  for(const row of registry.visualRejectedAssets){
    assert.equal(row.asset.sha256,corrected[row.printing]);
    assert.equal(row.reason,"printed-frame");
    const key=row.asset.oracleId+":front:"+row.asset.illustrationId;
    assert(!registry.reviewedAssets.some(r=>r.oracleId+":front:"+r.illustrationId===key));
    assert.equal(catalog.assets[key],undefined);
    assert.equal(oldBindings[row.sourcePrintId],key);
  }
  for(const id of Object.keys(oldBindings))assert.equal(catalog.printings[id],undefined);
  assert.deepEqual(catalog.coverage,{approvedExact:2827,approvedIdentical:4320,eligiblePrintings:12158,held:3850,missing:60,uniqueIllustrations:6087,unreviewed:1101});
});
