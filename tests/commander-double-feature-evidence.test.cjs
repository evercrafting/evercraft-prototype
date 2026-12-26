const test=require("node:test");
const assert=require("node:assert/strict");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");
const expected={
  "1": {
    "id": "9c5743e9-7fae-483a-b591-496afdd905f2",
    "oracle": "38515f89-348b-4cf3-b7bd-1f6fe4ce2fba",
    "illustration": "a9cc5386-b22a-419f-8f60-79d8c3cda965",
    "artist": "Bryan Sola",
    "sha256": "c246249d23d08ed15a97287115a4eceb8668da024b1148044317c1921b9f96be",
    "publisherSha256": "17a8992c7e927fa4c721df9778f0385ff22ef265e507b157129322eb36aa35cb"
  },
  "59": {
    "id": "1c3790eb-456f-4118-be54-9ceb51087e71",
    "oracle": "f224db3d-cdd2-43f2-b625-4b861efa6449",
    "illustration": "c7d38884-8308-4dc8-96fc-992eea6f9133",
    "artist": "Ekaterina Burmak",
    "sha256": "48ea0c418b79760b6b3cfb6e425cafb252840882b4ec93de8b50bbc448bec231",
    "publisherSha256": "8746ca234b7b5fad1b0590ba994990c6a65abf1556f6adf757d9b87034073bd1"
  },
  "103": {
    "id": "ed32d175-2120-42b3-85f8-d8869f37efd4",
    "oracle": "f1354b1b-896c-4492-b0c0-3dd07c6d3917",
    "illustration": "dc8a40c4-0fd5-4d30-89b2-7a2661f5f2bb",
    "artist": "Yongjae Choi",
    "sha256": "f37c5337aae78b20d162907e5f9be6c10f0dc051aba63ed4dc8b11ce6891fc29",
    "publisherSha256": "8e9c64fd4c71f16faf83bf88acef1d58cafc301dde2d560a440dac5ea76eec87"
  },
  "108": {
    "id": "92218f51-5b3f-4c4f-b472-7c03daaccc03",
    "oracle": "fb3defc0-c93a-4423-9ff9-c399f8a8ef1f",
    "illustration": "24022e46-75d4-437b-a782-507a03d15762",
    "artist": "Yongjae Choi",
    "sha256": "c89cfda6650a83d95c19eeae5ab3847021b099e6c17151df0a58b90e65045998",
    "publisherSha256": "5794565bbf9f51a133fd50bace4cc0de700ddf475117230fd2eea1944a2bf3af"
  },
  "109": {
    "id": "439d4cd6-afca-46d3-8850-898cb9212a26",
    "oracle": "20d0df30-013c-47c0-b70b-d628d427d30b",
    "illustration": "dcd6557c-5206-40da-85d3-f8ded13aebe9",
    "artist": "Yongjae Choi",
    "sha256": "bce4b6cd69f4e862755ab27527f5b482eaffe8f1cedf504493239ddd6a69d3cb",
    "publisherSha256": "a2f9217e9ac876dad9ba792255708216d641c286227cc36590653f4fcbfff064"
  },
  "197": {
    "id": "03182a2d-d7b4-4449-b93e-580cf9bb8dd2",
    "oracle": "4e07a0b3-f340-4ed1-a8a9-c25fe6f37fb3",
    "illustration": "da9b9173-ce32-45e5-b18d-1b9881e95cf3",
    "artist": "Igor Kieryluk",
    "sha256": "d833e5c59c6f61e085648f72ab3a071503ef11911cc038f0a324ea89e60becb7",
    "publisherSha256": "fd182ea42eb69b4b1ea378798953dd2ac7d52798028b8387fddad2af2bd5ada8"
  },
  "217": {
    "id": "4df8d711-09e3-43e5-b59e-ea6a92cae726",
    "oracle": "45802eb2-6848-416c-95e0-c1c1ea0620d0",
    "illustration": "f22d6e87-12c2-4909-b4c7-311252fb9235",
    "artist": "Chris Rallis",
    "sha256": "2460dc4429d7f8bce5d4f13b44c583774476a569e1e65f33186cfdd53cb3551c",
    "publisherSha256": "4674329a21dd1c98bed0bff0b60b04fbd9d3624d1b337358b2acb93b54e95f9f"
  },
  "223": {
    "id": "37fd06c9-0656-43b3-93ab-ca378f3065a7",
    "oracle": "d74a2cbf-4d13-401d-9b3f-bfbde4942afd",
    "illustration": "0f7e8dfb-22f6-4d18-98a0-3b9dbb72ca75",
    "artist": "Justine Cruz",
    "sha256": "5db29051973fe4ba5e61cd7eaa11213b7092b93798e89dea82b73ba930ba7e53",
    "publisherSha256": "2a00ed746d840123640507b577c352597f8da636c79b4b6ee77f608fa0a72fff"
  },
  "230": {
    "id": "aabae294-a975-4950-a62d-f4a07b9b0724",
    "oracle": "6c728edd-ab67-44ce-b19d-aa98dfce68bb",
    "illustration": "4121cac2-d68e-4858-91c1-30798cb62e0a",
    "artist": "Bryan Sola",
    "sha256": "79da56536026c0737c7fc7d70a2fcd4f939e1384bbf774c051abed661d1f53ea",
    "publisherSha256": "772f9184d54b1569d8e378e5c6a430a3331f29d7e85de44b594b3490b613200c"
  },
  "232": {
    "id": "471c2172-b4a7-4828-b9db-d51adf3606a8",
    "oracle": "efcaadbe-24e3-4dfc-b08c-a910f003d427",
    "illustration": "2d041b0f-7402-4bba-b90a-dda19895b402",
    "artist": "Dmitry Burmak",
    "sha256": "3fc2f1dfb402200c577618c40ca2830e9439286ff55a5ee77f5f4e94f79e2074",
    "publisherSha256": "aec50356e3ce1876e56f6ae1b2e49fbd7024cfdb59ef4e54d6aadd0acc1bf3a2"
  },
  "233": {
    "id": "61a15b38-30f9-4d8e-9511-57a1c11304d0",
    "oracle": "f6f684f6-0c8a-4676-ba4e-d3e064293128",
    "illustration": "414850a4-c30f-4653-aafa-7d675feb7d49",
    "artist": "Ryan Pancoast",
    "sha256": "c3966258ab1381ccc4dfb2f476fc14384d444aa4ba6b69997e3223db3939370d",
    "publisherSha256": "eb29cec5fcc5a17a6484b90cc74a272687fde3d663a22aa61cc15021f9f77d5d"
  },
  "234": {
    "id": "a1300687-7f19-4337-a03c-b9937fb19ee0",
    "oracle": "1d85eec2-80db-466c-bd48-d2a12866e8bd",
    "illustration": "0624b2ef-7aae-4c29-9cf1-a83c942212c9",
    "artist": "Jehan Choo",
    "sha256": "e1e1bd225435ca77d04d44e34cf25cd6792b79fda2d4ac8bf54c18bd0e0e56b4",
    "publisherSha256": "b32dba430d2e97bb3a5712c82f577b1191500dbef7967226dd2c3b9cbf86f15a"
  },
  "235": {
    "id": "a71f079c-9e92-4e66-9f76-4c26b25de8ad",
    "oracle": "21971c8b-ff9b-40f8-8c9a-93d26c2615b7",
    "illustration": "d0536d9c-e786-4747-8a22-0079f3eb54f0",
    "artist": "Francisco Miyara",
    "sha256": "2a79ec6ec895ef9cbf7e0e06c0760472251e721b4968dff84430d40adbf0ed33",
    "publisherSha256": "7dd0d556b5522afca094a836784605d91ae9ba313d5bfb964efee267fc8a6bee"
  },
  "240": {
    "id": "71af51dd-80dc-427a-a3fa-63d809580fde",
    "oracle": "24919141-82d2-42ad-963c-e53511a868b3",
    "illustration": "85ccf2d5-4824-4d50-a21f-4a19731c9332",
    "artist": "Howard Lyon",
    "sha256": "30f77941b87484e05ff422bdc3c46426a5ea428703249db5e5d796ea2f25874e",
    "publisherSha256": "f977176d5374ac559ee9cbd2389ffb7392ca5e3d65c95643544fe209baaa7583"
  },
  "242": {
    "id": "05c107dc-f915-4d29-a80f-9383c4564014",
    "oracle": "cee836f1-87a4-43db-a6ea-55575a4ce781",
    "illustration": "dcee18bc-3776-4664-92df-4313c12418d7",
    "artist": "Nicholas Gregory",
    "sha256": "954bcf7766cf8188dcd37ff98ce0a586a3e99393294a7fc370fc25a34ffe8f34",
    "publisherSha256": "c541dd7435f14d501872aa24ce652d2e42f36c243ac4c3e7a041dad6af4ba2b1"
  },
  "248": {
    "id": "2e2fbba8-1627-48d1-9b09-d314fddc5466",
    "oracle": "a9ab17ce-ba07-4ce8-99f9-9c4c633957f7",
    "illustration": "da9a8774-9286-438d-9401-6ef4f9c1c9af",
    "artist": "Kieran Yanner",
    "sha256": "d0e5efa9d044b6a265b8f10205fd8fdf3e105f44c9a01ed9ea16a659b107c7cb",
    "publisherSha256": "fff6a9d98bde9343d0b644792420792c36cf80e4ea38e2915d80104a5057b067"
  },
  "288": {
    "id": "e45300aa-02c4-4d4d-bf6d-e5d9342b471a",
    "oracle": "493b2820-c250-48bd-9f3c-e1b5639ee101",
    "illustration": "7afdf8a0-edd1-4e2d-8f06-48f6dd6ce4ed",
    "artist": "Manuel Castañón",
    "sha256": "4c79f635b5f8d7e04fa558e12d6144f2c22419d2d3a32f7a0f5b1bb91508dfa2",
    "publisherSha256": "8aa9c9475c5861e0f263621feb269a7cfd24f8772f42d31ed097f63d76fa9417"
  },
  "305": {
    "id": "1e779d22-d3d1-4db7-80d7-5cf35ba34625",
    "oracle": "9b7f1d05-707c-4ed3-9f0e-8ced1232c2ee",
    "illustration": "f60e3bc8-b1fb-4ed6-890b-56b8cfd6ae21",
    "artist": "Magali Villeneuve",
    "sha256": "07deb97ad699de7b30e5256d5dafbeb5e4e56d68f08dc4ef3c25f5643c2e1372",
    "publisherSha256": "b765a3423d3dbc2f94d52cba798072ce321a70b832cba8e40e9c233ca1fecf02"
  },
  "328": {
    "id": "cd93a0d6-b148-4252-9245-d2a2adcabf12",
    "oracle": "0a0743b0-07c2-4e11-8b30-6b1b8156bdd0",
    "illustration": "5f430422-4a9e-47c0-be00-5bbd5b4882a7",
    "artist": "Bryan Sola",
    "sha256": "b5a2f1ea8deabed4e3d992d0483ca7d1f485dc73ae883e7b9d8b2c54e9ddc2b6",
    "publisherSha256": "811e3eed1047a1188a7067d3e99f99884d9c2d3b6b47c6239ebedbe2ee02d689"
  },
  "332": {
    "id": "823a764f-76b5-4340-bdaf-df9ca1d0ffd2",
    "oracle": "16d2a56a-7181-4ef3-866b-10dd8615d9e9",
    "illustration": "aeb16d39-4f25-45f0-9dd4-e06250e59b15",
    "artist": "Aurore Folny",
    "sha256": "9f8cffe699159589f3d9502bea98501ed4b463c9727f2d2c25382e850f7bcfc1",
    "publisherSha256": "abe70fbe7b4b68388343d643c5365b79ee1008bbcc16699ada02ca5513f5d4c5"
  },
  "386": {
    "id": "f52805c6-d226-4e7b-8c3a-767ed522739e",
    "oracle": "0c0845c3-f4b5-444e-8f42-da0c7dbf2841",
    "illustration": "d3ec2f8b-35ec-4987-92f8-0d5cfa3308f3",
    "artist": "Billy Christian",
    "sha256": "1efa765f9fab222b43c3ffe3185abd4729d0b52ffa71a23f03833b2343805b51",
    "publisherSha256": "9cf7dff1485a491d1b8d29bace8f5ab144b0eefc65a51fb2dba46ef3c91750d5"
  },
  "399": {
    "id": "3bf11c3b-53ff-4b22-97a4-45b5f00cc7a3",
    "oracle": "c71b2325-bde6-4364-a93b-8477ffeb25d8",
    "illustration": "5466b4bb-b4db-49c3-ae81-048788469895",
    "artist": "Simon Dominic",
    "sha256": "d344bc65a42d8553f1d59b28a40fc515b5320199c0d430f53432a3aa4ff30f8c",
    "publisherSha256": "2bc2c971d3af520fa111863517a574e8969cbc4df617f71b585ebf86130ddbac"
  },
  "498": {
    "id": "b81584cd-0624-4524-9426-35f1a1ef60ea",
    "oracle": "1829f1dc-1fa9-4361-b318-d4dee280e6fd",
    "illustration": "33536eca-41b7-4e2e-8e8e-66fcfa590f6c",
    "artist": "Yongjae Choi",
    "sha256": "7cd72169082711ba1fcfc4e205ae1d6e3e02ca22aa22da4e2ce98ffa86af43f0",
    "publisherSha256": "42b191f3022b3c965707fe4fd4faa49448394fff5afd59dc12e98a94fb5e534b"
  },
  "502": {
    "id": "680ce9a3-b47a-4f79-8254-f0935266b467",
    "oracle": "2cef4171-8151-4ee9-83a7-bcb5116451bf",
    "illustration": "884f5cce-17a9-4366-ae1d-57b4315335ad",
    "artist": "Marta Nael",
    "sha256": "bb9c66acef8e966799f7005b42add40a1f6bef6538c34ab0a4a71b8a36009356",
    "publisherSha256": "3edf2fb2130fd34f6f10ba89cd87262834a2645557cbf32a8504407b827fa197"
  },
  "503": {
    "id": "78f57a41-e9a6-4f71-92a0-46c4534c8fca",
    "oracle": "96cb97ca-4ce0-4d33-86fb-4db4ce1956be",
    "illustration": "e1d43ca0-3d1d-4680-b687-5d1de6bfd0b6",
    "artist": "Volkan Baǵa",
    "sha256": "26d8a15f56077ff084be9eed24f0e55b31028e42854d82c9f6222a88359ceccc",
    "publisherSha256": "86a6fa88173378da04ac46c5b54b3b54b57f3dfb16cce733f40bc0feb383e296"
  },
  "504": {
    "id": "a27292d6-1733-4d83-8ebd-2148aaacdb35",
    "oracle": "a0380b63-58ef-4545-beec-6ad307bbc21b",
    "illustration": "6a46d196-0905-4add-975c-fb392c9d8708",
    "artist": "Ekaterina Burmak",
    "sha256": "3e15f81d6b056167293e3e4c545d02f577da5d04d8db96d0f461094b9e411436",
    "publisherSha256": "d00fd054f12281392b6cc48e7ca85aebb37941e429e04124f2b008d3d19b69be"
  },
  "505": {
    "id": "df0b444e-6128-4257-b8f9-3567ca9580c0",
    "oracle": "53029460-50a0-4934-8fa9-0271517cd5d0",
    "illustration": "6ae2ee5d-160f-40b5-9fd6-4cf58c9b28c9",
    "artist": "Simon Dominic",
    "sha256": "fc60720949013850ca1c38b421c47a54fef4567714c75bd0749c414c3410bd8c",
    "publisherSha256": "71052bcb38dda268c4a9269df71aacc0a904a47ed23669e1013e3e1460bde30e"
  },
  "506": {
    "id": "597e70d7-843c-4588-9b51-f2b9b5f5a1e6",
    "oracle": "b347be2d-9aa1-42a9-b652-8fb032832f09",
    "illustration": "7906c93f-1684-43ce-bf40-b891d3fe04e2",
    "artist": "Jason Rainville",
    "sha256": "f1c2a8e1fcc7e56384aa403806236c1d0a3e79748538cea7711da65713138977",
    "publisherSha256": "e3ed3272a14247e4a38ed2777baa1c26525a0ebb8123b06c05db008432d5a74a"
  },
  "510": {
    "id": "e3a463f6-975c-4bba-8dc1-5cf0ff874bb4",
    "oracle": "690f79f3-e6a5-4542-8401-61a9bf645d55",
    "illustration": "438fce75-c7ce-4459-a29a-368d79130041",
    "artist": "Chris Rallis",
    "sha256": "ed55dbd8fdd7b4432d61c06a750da8cd630dfdf6709d3c9b5c2f1684ee268c50",
    "publisherSha256": "467d26e0695f4b364f7075e7e129067fea339f179ce53a22a922c9a18097489b"
  },
  "511": {
    "id": "2bda3765-c56f-4b27-83f8-d01e16265328",
    "oracle": "8f5ffb0b-0585-4a37-8048-eda53990d1dd",
    "illustration": "5a3aa8c2-7688-49c0-a516-0981033b52bd",
    "artist": "Greg Staples",
    "sha256": "38660479a3a2dbb94532f856525ea26a44bd49b6da4b28be2ede22dd34397469",
    "publisherSha256": "85c991f604c0601e35e6784831248bf8a89ceeba295a435348c87707bf24a716"
  },
  "512": {
    "id": "2b3b9c19-c563-4c83-a586-3d7a8b081b64",
    "oracle": "8922a91e-3d15-4351-8d77-e0d6bc4de82e",
    "illustration": "91d2089a-f5d2-42cf-9cee-e8e0fc14005c",
    "artist": "Anna Steinbauer",
    "sha256": "7945e20ddf5197464ddc04f1a5177fd6d9545390be344f9e26599992677dc8b2",
    "publisherSha256": "9ab9736d9af6dfc009d8d53b62499393a344d9e8e2bbfca1a101f858e9b7b326"
  },
  "513": {
    "id": "348f80f6-a5e2-4c01-a368-1ce935af8212",
    "oracle": "70d7d1a7-9d39-44ec-a4ea-a70ffa453d23",
    "illustration": "6edd5ebe-fa9b-448c-9e5a-d0b97208bc7c",
    "artist": "Matt Stewart",
    "sha256": "1d09661c0aa1424ea775dbea6bf7d654f5eae1e25fd4bd4d706845d2a035fd9e",
    "publisherSha256": "90768c9d359a82cc6bb20c1ebe43ae8baed69c0935a99c3fa14653273af63dcf"
  },
  "516": {
    "id": "e52fbb3a-f366-4c78-a617-3abbe08c4f47",
    "oracle": "2cb96408-9195-4e41-ad9a-f8c74fbad083",
    "illustration": "bb2d2f4c-753b-4721-a1c5-272617bdd250",
    "artist": "Justine Cruz",
    "sha256": "b3da7a7f1d05ff6e4f2b02ae1f3ecbe3ded835621098945d777ea877304bfe2a",
    "publisherSha256": "69ab7377210eac6c7a94fe2e7653d6f7f0bf13770992387bff4a11359d009867"
  }
};
test("33 exact Double Feature monochrome artworks preserve original printing identity and source bytes",()=>{
  const rows=registry.reviewedAssets.filter(r=>r.printing.startsWith("dbl/"));
  assert.equal(rows.length,33);
  assert.deepEqual(registry.firstPartyBatches.dbl,{
    basis:"wizards-fan-content-policy",
    publisherEvidenceUrl:"https://magic.wizards.com/en/news/card-image-gallery/innistrad-double-feature"
  });
  for(const row of rows){
    const collector=row.printing.split("/")[1], fixture=expected[collector];assert(fixture);
    assert.equal(row.sourcePrintId,fixture.id);
    assert.equal(row.oracleId,fixture.oracle);
    assert.equal(row.illustrationId,fixture.illustration);
    assert.equal(row.artist,fixture.artist);
    assert.equal(row.sha256,fixture.sha256);
    assert.equal(row.publisherAssetSha256,fixture.publisherSha256);
    assert.equal(row.publisherCollectorNumber,collector);
    assert.equal(row.publisherArtist,fixture.artist);
    assert.equal(row.clean,true);
    assert.equal(row.publisherEvidenceKind,"official-gallery-card-image");
    assert(row.publisherVisualNcc>=.90&&row.publisherVisualNcc<=1);
    const key=fixture.oracle+":front:"+fixture.illustration;
    assert.equal(catalog.printings[fixture.id],key);
    assert.equal(catalog.assets[key].sha256,fixture.sha256);
  }
  assert.equal(catalog.printings["3d7b401f-79aa-4584-b42b-e81e15c7065b"],undefined,
    "DBL/246 below exact comparison threshold stays intact selected-card fallback");
});
