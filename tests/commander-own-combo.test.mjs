// Real Oracle facts from the existing authorized public catalog; no data from
// a combo provider. Fixtures deliberately contain no art or prices.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {buildCommanderIntelligence,buildCommanderIntelligenceAsync} from "../commander-intelligence/v1.mjs";

const fixture=JSON.parse(fs.readFileSync(new URL("./fixtures/commander-mana-loop-oracle.json",import.meta.url)));
const base=fixture.cards,now=Date.parse("2026-12-25T16:00:00Z"),oid=name=>base.find(c=>c.name===name).oracle_id;
const app=fs.readFileSync(new URL("../app.js",import.meta.url),"utf8");
const take=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const env={currentCommanderRuntime:()=>null,releaseDay:v=>Date.parse(v),todayReleaseDay:()=>Date.parse("2026-12-25")};
vm.createContext(env);
vm.runInContext(take("function commanderLegalFor","function currentCommanderPlayProfile")+
  take("function we(e)","function er(e)")+
  take("function Nt(e)","function ea(e)")+
  take("function yt(e)","function Ft(e)")+
  take("const commanderSamples=","function commanderLocalPool"),env);
const classify={eligibility:env.commanderEligibility,tags:env.commanderTags,tribes:env.commanderTribeTerms,
  potential:env.commanderPotential,pair:env.nr,legal:env.commanderLegalFor};
const args=(change={})=>({catalogCards:base,catalogRevision:"20261225100203",releaseAsOf:"2026-12-25",
  rulesVerifiedAt:"2026-12-25T10:00:00Z",now,classify,...change});
const get=(model,commander,opts={})=>model.ownComboCandidates(oid(commander),{isCurrent:()=>true,clock:()=>now,...opts});
const expected={
  "Kinnan, Bonder Prodigy":[["Basalt Monolith","C",1]],
  "Zirda, the Dawnwaker":[["Basalt Monolith","C",2],["Grim Monolith","C",1]],
  "Zaxara, the Exemplary":[["Freed from the Real","U",1],["Pemmin's Aura","U",1]],
  "Arixmethes, Slumbering Isle":[["Freed from the Real","G",1],["Pemmin's Aura","G",1]]
};
test("real Oracle facts yield seven distinct independent conditional mana-loop proofs with exact parts",()=>{
  const m=buildCommanderIntelligence(args());
  for(const [commander,combos] of Object.entries(expected)){
    const result=get(m,commander);
    assert.equal(result.status,"partial"); // deliberately small catalog fixture
    assert.deepEqual(result.candidates.map(c=>[c.cards[1],c.netMana.symbol,c.netMana.amount]),combos);
    assert.equal(result.coverage,"one-reviewed-mana-loop-family; not comprehensive");
    for(const c of result.candidates){
      assert.equal(c.parts[0].oracleId,oid(commander));assert.equal(c.parts[0].commander,true);
      assert.equal(c.parts[1].oracleId,oid(c.cards[1]));assert.deepEqual(c.parts[1].zones,["B"]);
      assert.equal(c.prerequisites.length>=3,true);assert.equal(c.steps.length,3);
      assert.equal(c.oracleEvidence.every(e=>base.find(r=>r.oracle_id===e.oracleId).oracle_text.includes(e.clause)),true);
      assert.equal(Object.hasOwn(c,"bracket"),false);assert.equal(Object.hasOwn(c,"popularity"),false);
      if(commander.startsWith("Arixmethes"))assert(c.prerequisites.some(x=>x.includes("no slumber counters")));
      if(commander.startsWith("Zaxara"))assert(c.prerequisites.some(x=>x.includes("haste")));
    }
  }
  assert.equal(m.external.expandedComboCoverage.status,"authorization-required");
});
test("no net mana, conditional upkeep, changed Oracle clauses, duplicate identities, and preview artifacts cannot produce a proof",()=>{
  let m=buildCommanderIntelligence(args({catalogCards:base.map(r=>r.name==="Basalt Monolith"?{...r,oracle_text:r.oracle_text+"\nActivate only during your upkeep."}:r)}));
  assert.deepEqual(get(m,"Kinnan, Bonder Prodigy").candidates,[]);
  assert.deepEqual(get(m,"Zirda, the Dawnwaker").candidates.map(c=>c.cards[1]),["Grim Monolith"]);
  m=buildCommanderIntelligence(args({catalogCards:base.map(r=>r.name==="Kinnan, Bonder Prodigy"?{...r,oracle_text:r.oracle_text.replace("one mana","two mana")}:r)}));
  assert.equal(get(m,"Kinnan, Bonder Prodigy").reason,"reviewed-oracle-text-changed");
  assert.equal(get(m,"Kinnan, Bonder Prodigy").candidates,null);
  m=buildCommanderIntelligence(args({catalogCards:[...base,base.find(r=>r.name==="Basalt Monolith")]}));
  assert.deepEqual(get(m,"Kinnan, Bonder Prodigy").candidates,[]);
  assert.equal(m.ownComboCandidates(oid("Mana Vault"),{isCurrent:()=>true,clock:()=>now}).candidates,null);
});
test("same live-policy callback checks commander and deck roles, rejects revoked or uncertain cards and off-color partners",()=>{
  const calls=[];
  let m=buildCommanderIntelligence(args({classify:{...classify,legal:(card,role)=>{calls.push([card.oid,role]);return card.n==="Basalt Monolith"?"banned":card.n==="Grim Monolith"?"unverified":"legal"}}}));
  assert.deepEqual(get(m,"Kinnan, Bonder Prodigy").candidates,[]);
  assert.deepEqual(get(m,"Zirda, the Dawnwaker").candidates,[]);
  assert(calls.some(([id,role])=>id===oid("Zirda, the Dawnwaker")&&role==="commander"));
  assert(calls.some(([id,role])=>id===oid("Basalt Monolith")&&role==="deck"));
  m=buildCommanderIntelligence(args({classify:{...classify,legal:(card,role)=>role==="commander"?"banned":"legal"}}));
  assert.equal(get(m,"Kinnan, Bonder Prodigy").reason,"selected-commander-legality-not-verified");
  m=buildCommanderIntelligence(args({catalogCards:base.map(r=>r.name==="Pemmin's Aura"?{...r,color_identity:["R","U"]}:r)}));
  assert.deepEqual(get(m,"Zaxara, the Exemplary").candidates.map(c=>c.cards[1]),["Freed from the Real"]);
});
test("generation, clock, authority and source revocation fail closed; no user deck input",async()=>{
  const m=buildCommanderIntelligence(args());
  assert.equal(m.ownComboCandidates(oid("Kinnan, Bonder Prodigy")).candidates,null);
  assert.equal(get(m,"Kinnan, Bonder Prodigy",{isCurrent:()=>false}).candidates,null);
  let checks=0;assert.equal(get(m,"Kinnan, Bonder Prodigy",{isCurrent:()=>++checks===1}).candidates,null);
  const stale=get(m,"Kinnan, Bonder Prodigy",{clock:()=>now+3*86400000});
  assert.equal(stale.status,"stale");assert.equal(stale.candidates,null);assert.equal(stale.catalogAsOf,"2026-12-25T10:02:03Z");
  for(const revokedSources of [["wizards"],["scryfall"]]){
    const revoked=get(buildCommanderIntelligence(args({revokedSources})),"Kinnan, Bonder Prodigy");
    assert.equal(revoked.status,"revoked");assert.equal(revoked.candidates,null);
  }
  assert.equal(get(buildCommanderIntelligence(args({classify:{...classify,legal:undefined}})),"Kinnan, Bonder Prodigy").candidates,null);
  assert.equal(get(buildCommanderIntelligence(args({rulesVerifiedAt:null})),"Kinnan, Bonder Prodigy").candidates,null);
  const asyncModel=await buildCommanderIntelligenceAsync(args({privateDecks:[{fake:true}]}),{sliceMs:1});
  assert.deepEqual(get(asyncModel,"Kinnan, Bonder Prodigy"),get(m,"Kinnan, Bonder Prodigy"));
});

