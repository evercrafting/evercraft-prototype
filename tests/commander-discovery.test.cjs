const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const js=fs.readFileSync("app.js","utf8");
const block=js.slice(js.indexOf("const commanderSamples="),js.indexOf("function commanderLocalPool"));
const local={};
const env={currentCommanderRuntime:()=>null,Fs:c=>c.pairing||null,releaseDay:v=>Date.parse(v),todayReleaseDay:()=>Date.parse("2026-12-13"),
  N:{cards:local},h:{decks:{}},ee:key=>local[key],Ft:cards=>[...new Set(cards.flatMap(card=>card.ci))],
  nr:()=>({ok:false}),Ht:deck=>deck.status,ue:deck=>deck.run};
vm.createContext(env);
const before=(start,end)=>js.slice(js.indexOf(start),js.indexOf(end,js.indexOf(start)));
vm.runInContext(before("function commanderLegalFor", "function currentCommanderPlayProfile")+before("function we(e)", "function er(e)")+before("function yt(e)", "function ea(e)")+block,env);
const basic={n:"Commander Example",s:"commander-example",oid:"oracle-example",legal:"legal",tl:"Legendary Creature — Human",mv:3,ot:"Whenever this creature attacks, draw a card. Ward {2}."};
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
  assert.equal(env.commanderPotential(subtype).evidence.length,0);
  assert.equal(env.commanderPotential(maker).high,false);
  assert.equal(env.commanderPotential(maker).hidden,false);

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
test("High Potential has stable Oracle-ranked Home leads independent of deck similarity",()=>{
  for(const card of ["a","b","c","d"]){
    local[card]={...basic,n:card,s:card,oid:card,ci:card==="d"?["U"]:["B"]};
  }
  const lead=env.commanderForYouLead(context);
  assert.deepEqual(Array.from(lead,r=>r.card.n),["a","b","c"]);
  const remote={...local.a,n:"Alternate printing",sid:"remote"};
  const merged=env.commanderForYouBrowse(env.commanderBrowseRows([remote,local.d],{context}),context);
  assert.deepEqual(Array.from(merged,r=>r.card.n),["a","b","c","d"]);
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
test("Hidden Gems uses supported narrow mechanics, not rarity, lower cost or arbitrary similarity",()=>{
  const niche={...basic,n:"Niche",s:"niche",oid:"niche",mv:6,rarity:"mythic",ot:"Whenever you sacrifice a creature, add {B}. Flying."};
  const tourist={...basic,n:"Tourist",s:"tourist",oid:"tourist",rarity:"uncommon",ot:"Each opponent draws a card. Flying."};
  const preview={...niche,n:"Niche preview",s:"g-preview",oid:"g-preview",preview:true,relState:"confirmed",released:"2027-04-09"};
  assert.equal(env.commanderPotential(niche).hidden,true);
  assert.equal(env.commanderPotential(tourist).evidence.length,0);
  assert.deepEqual(Array.from(env.commanderBrowseRows([basic,niche,tourist,preview],{context,sort:"hidden-gems"}),r=>r.card.n),["Niche"]);
  assert.deepEqual(Array.from(env.commanderBrowseRows([basic,niche,tourist,preview],{context}),r=>r.card.n),[basic.n]);
  assert.equal(env.commanderBrowseRows([tourist],{context,sort:"all",excludeUsed:false}).length,1);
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

test("sacrificed power and self-attack deployment get one specific Oracle signal each",()=>{
  const gisa={...basic,n:"Ghoulcaller Gisa",s:"gisa",oid:"gisa",mv:5,ot:"{B}, {T}, Sacrifice another creature: Create X 2/2 black Zombie creature tokens, where X is the sacrificed creature's power."};
  const kaalia={...basic,n:"Kaalia of the Vast",s:"kaalia",oid:"kaalia",mv:4,ot:"Flying\nWhenever Kaalia of the Vast attacks an opponent, you may put an Angel, Demon, or Dragon creature card from your hand onto the battlefield tapped and attacking that opponent."};
  const gandalf={...basic,n:"Gandalf the White",s:"gandalf",oid:"gandalf",mv:5,ot:"Flash\nYou may cast legendary spells and artifact spells as though they had flash.\nIf a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time."};
  const evidence=card=>Array.from(env.commanderPotential(card).evidence,row=>row.axis+":"+row.label);
  assert.deepEqual(evidence(gisa),["engine:Converts sacrificed power into tokens"]);
  assert.deepEqual(evidence(kaalia),["efficiency:Puts a creature from hand directly into combat"]);
  const publicOracle=require("../oracle-decks.json");
  for(const reference of [gisa,kaalia,gandalf]){
    const actual=publicOracle.find(card=>card.name===reference.n);
    assert(actual,reference.n+" has an existing public Oracle fixture");
    assert.deepEqual(evidence({...reference,ot:actual.oracle_text}),evidence(reference),reference.n);
  }
  assert.deepEqual(evidence({...kaalia,n:"Name Independent",ot:kaalia.ot.replace("Kaalia of the Vast attacks","this creature attacks")}),evidence(kaalia));
  assert.deepEqual(evidence({...gisa,n:"Name Independent"}),evidence(gisa));
  assert.deepEqual(evidence(gandalf),["efficiency:Lets you play spells at flash speed","scale:Payoff scales with board or resources"]);
  assert.equal(env.commanderPotential(kaalia).high,false,"one ability cannot assign High Potential");
  assert.equal(env.commanderPotential(gisa).high,false,"one ability cannot assign High Potential");
  assert.equal(env.commanderPotential(gandalf).high,true);
  const used={...context,used:new Set(env.commanderIdentityKeys(gisa))};
  assert.equal(env.commanderBrowseRows([gisa],{context:used,sort:"all"}).length,0);
  assert.equal(env.commanderBrowseRows([gisa],{context:used,sort:"all",excludeUsed:false}).length,1);
  for(const noSignal of [
    {...gisa,ot:"Destroy target Zombie creature."},
    {...gisa,ot:gisa.ot.replace("Create X","An opponent creates X")},
    {...gisa,ot:gisa.ot.replace("power.","toughness.")},
    {...kaalia,ot:kaalia.ot.replace("Kaalia of the Vast attacks","another creature attacks")},
    {...kaalia,ot:kaalia.ot.replace("your hand","your graveyard")},
    {...kaalia,ot:kaalia.ot.replace("you may put","that opponent may put")}
  ])assert.equal(evidence(noSignal).length,0,noSignal.ot);
});

test("Discovery leads use verified themes before color, and do not claim player popularity",()=>{
  env.recentlyReleased=(date,days)=>Date.parse(date)>=Date.parse("2026-12-13")-days*86400000;
  const make=(id,ot,extras={})=>({...basic,n:id,s:id,oid:id,ot,ci:["B"],released:"2024-01-01",...extras});
  const sameColorOnly=make("Same color only","Ward {2}.");
  const matches=make("Token engine","Whenever this creature attacks, create a 1/1 creature token. Ward {2}.");
  const banned=make("Banned","Whenever this creature attacks, create a 1/1 creature token. Ward {2}.",{legal:"banned"});
  const owned=make("Owned","Whenever this creature attacks, create a 1/1 creature token. Ward {2}.");
  const newCard=make("New option","Whenever this creature attacks, draw a card. Ward {2}.",{released:"2026-12-01",ci:["W"]});
  const ctx={used:new Set(["oracle:owned"]),mainboard:new Set(),dismissed:new Set(),themes:new Set(["Tokens"]),colors:new Set(["B"]),tribes:new Set()};
  const curated=env.commanderDiscoveryRows([sameColorOnly,matches,banned,owned,newCard,{...matches,s:"reprint",n:"Alternate printing"}],ctx);
  assert.deepEqual(Array.from(curated.personal,row=>row.card.n),["Token engine"]);
  assert.equal(curated.personal[0].discoveryReason,"Matches your tokens strategy");
  assert.deepEqual(Array.from(curated.recent,row=>row.card.n),["New option"]);
  assert(!curated.personal.some(row=>/popular|competitive|bracket/i.test(row.discoveryReason)));
  const noProfile=env.commanderDiscoveryRows([sameColorOnly,matches],{...ctx,themes:new Set(),colors:new Set()});
  assert.equal(noProfile.personal.length,0);
  assert.deepEqual(Array.from(noProfile.buildAround,row=>row.card.n),["Token engine"]);
});
