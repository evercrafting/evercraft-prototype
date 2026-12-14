const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const js=fs.readFileSync("app.js","utf8");
const block=js.slice(js.indexOf("const commanderSamples="),js.indexOf("const commanderTribes"));
const rows=js.slice(js.indexOf("function commanderBrowseRows("),js.indexOf("function commanderLocalPool"));
const env={Fs:c=>c.pairing||null,releaseDay:v=>Date.parse(v),todayReleaseDay:()=>Date.parse("2026-12-13")};
vm.createContext(env);
const tribes=js.slice(js.indexOf("const commanderTribes"),js.indexOf("function commanderDeckContext"));
vm.runInContext(block+tribes+rows,env);
const basic={n:"Commander Example",s:"commander-example",oid:"oracle-example",legal:"legal",tl:"Legendary Creature — Human",ot:"Whenever it attacks, draw a card."};
const context={used:new Set(),mainboard:new Set(),themes:new Set(["Combat"])};
test("affirmative format legality is required but does not itself grant commander eligibility",()=>{
  assert.equal(env.commanderEligibility(basic),"solo");
  for(const legal of ["banned","unverified","not_legal",undefined])assert.equal(env.commanderEligibility({...basic,legal}),"");
  assert.equal(env.commanderEligibility({...basic,tl:"Legendary Artifact"}),"");
  assert.equal(env.commanderEligibility({...basic,tl:"Legendary Planeswalker — Example",ot:"Example can be your commander."}),"solo");
  assert.equal(env.commanderEligibility({...basic,tl:"Enchantment // Legendary Creature"}),"");
});
test("Background, optional pairing and unreleased candidates stay distinct",()=>{
  assert.equal(env.commanderEligibility({...basic,tl:"Legendary Enchantment — Background"}),"pair");
  assert.equal(env.commanderEligibility({...basic,pairing:{label:"Add a Background"}}),"optional-pair");
  assert.equal(env.commanderEligibility({...basic,preview:true,relState:"confirmed",legal:"pending_release",released:"2027-04-09"}),"preview");
  assert.equal(env.commanderEligibility({...basic,preview:true,relState:"unconfirmed",released:"2027-04-09"}),"");
  assert.equal(env.commanderEligibility({...basic,released:"2027-04-09"}),"");
});
test("Oracle identities dedupe across variant names and exclude established commanders",()=>{
  const variant={...basic,n:"Alternate title",s:"alt",sid:"some-print"};
  assert.equal(env.commanderBrowseRows([basic,variant],{context}).length,1);
  const used={...context,used:new Set(["oracle:"+basic.oid])};
  assert.equal(env.commanderBrowseRows([variant],{context:used}).length,0);
  const old={...context,used:new Set(["name:commander-example"])};
  assert.equal(env.commanderBrowseRows([basic],{context:old}).length,0);
});
test("only deprioritize mainboard cards when three viable alternatives exist",()=>{
  const ctx={...context,mainboard:new Set(["oracle:"+basic.oid])};
  const pool=[basic,...["a","b","c"].map(x=>({...basic,n:x,s:x,oid:x}))];
  assert.equal(env.commanderBrowseRows(pool.slice(0,3),{context:ctx})[0].card.n,basic.n);
  assert.equal(env.commanderBrowseRows(pool,{context:ctx}).at(-1).card.n,basic.n);
  assert.equal(env.commanderBrowseRows(pool,{context:ctx})[0].similar,"Combat");
});

test("played colors and observed tribes order candidates without changing eligibility",()=>{
  const compatible={...basic,n:"Zombie general",s:"zombie-general",oid:"candidate-z",ci:["B"],tl:"Legendary Creature — Zombie"};
  const other={...basic,n:"Human general",s:"human-general",oid:"candidate-h",ci:["W"]};
  const ctx={...context,colors:new Set(["B"]),tribes:new Set(["Zombie"])};
  const ranked=env.commanderBrowseRows([other,compatible],{context:ctx});
  assert.equal(ranked[0].card.n,compatible.n);
  assert.equal(ranked[0].tribe,"Zombie");
  assert.equal(ranked[0].playedColors,true);
  const used={...ctx,used:new Set(["oracle:"+compatible.oid])};
  assert.equal(env.commanderBrowseRows([compatible],{context:used,sort:"all",excludeUsed:false}).length,1);
});