test("only admitted catalog partners can be proof pieces; overflow cannot create an unbounded synchronous scan",()=>{
  const rock=base.find(r=>r.name==="Basalt Monolith");
  const preview={oid:rock.oracle_id,n:rock.name,tl:rock.type_line,ot:rock.oracle_text,ci:[],kw:[],legal:"pending_release",layout:"normal",
    relState:"confirmed",released:"2027-01-10",reprint:false,preview:true};
  const m=buildCommanderIntelligence(args({catalogCards:base.filter(c=>c!==rock),releaseCards:[preview]}));
  assert.deepEqual(get(m,"Kinnan, Bonder Prodigy").candidates,[]);
  const impossible=Array.from({length:65},(_,i)=>({...rock,oracle_id:"00000000-0000-4000-8000-"+String(i+1).padStart(12,"0"),name:"Synthetic rock "+i}));
  const overflow=buildCommanderIntelligence(args({catalogCards:[...base,...impossible]}));
  assert.equal(get(overflow,"Kinnan, Bonder Prodigy").reason,"proof-piece-bound-exceeded");
  assert.equal(get(overflow,"Kinnan, Bonder Prodigy").candidates,null);
});
test("route reader delegates to the same proof and requires exact source revision",async()=>{
  const {createFacetExplorer}=await import("../commander-intelligence/discovery-facets.mjs");
  const model=buildCommanderIntelligence(args());
  let current=true;
  const explorer=createFacetExplorer(model,{clock:()=>now,isCurrent:()=>current});
  assert.deepEqual(explorer.ownComboCandidates(oid("Kinnan, Bonder Prodigy")),get(model,"Kinnan, Bonder Prodigy"));
  current=false;
  assert.equal(explorer.ownComboCandidates(oid("Kinnan, Bonder Prodigy")).candidates,null);
  assert.equal(createFacetExplorer(model,{clock:()=>now}).ownComboCandidates(oid("Kinnan, Bonder Prodigy")).candidates,null);
  assert.match(app,/pair:nr,legal:commanderLegalFor/);
  assert.match(app,/commanderFacetRevision=\(\)=>\[recommendationCatalogRevision,globalThis\.EvercraftRecommendationCatalog,sharedReleaseFeed,G,sharedReleaseStale,currentCommanderRuntime\(\)\]/);
  assert.match(app,/createFacetExplorer\(data,\{isCurrent:\(\)=>sameCommanderFacetRevision\(projectionKey,commanderFacetRevision\(\)\)\}\)/);
});
