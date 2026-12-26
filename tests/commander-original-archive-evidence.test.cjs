const test=require("node:test");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const registry=require("../data/commander-artwork-rights.json");
const catalog=require("../data/commander-artwork.json");

const expected={
  rows:145,
  bindings:218,
  sets:{all:3,hml:13,ice:3,leg:52,mir:12,ody:4,pcy:4,pls:2,ptk:25,rav:7,tmp:5,tor:4,tsp:8,wth:3},
  digest:"0819bdfdfdf84d249d88bb96dacbb7c7b93f8f86e1b55200c15422119076d8ef",
  coverage:{approvedExact:2965,approvedIdentical:4373,eligiblePrintings:12158,held:3850,missing:60,uniqueIllustrations:6087,unreviewed:910},
};
const sets=new Set(Object.keys(expected.sets));
const chroniclesAliases={
  "4874388e-0227-4b89-a986-d86c14482c81":"leg/225",
  "58ab11d1-5536-4a4d-a324-bce236358f58":"leg/258",
  "8ce912d9-406b-4eba-97be-3bf1d425ee05":"leg/220",
  "21fa636b-8ce8-40b6-a4d0-3191a664bd92":"leg/270",
  "ac77e867-939e-49fb-ae1a-9c1dd5e54a9a":"leg/269",
  "e298291d-8e96-4676-8b6f-daf6fd290b57":"leg/264",
  "4e9df135-4449-42ff-868b-56b1f702aca6":"leg/260",
  "76a0b7cc-0889-4980-a23e-6f5088b374f8":"leg/245",
  "e85e54f3-012b-460f-a6f9-d0242a174adc":"leg/224",
  "d20a0b5a-2a04-4cce-83e4-2d65ef9399df":"leg/218",
  "eef9d043-c9ab-4215-acfc-9065250513d1":"leg/265",
  "2f2f3b3e-63f3-4cab-aa95-030990157ed5":"leg/236",
  "c7ea7454-c715-4d6d-8e46-cf5acaf397f5":"leg/259",
  "c87cecd6-ea9d-4515-890c-262bb15e9f37":"leg/256",
  "b2617094-1216-4541-8057-34568defe3a1":"leg/244",
  "a9c5dbc6-b0c5-4ae2-8c23-a26524fee543":"leg/219",
  "0ea81883-7cd6-4443-9733-39d25cc64328":"leg/247",
  "05362cde-3b0b-4a8d-9875-675cfac52e4a":"leg/246",
  "f2a26496-b4c9-4a29-9a85-26e217deafa2":"leg/226",
  "d282cac6-2cc6-4384-a4b9-06763eb4a706":"leg/238",
};
const mismatchedVariants=[
  {id:"fbbfeb32-1654-4bf6-9a38-891f1a03e02b",printing:"pls/107★",multiverse:29292,resource:"09ACD12BFEB350EEEE823F9D0554B226A72EADF06FBADFA6B6366E40979DC871",publisherSha:"01851342eed49c3c9cc52ab45c5f6ab6d23f34f29b8153a9e9a8e6d3fe961adb",sourceSha:"77b881c03765bcf940d3c724e899408322568df884f183f299a9fa51e6d7d64e"},
  {id:"6cdab0f9-7208-4555-b509-e61773ebc1f9",printing:"pls/74★",multiverse:29291,resource:"FD707C8F833E81D3180CC219E1885BE0524A857094C8E12ACEBCD6B012E47F93",publisherSha:"90b1abb18103d77ff26c94732451802096174bb7a994d62aabdc120847a7d5a1",sourceSha:"b1428030b3c89ba01a060decc07c4ddfbf42e082b4ab3b93e510dbc1ad93f64e"},
];

function rows(){
  return registry.reviewedAssets.filter(row=>row.scope==="documented-first-party-gatherer-cover"&&sets.has(row.printing.split("/")[0]))
    .sort((a,b)=>a.printing.localeCompare(b.printing,undefined,{numeric:true}));
}

