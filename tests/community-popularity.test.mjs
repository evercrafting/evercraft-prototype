import test from "node:test";
import assert from "node:assert/strict";
import {readCommunityIntelligence} from "../commander-intelligence/community-v1.mjs";

const a="11111111-1111-1111-1111-111111111111", b="22222222-2222-2222-2222-222222222222", c="33333333-3333-3333-3333-333333333333", d="44444444-4444-4444-4444-444444444444";
const now=Date.parse("2026-12-25T13:00:00.000Z");
const make=()=>{
 const revision="a".repeat(64),consentGeneration="b".repeat(64);
 const admission={status:"admitted",source:"evercraft-community",revision,consentGeneration,verifiedAt:"2026-12-25T12:01:00.000Z"};
 const snapshot={schema:1,source:"evercraft-community",method:"opt-in-public-decks-v1",revision,consentGeneration,asOf:"2026-12-25T12:00:00.000Z",
 current:{start:"2026-11-25",end:"2026-12-25",deckTotal:100,contributorTotal:80,
 commanderSets:[{oracleIds:[a,b],deckCount:20,contributorCount:15},{oracleIds:[a],deckCount:20,contributorCount:19},{oracleIds:[c],deckCount:10,contributorCount:9},{oracleIds:[d],deckCount:5,contributorCount:5}],
 mainboardCards:[{oracleId:a,deckCount:60,contributorCount:50},{oracleId:b,deckCount:35,contributorCount:30}]},
 previous:{start:"2026-10-26",end:"2026-11-25",deckTotal:80,contributorTotal:60,
 commanderSets:[{oracleIds:[a,b],deckCount:10,contributorCount:8},{oracleIds:[a],deckCount:20,contributorCount:18},{oracleIds:[c],deckCount:5,contributorCount:5}],
 mainboardCards:[]}};
 return {snapshot,admission};
};
const read=(f,t=now)=>readCommunityIntelligence(f.snapshot,{admission:f.admission,now:t});
test("no provider admission by default, external rank cannot enter",()=>{
 const f=make();
 assert.equal(readCommunityIntelligence(f.snapshot).status,"unavailable");
 f.snapshot.source="EDHREC";
 assert.equal(read(f).commanderPopularity,null);
});
test("distinct commander and mainboard denominators, sorted pair and tied ranking",()=>{
 const r=read(make());
 assert.equal(r.status,"current");
 assert.deepEqual(r.sample,{decks:100,contributors:80});
 assert.deepEqual(r.commanderPopularity.map(x=>[x.oracleIds,x.rank,x.deckShare]),[[[a],1,.2],[[a,b],1,.2],[[c],3,.1],[[d],4,.05]]);
 assert.deepEqual(r.overallCardPopularity.map(x=>[x.oracleId,x.rank,x.deckShare]),[[a,1,.6],[b,2,.35]]);
 assert.equal(r.commanderPopularity[0].contributorShare,19/80);
});
test("trends are share growth only across two comparable windows, unknown never zero",()=>{
 const r=read(make());
 assert.deepEqual(r.commanderTrending.previousSample,{decks:80,contributors:60});
 assert.deepEqual(r.commanderTrending.rows.map(x=>[x.oracleIds,x.rank]),[[[a,b],1],[[c],2]]);
 assert.equal(r.commanderTrending.rows[0].shareChange,.2-.125);
 assert.equal(r.commanderTrending.rows[0].previousDeckCount,10);
 for (const mutate of [f=>f.snapshot.previous=null,f=>f.snapshot.previous.start="2026-10-27",f=>f.snapshot.previous.end="2026-11-24",f=>Object.assign(f.snapshot.previous,{deckTotal:null,contributorTotal:null,commanderSets:[],mainboardCards:[]})]){
  const f=make();mutate(f);const r=read(f);assert.equal(r.status,"current");assert.equal(r.commanderTrending,null);
 }
});
test("minimum population is suppressed on wire; counts under threshold fail closed",()=>{
 const f=make();Object.assign(f.snapshot.current,{deckTotal:null,contributorTotal:null,commanderSets:[],mainboardCards:[]});
 const r=read(f);assert.equal(r.status,"insufficient-sample");assert.equal(r.sample,null);assert.equal(r.commanderPopularity,null);
 f.snapshot.current.deckTotal=49;f.snapshot.current.contributorTotal=24;
 assert.equal(read(f).status,"unavailable");
});
test("malformed, low-count, private, duplicate and noncanonical records fail closed",()=>{
 for(const mutate of [
  f=>f.snapshot.current.commanderSets[0].contributorCount=4,
  f=>f.snapshot.current.commanderSets[0].oracleIds=[b,a],
  f=>f.snapshot.current.commanderSets[0].oracleIds=[a,a],
  f=>f.snapshot.current.commanderSets.push({...f.snapshot.current.commanderSets[0]}),
  f=>f.snapshot.current.mainboardCards.push({...f.snapshot.current.mainboardCards[0]}),
  f=>f.snapshot.current.commanderSets[0].deckCount=100,
  f=>f.snapshot.current.mainboardCards[0].deckCount=110,
  f=>f.snapshot.current.mainboardCards[0].contributorCount=81,
  f=>f.snapshot.current.commanderSets[0].userId="do-not-read",
  f=>f.snapshot.current.privateDecks=[{}],
  f=>f.snapshot.current.commanderSets[0].oracleIds=[a.toUpperCase().replace(/1/,"A")],
  f=>f.snapshot.current.start="2026-11-31",
  f=>f.snapshot.current.end="2026-12-26",
 ]){
  const f=make();mutate(f);const r=read(f);assert.equal(r.status,"unavailable");assert.equal(r.commanderPopularity,null);assert.equal(r.sample,null);
 }
});
test("revocation and withdrawal generation changes override all retained rows",()=>{
 const f=make();f.admission.status="revoked";assert.equal(read(f).status,"revoked");assert.equal(read(f).commanderPopularity,null);
 f.admission.status="admitted";f.admission.consentGeneration="c".repeat(64);assert.equal(read(f).status,"unavailable");
 f.admission.consentGeneration=f.snapshot.consentGeneration;f.admission.revision="c".repeat(64);assert.equal(read(f).status,"unavailable");
});
test("stale data requires fresh admission; expired receipt withholds even valid snapshot",()=>{
 const f=make();const later=Date.parse("2026-12-27T14:00:00.000Z");
 assert.equal(read(f,later).status,"unavailable");
 f.admission.verifiedAt="2026-12-27T13:00:00.000Z";
 const r=read(f,later);assert.equal(r.status,"stale");assert.equal(r.asOf,f.snapshot.asOf);assert.equal(r.commanderPopularity.length,4);
 f.admission.verifiedAt="2026-12-27T15:00:00.000Z";assert.equal(read(f,later).status,"unavailable");
});
