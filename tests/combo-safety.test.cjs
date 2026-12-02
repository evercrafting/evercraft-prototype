const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const vm=require("node:vm");
const root=path.join(__dirname,"..");
const ctx=vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(path.join(root,"data5.js"),"utf8"),ctx);
const {comboSnapshot,matchComboVariants:match,introducedComboVariants:introduced}=ctx.window.EC5;
const variants=comboSnapshot.variants;
const read=id=>variants.find(variant=>variant.id===id);
const entry=(part,overrides={})=>({card:{name:part.name,oracle_id:part.oracleId},
  qty:part.quantity,board:"main",commander:part.commander,...overrides});

test("snapshot contains reviewed sources and exact Oracle identities",()=>{
  assert.equal(comboSnapshot.date,"2026-12-02");
  assert.equal(variants.length,8);
  assert.equal(new Set(variants.map(v=>v.id)).size,8);
  for(const combo of variants){
    assert.match(combo.source,/^https:\/\/commanderspellbook\.com\/combo\//);
    assert.match(combo.sourceSha256,/^[a-f0-9]{64}$/);
    for(const part of combo.parts){
      assert.match(part.oracleId,/^[a-f0-9-]{36}$/);
      assert.ok(part.zones.length && part.quantity>0);
    }
  }
});

test("blocks one swap and a multi-swap completion separately from existing matches",()=>{
  const combo=read("1274-2086-2292");
  const rows=combo.parts.map(part=>entry(part));
  assert.equal(match(rows,variants).length,1);
  assert.equal(introduced(rows.slice(0,2),rows,variants).length,1);
  assert.equal(introduced(rows.slice(0,1),rows,variants).length,1);
  assert.equal(introduced([],rows.slice(0,2),variants).length,0);
  assert.equal(introduced(rows,rows,variants).length,0);
  assert.equal(introduced([],rows,variants,true).length,0);
  assert.equal(introduced(rows,rows.slice(0,2),variants).length,0);
});

test("preserves conditions and rejects wrong identity, wrong commander, sideboard and partial face names",()=>{
  const chain=read("1864-3519"),rows=chain.parts.map(part=>entry(part));
  assert.ok(chain.parts.some(part=>part.commander));
  assert.equal(match(rows,[chain]).length,1);
  assert.equal(match(rows.map(row=>({...row,commander:false})),[chain]).length,0);
  assert.equal(match([{...rows[0],board:"side"},rows[1]],[chain]).length,0);
  assert.equal(match([{...rows[0],card:{...rows[0].card,oracle_id:"wrong"}},rows[1]],[chain]).length,0);
  assert.equal(match([{...rows[0],card:{name:rows[0].card.name.split(",")[0]}},rows[1]],[chain]).length,0);
  const scepter=read("4821-5261");
  assert.ok(scepter.prerequisites.length);
  assert.ok(scepter.parts.some(part=>part.zones.includes("E")));
  assert.equal(introduced([],scepter.parts.map(part=>entry(part)),variants).length,1);
  assert.equal(match(scepter.parts.map(part=>entry(part,{qty:0})),variants).length,0);
});
