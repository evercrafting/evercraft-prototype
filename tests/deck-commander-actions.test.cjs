const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {isDeepStrictEqual}=require("node:util");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const extract=(start,end)=>{
  const a=app.indexOf(start),b=app.indexOf(end,a);assert(a>=0&&b>a);return app.slice(a,b);
};
const source=[
  extract("function commanderLegalFor(","function currentCommanderPlayProfile("),
  extract("function Nt(e)","function Fs(e)"),
  extract("function rebaseDeckListDraft(","function xs(options)"),
  extract("const deckCommanderChoices=new WeakMap()","function applyAdderPrinting("),
].join("\n");
const ctx=vm.createContext({assert, isDeepStrictEqual,currentCommanderRuntime:()=>null});
vm.runInContext(source+`
const ids={
  white:{s:"white",n:"Original",oid:"one",tl:"Legendary Creature — Human",ci:["W"]},
  black:{s:"black",n:"Replacement",oid:"two",tl:"Legendary Creature — Zombie",ci:["B"]},
  whiteLand:{s:"land",n:"Plains",tl:"Basic Land — Plains",ci:["W"]},
  partner:{s:"partner",n:"Partner A",tl:"Legendary Creature",ot:"Partner",ci:["W"]},
  partner2:{s:"partner2",n:"Partner B",tl:"Legendary Creature",ot:"Partner",ci:["B"]},
  named:{s:"named",n:"Named A",tl:"Legendary Creature",ot:"Partner with Named B",ci:["W"]},
  named2:{s:"named2",n:"Named B",tl:"Legendary Creature",ot:"Partner with Named A",ci:["U"]},
  friend:{s:"friend",n:"Friend A",tl:"Legendary Creature",ot:"Friends forever",ci:["W"]},
  friend2:{s:"friend2",n:"Friend B",tl:"Legendary Creature",ot:"Friends forever",ci:["G"]},
  backgroundLead:{s:"lead",n:"Lead",tl:"Legendary Creature",ot:"Choose a Background",ci:["W"]},
  background:{s:"bg",n:"Background",tl:"Legendary Enchantment — Background",ci:["U"]},
  doctor:{s:"doctor",n:"Doctor",tl:"Legendary Creature — Time Lord Doctor",ci:["W"]},
  companion:{s:"companion",n:"Companion",tl:"Legendary Creature — Human",ot:"Doctor’s companion",ci:["U"]},
  vehicle:{s:"vehicle",n:"Vehicle",tl:"Legendary Artifact — Vehicle",pt:true,ci:[]},
  ship:{s:"ship",n:"Ship",tl:"Legendary Artifact — Spacecraft",pt:true,ci:[]},
  unprinted:{s:"unprinted",n:"No Box",tl:"Legendary Artifact — Spacecraft",pt:false,ci:[]},
  planar:{s:"planar",n:"Walker",tl:"Legendary Planeswalker",ot:"Walker can be your commander.",ci:[]},
  ineligible:{s:"ineligible",n:"Spell",tl:"Instant",ci:[]},
  banned:{s:"banned",n:"Banned",tl:"Legendary Creature",legal:"banned",ci:[]},
  preview:{s:"preview",n:"Preview",tl:"Legendary Creature",preview:true,ci:[]},
};
for(const card of Object.values(ids))card.legal||="legal";
const E={id:"active",cmd:["white"],cards:{white:1,black:1,land:5},pr:{black:{id:"existing",finish:"foil"}},cover:{art:"original"}};
const h={decks:{active:E,unrelated:{id:"unrelated",cmd:["white"]}}}, M={base:"list"}, b={id:"active",cmd:E.cmd.slice(),baseCmd:E.cmd.slice(),qty:{...E.cards},base:{...E.cards},basePr:{...E.pr},pr:{},hist:[]};
const adder={};let adderOpen=false;
const He={deck:E,route:"#/list/active"},location={hash:He.route},document={querySelector:()=>adderOpen?adder:null};
let F=Object.fromEntries(Object.values(ids).map(card=>[card.s,{...card}])),rt=Object.values(F);
const we=c=>c.tl;
const Ft=cards=>cards.flatMap(c=>c.ci);
const discoveryDeckAllowed=deck=>deck?.kind!=="showcase";
const discoveryIdentityKnown=c=>Array.isArray(c?.ci);
const Xl=c=>!!c.preview;
const deckSaveEqual=isDeepStrictEqual;
const discoverySelection=({c,p,fin})=>p?.id==="exact"&&p.finishes.includes(fin)&&p.oracle_id===c.oid?{card:{...c,sid:p.id},print:{id:p.id,finish:fin,cn:p.collector_number}}:null;
const Ms=(card,de)=>de.cmd.includes(card.s)?"Commander":"Other";
const decklistCardOrder=(a,b)=>a.n.localeCompare(b.n);
let autoSaves=0;
const Pr=()=>{},ua=()=>{},Xt=()=>{},autoSaveDeck=()=>{autoSaves++;return true;};
const deckSaveRecord=o=>o&&typeof o==="object";
const deckSaveError=(n,m)=>Object.assign(new Error(m),{name:n});
const deckSaveKeys=(...o)=>new Set(o.flatMap(Object.keys));
const deckSaveValue=(o,k)=>o?.[k];
const choose=(card,action,...rest)=>deckCommanderAction(card,...rest)?.choices.find(c=>c.id===action);
const original=JSON.stringify(h.decks), stage=choose(ids.black,"sole");
assert(stage);assert.deepEqual(stage.offColor,["Original","Plains"]);
assert.equal(applyDeckCommanderAction(stage,ids.black).ok,true);assert.equal(autoSaves,1);
assert.deepEqual(b.cmd,["black"]);assert.equal(F.black.sec,"Commander");assert.equal(F.white.sec,"Other");
assert.deepEqual(b.qty,E.cards);assert.deepEqual(b.pr,{});assert.equal(JSON.stringify(h.decks),original);
assert.deepEqual(rebaseDeckListDraft(b,E).cmd,["black"]);
assert.throws(()=>rebaseDeckListDraft(b,{...E,cmd:["partner"]}),{name:"DeckEditConflict"});
assert.throws(()=>rebaseDeckListDraft(b,{...E,cards:{white:1,land:5}}),{name:"DeckEditConflict"});
undoDeckCommanderChange(b.hist.pop());assert.deepEqual(b.cmd,["white"]);assert.equal(F.white.sec,"Commander");
assert.equal(applyDeckCommanderAction(stage,ids.black).ok,false);assert.equal(autoSaves,1);
assert.equal(deckCommanderAction(ids.white),null);
for(const [current,incoming] of [
 [ids.partner,ids.partner2],[ids.named,ids.named2],[ids.friend,ids.friend2],
 [ids.backgroundLead,ids.background],[ids.doctor,ids.companion],
]){
 b.cmd=[current.s];b.qty[current.s]=1;b.qty[incoming.s]=1;
 assert(choose(incoming,"add"),current.n+" should support "+incoming.n);
}
b.cmd=["partner","friend"];assert(choose(ids.partner2,"replace-1"));
assert.equal(deckCommanderAction(ids.partner2,null,null,"partner"),null);
const targeted=deckCommanderAction(ids.partner2,null,null,"friend").choices;
assert.deepEqual(targeted.map(row=>row.id),["replace-1"]);
assert.equal(applyDeckCommanderAction(targeted[0],ids.partner2).ok,true);assert.equal(autoSaves,2);
assert.deepEqual(b.cmd,["partner","partner2"]);
undoDeckCommanderChange(b.hist.pop());
assert.deepEqual(b.cmd,["partner","friend"]);
b.cmd=["friend"];assert.equal(choose(ids.partner2,"add"),undefined);
for(const c of [ids.vehicle,ids.ship,ids.planar]){b.qty[c.s]=1;assert(choose(c,"sole"));}
for(const c of [ids.ineligible,ids.unprinted,ids.banned,ids.preview]){b.qty[c.s]=1;assert.equal(deckCommanderAction(c),null);}
b.cmd=["white"];b.qty={...E.cards};adderOpen=true;
const newcomer={s:"found",n:"Found Legendary",oid:"fresh",tl:"Legendary Creature",ci:["B"],legal:"legal"};
const raw={id:"exact",oracle_id:"fresh",finishes:["foil"],collector_number:"89"};
assert.equal(deckCommanderAction(newcomer,raw,"nonfoil"),null);
const opt=choose(newcomer,"sole",raw,"foil");
assert(opt);assert.equal(applyDeckCommanderAction(opt,newcomer,raw,"foil").ok,true);assert.equal(autoSaves,3);
assert.deepEqual(b.cmd,["found"]);assert.equal(b.qty.found,1);assert.deepEqual(b.pr.found,{id:"exact",finish:"foil",cn:"89"});
assert.equal(JSON.stringify(h.decks),original);
undoDeckCommanderChange(b.hist.pop());assert.deepEqual(b.cmd,["white"]);assert.equal(b.qty.found,undefined);assert.equal(b.pr.found,undefined);
F.unknown={s:"unknown",n:"Unknown paper identity",tl:"Instant",legal:"legal"};
b.qty.unknown=1;
const uncertain=choose(newcomer,"sole",raw,"foil");
assert.deepEqual(uncertain.unverified,["Unknown paper identity"]);
assert.match(applyDeckCommanderAction(uncertain,newcomer,raw,"foil").reason,/Verify/);assert.equal(autoSaves,3);
assert.equal(b.qty.unknown,1);assert.equal(b.qty.found,undefined);assert.deepEqual(b.cmd,["white"]);
delete b.qty.unknown;
const stale=choose(newcomer,"sole",raw,"foil");b.qty.land++;
assert.equal(applyDeckCommanderAction(stale,newcomer,raw,"foil").ok,false);assert.equal(autoSaves,3);assert.equal(JSON.stringify(h.decks),original);
`,ctx);
console.log("Commander drafts: solo, supported pairs, replacements, exact foil, non-destructive warnings, scoped save/rebase, stale rejection and Undo PASS");
