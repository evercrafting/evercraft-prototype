const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const vm=require("node:vm");
const raw=require("./fixtures/commander-oracle.json");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const ctx=vm.createContext({we:card=>card.tl,bt:card=>/Land/.test(card.tl)});
vm.runInContext(app.slice(app.indexOf("function tr("),app.indexOf("var yn=")),ctx);
const cards=Object.fromEntries(raw.map(c=>[c.name,{s:c.id,n:c.name,
  tl:c.type_line,ot:c.oracle_text,ci:c.color_identity,legal:c.legalities.commander}]));
const deck=(commanders,main=[])=>{
  const rows=commanders.map(n=>({c:cards[n],name:n,zone:"cmd",q:1}));
  for(const [n,q] of main)rows.push({c:cards[n],name:n,q});
  rows.push({c:{n:"Wastes",tl:"Basic Land",ci:[],legal:"legal"},
    name:"Wastes",q:100-rows.reduce((sum,row)=>sum+row.q,0)});
  return ctx.ta(rows);
};
test("Friends forever, named Partner, and Doctor's companion in either order",()=>{
  for(const pair of [
    ["Bjorna, Nightfall Alchemist","Wernog, Rider's Chaplain"],
    ["Cazur, Ruthless Stalker","Ukkima, Stalking Shadow"],
    ["Will Kenrith","Rowan Kenrith"],
    ["The Tenth Doctor","Rose Tyler"],
    ["The Fugitive Doctor","K-9, Mark I"],
  ]){
    assert.equal(deck(pair).ok,true,pair.join(" / "));
    assert.equal(deck([...pair].reverse()).ok,true);
  }
  for(const pair of [
    ["Will Kenrith","Cazur, Ruthless Stalker"],
    ["Bjorna, Nightfall Alchemist","Rose Tyler"],
    ["Rose Tyler","K-9, Mark I"],
  ]) assert.ok(deck(pair).issues.some(issue=>issue.code==="pair"));
  assert.equal(ctx.Fs(cards["Bjorna, Nightfall Alchemist"]).q,'o:"Friends forever"');
});

test("copy limits apply to the exact named card and count across rows",()=>{
  const mono=["Will Kenrith","Rowan Kenrith"];
  for(const [name,limit] of [["Nazgûl",9],["Seven Dwarves",7],["Hare Apparent",999],["Dragon's Approach",999]]){
    assert.equal(ctx.Fe(cards[name]),limit);
    assert.equal(ctx.Fe({...cards[name],n:"Other card"}),1);
  }
  assert.ok(!deck(mono,[["Seven Dwarves",4],["Seven Dwarves",3]]).issues.some(issue=>issue.code==="singleton"));
  assert.ok(deck(mono,[["Seven Dwarves",4],["Seven Dwarves",4]]).issues.some(issue=>issue.code==="singleton"));
  assert.equal(deck(mono,[["Dragon's Approach",30]]).ok,true);
});