test("145 combined first-party archive sources retain positive Gatherer identity and immutable art bytes",()=>{
  const reviewed=rows();
  assert.equal(reviewed.length,expected.rows);
  const actualSets={};
  const canonical=[];
  const keys=new Set();
  for(const row of reviewed){
    const set=row.printing.split("/")[0];actualSets[set]=(actualSets[set]||0)+1;
    assert.equal(row.sourceRecordUrl,`https://api.scryfall.com/cards/${row.printing}`);
    assert.equal(row.approvalEvidenceUrl,"https://company.wizards.com/en/legal/fancontentpolicy");
    assert.equal(row.publisherAssetUrl,`https://gatherer-static.wizards.com/Cards/medium/${row.publisherResourceId}.webp`);
    assert.match(row.publisherEvidenceUrl,/^https:\/\/gatherer\.wizards\.com\/[A-Z0-9]+\/en-us\/[0-9]+[a-z]?\//);
    assert.match(row.publisherResourceId,/^[A-F0-9]{64}$/);
    assert.match(row.publisherAssetSha256,/^[a-f0-9]{64}$/);
    assert(row.publisherVisualNcc>=.82&&row.publisherVisualNcc<=1);
    assert(row.publisherAssetBytes>500&&row.publisherAssetBytes<=20*1024*1024);
    assert.equal(row.credit,`Art by ${row.artist}`);
    assert.equal(row.copyright,"© Wizards of the Coast LLC");
    const key=`${row.oracleId}:front:${row.illustrationId}`;
    assert(!keys.has(key),`duplicate archival key ${key}`);keys.add(key);
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.deepEqual(catalog.assets[key],{oracleId:row.oracleId,face:"front",illustrationId:row.illustrationId,url:row.sourceUrl,artist:row.artist,credit:row.credit,sha256:row.sha256});
    canonical.push([row.printing,row.sourcePrintId,row.oracleId,row.illustrationId,row.artist,row.sha256,row.publisherAssetSha256,row.publisherMultiverseId,row.publisherResourceId,row.publisherEvidenceUrl,row.publisherAssetUrl,row.publisherCardNumberVariant]);
  }
  assert.deepEqual(actualSets,expected.sets);
  assert.equal(crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex"),expected.digest);
});

test("the reconciled rows retain 218 exact-or-identical bindings without treating a reprint as new art",()=>{
  const reviewed=rows();const keys=new Set(reviewed.map(row=>`${row.oracleId}:front:${row.illustrationId}`));
  assert.equal(Object.values(catalog.printings).filter(key=>keys.has(key)).length,expected.bindings);
  for(const [printing,source] of Object.entries(chroniclesAliases)){
    // #777 had already independently approved these exact illustration keys
    // using Timeshifted printings; preserve its canonical source choices.
    const concurrent={
      "c7ea7454-c715-4d6d-8e46-cf5acaf397f5":"b8aac8e8-4588-4cb9-8b95-5c4abab1c48b:front:55fdeae4-ad98-4355-9402-f5e04677e863",
      "05362cde-3b0b-4a8d-9875-675cfac52e4a":"e26bf6a9-b31c-4bc0-b55b-c01f2f69be6b:front:8e6baed3-3534-4c54-8fde-3f8c9bde0027",
    };
    if(concurrent[printing]){
      assert.equal(catalog.printings[printing],concurrent[printing]);
      assert(catalog.assets[concurrent[printing]]);
      continue;
    }
    const row=reviewed.find(candidate=>candidate.printing===source);assert(row,source);
    assert.equal(catalog.printings[printing],`${row.oracleId}:front:${row.illustrationId}`);
  }
  assert.deepEqual(catalog.coverage,expected.coverage);
});

test("two Planeshift star variants with mismatching official assets remain exact full-card fallback",()=>{
  for(const evidence of mismatchedVariants){
    assert.notEqual(evidence.publisherSha,evidence.sourceSha);
    assert.match(evidence.resource,/^[A-F0-9]{64}$/);
    assert(evidence.multiverse>0);
    assert(!registry.reviewedAssets.some(row=>row.sourcePrintId===evidence.id||row.printing===evidence.printing));
    assert.equal(catalog.printings[evidence.id],undefined);
  }
});
