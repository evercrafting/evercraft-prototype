const test=require("node:test");
const assert=require("node:assert/strict");
const {webcrypto,createHash}=require("node:crypto");
const load=import("../artwork-discovery-policy.mjs");
const now=Date.parse("2026-12-30T08:00:00Z");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
function fixture(overrides={}){
  const source={updatedAt:"2026-12-29T22:23:56Z",sha256:"a".repeat(64)};
  const shard={schema:1,set:"fic",sourceSha256:source.sha256,exclude:[id(1),id(2)],deferInReleased:[id(2)],...overrides};
  const bytes=Buffer.from(JSON.stringify(shard));
  const index={schema:1,source,sets:{fic:{count:2,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")}}};
  return {index,bytes};
}
const opts={now,subtle:webcrypto.subtle};
const row=(i,lang="ja",set="fic")=>({id:id(i),lang,set,price:2});
test("verified exact foreign exclusions; English, unknown and unlisted rows retained",async()=>{
  const {verifyArtworkDiscoveryShard,admitArtworkBrowseRow}=await load;
  const {index,bytes}=fixture(), token=await verifyArtworkDiscoveryShard(index,"fic",bytes,opts);
  assert.ok(token);
  const rows=[row(1),row(1,"en"),row(3),row(1,"ja","fin"),{...row(1),lang:null}];
  const before=JSON.stringify(rows);
  assert.deepEqual(rows.filter(r=>admitArtworkBrowseRow(r,token,{now})),rows.slice(1));
  assert.equal(JSON.stringify(rows),before);
});
test("released view retains foreign printing if representative is future",async()=>{
  const {verifyArtworkDiscoveryShard,admitArtworkBrowseRow}=await load;
  const {index,bytes}=fixture(), token=await verifyArtworkDiscoveryShard(index,"fic",bytes,opts);
  assert.equal(admitArtworkBrowseRow(row(2),token,{now,scope:"all-art"}),false);
  assert.equal(admitArtworkBrowseRow(row(2),token,{now,scope:"released-art"}),true);
});
test("stale, partial, wrong set, forged and corrupt shards cannot hide anything",async()=>{
  const {verifyArtworkDiscoveryShard,admitArtworkBrowseRow}=await load;
  const {index,bytes}=fixture();
  const token=await verifyArtworkDiscoveryShard(index,"fic",bytes,opts);
  for(const result of [
    await verifyArtworkDiscoveryShard(index,"fin",bytes,opts),
    await verifyArtworkDiscoveryShard(index,"fic",bytes.subarray(0,-1),opts),
    await verifyArtworkDiscoveryShard(index,"fic",bytes,{...opts,now:now+3*86400000}),
    await verifyArtworkDiscoveryShard({...index,sets:{fic:{...index.sets.fic,sha256:"b".repeat(64)}}},"fic",bytes,opts)
  ]) assert.equal(result,null);
  assert.equal(admitArtworkBrowseRow(row(1),{set:"fic"},{now}),true);
  assert.equal(admitArtworkBrowseRow(row(1),token,{now:now+3*86400000}),true);
});
test("signed byte digest alone does not authorize malformed membership",async()=>{
  const {verifyArtworkDiscoveryShard}=await load;
  for(const data of [{exclude:[id(1),id(1)]},{deferInReleased:[id(3)]},{sourceSha256:"b".repeat(64)},{set:"fin"}]){
    const {index,bytes}=fixture(data);
    assert.equal(await verifyArtworkDiscoveryShard(index,"fic",bytes,opts),null);
  }
});
