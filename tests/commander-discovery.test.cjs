const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const js=fs.readFileSync("app.js","utf8");
const block=js.slice(js.indexOf("const commanderSamples="),js.indexOf("function commanderLocalPool"));
const local={};
const env={Fs:c=>c.pairing||null,releaseDay:v=>Date.parse(v),todayReleaseDay:()=>Date.parse("2026-12-13"),
  N:{cards:local},h:{decks:{}},ee:key=>local[key],Ft:cards=>[...new Set(cards.flatMap(card=>card.ci))],
  nr:()=>({ok:false}),Ht:deck=>deck.status,ue:deck=>deck.run};
vm.createContext(env);
const before=(start,end)=>js.slice(js.indexOf(start),js.indexOf(end,js.indexOf(start)));
vm.runInContext(before("function we(e)", "function er(e)")+before("function yt(e)", "function ea(e)")+block,env);
const basic={n:"Commander Example",s:"commander-example",oid:"oracle-example",legal:"legal",tl:"Legendary Creature — Human",ot:"Whenever it attacks, draw a card."};
const context={used:new Set(),mainboard:new Set(),themes:new Set(["Combat"])};
test("affirmative format legality is required but does not itself grant commander eligibility",()=>{
  assert.equal(env.commanderEligibility(basic),"solo");
  for(const legal of ["banned","unverified","not_legal",undefined])assert.equal(env.commanderEligibility({...basic,legal}),"");
  assert.equal(env.commanderEligibility({...basic,tl:"Legendary Artifact"}),"");
  assert.equal(env.commanderEligibility({...basic,tl:"Legendary Planeswalker — Example",ot:"Example can be your commander."}),"solo");
  assert.equal(env.commanderEligibility({...basic,tl:"Enchantment // Legendary Creature"}),"");
  assert.equal(env.commanderEligibility({...basic,tl:"Legendary Artifact — Vehicle",pt:"5/5"}),"solo");
  assert.equal(env.commanderEligibility({...basic,tl:"Legendary Artifact — Spacecraft",pt:""}),"");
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
test("Exclude canonically adopted mainboard cards only in proactive discovery",()=>{
  const ctx={...context,mainboard:new Set(["oracle:"+basic.oid])};
  const alt={...basic,n:"Alternate artwork",s:"alternate",sid:"some-print"};
  const pool=[basic,alt,...["a","b","c"].map(x=>({...basic,n:x,s:x,oid:x}))];
  assert.deepEqual(Array.from(env.commanderBrowseRows(pool,{context:ctx}),row=>row.card.n),["a","b","c"]);
  assert.equal(env.commanderBrowseRows([alt],{context:ctx,sort:"all",excludeUsed:false}).length,1);
});
test("A generic shared creature type or removal target isn't commander affinity",()=>{
  const subtype={...basic,n:"Zombie Tourist",s:"zombie-tourist",oid:"z-traveler",ci:["W"],tl:"Legendary Creature — Zombie",ot:"When this creature enters, destroy target artifact. Each opponent sacrifices a creature. An opponent creates a Treasure token. Destroy target Zombie you control."};
  const maker={...basic,n:"Undead Master",s:"undead-master",oid:"z-master",ci:["B"],ot:"Whenever another Zombie dies, create a 2/2 black Zombie creature token."};
  const ctx={...context,colors:new Set(["B"]),tribes:new Set(["Zombie","Human"])};
  assert.deepEqual(Array.from(env.commanderTags(subtype)),[]);
  assert.deepEqual(Array.from(env.commanderTribeTerms(subtype)),[]);
  const ranked=env.commanderBrowseRows([subtype,maker],{context:ctx});
  assert.equal(ranked[0].card.n,maker.n);
  assert.equal(ranked[0].tribe,"Zombie");
  assert.equal(ranked[1].personalized,false);
  assert.equal(ranked[0].playedColors,true);
});
test("Use legal saved commanders and current manual plans, not stale or mere Human clusters",()=>{
  Object.assign(local,{alpha:{...basic,s:"alpha",n:"Alpha",oid:"oa",ci:["B"],ot:"{T}, Sacrifice another creature: Create a 2/2 black Zombie creature token."}});
  for(let i=0;i<6;i++)local["human"+i]={s:"human"+i,n:"Human "+i,tl:"Creature — Human Soldier",ot:""};
  env.h.decks={saved:{kind:"built",cmd:["alpha"],cards:{human0:1,human1:1,human2:1,human3:1,human4:1,human5:1},status:"stale",run:{manual:true,plan:"Artifacts"}}};
  const ctx=env.commanderDeckContext();
  assert.deepEqual(Array.from(ctx.colors),["B"]);
  assert(ctx.themes.has("Tokens")&&ctx.themes.has("Sacrifice")&&!ctx.themes.has("Artifacts"));
  assert(ctx.tribes.has("Zombie")&&!ctx.tribes.has("Human"));
  env.h.decks.saved.status="current";
  assert(env.commanderDeckContext().themes.has("Artifacts"));
  env.h.decks={};for(const key of Object.keys(local))delete local[key];
});
test("One stable proactive lead can surface a genuinely different evidenced plan",()=>{
  for(const [card,ot] of [["a","Create a Treasure token."],["b","Create two Zombie creature tokens."],["c","Create a Food token."],["d","Whenever you cast an artifact spell, draw a card."]]){
    local[card]={...basic,n:card,s:card,oid:card,ci:card==="d"?["U"]:["B"],ot};
  }
  const ctx={used:new Set(),mainboard:new Set(),themes:new Set(["Tokens"]),colors:new Set(["B"]),tribes:new Set()};
  const lead=env.commanderForYouLead(ctx);
  assert.deepEqual(Array.from(lead,r=>r.card.n),["a","b","d"]);
  const remote={...local.a,n:"Alternate printing",sid:"remote"};
  const merged=env.commanderForYouBrowse(env.commanderBrowseRows([remote,local.c],{context:ctx}),ctx);
  assert.deepEqual(Array.from(merged,r=>r.card.n),["a","b","d","c"]);
  for(const key of Object.keys(local))delete local[key];
});

test("A played legacy Kaalia starter is adopted even if its kind never changed",()=>{
  const kaalia={...basic,oid:"oracle-kaalia",s:"kaalia-of-the-vast",n:"Kaalia of the Vast",sid:"19e15aee-fdab-4c2b-8e6e-630c69015c4e"};
  local[kaalia.s]=kaalia;
  env.N.lists={kaalia:{cards:{plains:7}}};
  const draft={id:"kaalia",kind:"sample",cmd:[kaalia.s],cards:{plains:7}};
  env.h.decks={kaalia:draft,lab:{kind:"test",cmd:[kaalia.s]},shed:{kind:"showcase",cmd:[kaalia.s]}};
  const alternate={...kaalia,s:"kaalia-alternate",n:"Alternate display",sid:"alternate-print"};
  assert.equal(env.commanderBrowseRows([kaalia],{context:env.commanderDeckContext()}).length,1);
  draft.cards={plains:8};
  assert.equal(env.commanderBrowseRows([alternate],{context:env.commanderDeckContext()}).length,0);
  assert.equal(env.commanderBrowseRows([alternate],{context:env.commanderDeckContext(),excludeUsed:false}).length,1);
  draft.cards={plains:7};draft.run={manual:true};
  assert.equal(env.commanderBrowseRows([kaalia],{context:env.commanderDeckContext()}).length,0);
  env.h.decks={legacy:{kind:"built",cmd:["19e15aee-fdab-4c2b-8e6e-630c69015c4e"],cards:{plains:8}}};
  assert.equal(env.commanderBrowseRows([alternate],{context:env.commanderDeckContext()}).length,0);
  delete env.N.lists;delete local[kaalia.s];env.h.decks={};
});
test("Separate saved profiles cannot combine unrelated interests into a fake strong match",()=>{
  const ctx={used:new Set(),mainboard:new Set(),themes:new Set(["Tokens","Sacrifice","Artifacts"]),
    colors:new Set(["B"]), tribes:new Set(),profiles:[
    {themes:new Set(["Tokens","Artifacts"]),tribes:new Set(),colors:"B"},
    {themes:new Set(["Sacrifice"]),tribes:new Set(),colors:"W"}
  ]};
  const cards=[
    {...basic,s:"color",n:"Color Match",oid:"oracle-color",ci:["B"],ot:"Flying"},
    {...basic,s:"mix",n:"Cross-deck Mix",oid:"oracle-mix",ci:["B"],ot:"Sacrifice another creature: Create a 1/1 token."},
    {...basic,s:"coherent",n:"Coherent Strategy",oid:"oracle-coherent",ci:["B"],ot:"Whenever you cast an artifact, create a 1/1 token."}
  ];
  const rows=env.commanderBrowseRows(cards,{context:ctx});
  assert.deepEqual(Array.from(rows,r=>r.card.s),["coherent","mix","color"]);
  assert.equal(rows[2].personalized,false);
});
test("Explicit dismissal is Oracle scoped and never changes direct lookup",()=>{
  env.h.prefs={commanderDismissals:["oracle:"+basic.oid]};
  const alt={...basic,s:"reskin",n:"Reskin"};
  const ctx=env.commanderDeckContext();
  assert.equal(env.commanderBrowseRows([alt],{context:ctx}).length,0);
  assert.equal(env.commanderBrowseRows([alt],{context:ctx,sort:"all",excludeUsed:false}).length,1);
  delete env.h.prefs;
});

test("An explicitly confirmed plan stays a preference even before recalculation",()=>{
  env.h.decks={saved:{kind:"built",cmd:[],cards:{},planOk:true,plan:"Artifacts",status:"stale",
    run:{manual:true,plan:"Spellslinger"}}};
  const context=env.commanderDeckContext();
  assert(context.themes.has("Artifacts"));
  assert(!context.themes.has("Spells"));
  env.h.decks={};
});
