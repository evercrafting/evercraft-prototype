import test from "node:test";
import assert from "node:assert/strict";
import {createDiscoveryRankings} from "../commander-intelligence/discovery-rankings.mjs";
const a="11111111-1111-1111-1111-111111111111",b="22222222-2222-2222-2222-222222222222",c="33333333-3333-3333-3333-333333333333",d="44444444-4444-4444-4444-444444444444";
const now=Date.parse("2026-12-25T13:00:00.000Z"),asOf="2026-12-25T12:00:00.000Z";
const row=(oracleIds,deckCount)=>({oracleIds,deckCount,contributorCount:5});
function fixture(){
 const revision="a".repeat(64),consentGeneration="b".repeat(64);
 const admission={status:"admitted",source:"evercraft-community",revision,consentGeneration,verifiedAt:asOf};
 const snapshot={schema:1,source:"evercraft-community",method:"opt-in-public-decks-v1",revision,consentGeneration,asOf,
 current:{start:"2026-11-25",end:"2026-12-25",deckTotal:100,contributorTotal:50,commanderSets:[row([a,b],25),row([b],20),row([c],15),row([d],10),row([a],10)],mainboardCards:[{oracleId:a,deckCount:90,contributorCount:50}]},
 previous:{start:"2026-10-26",end:"2026-11-25",deckTotal:100,contributorTotal:50,commanderSets:[row([a,b],10),row([a],10),row([c],10)],mainboardCards:[]}};
 const source={status:"current",asOf};
 const catalog={schema:1,sources:{catalog:{...source,coverage:"complete"},rules:source},rows:[{oracleId:a,name:"A",eligibility:"optional-pair",colorIdentity:"W"},{oracleId:b,name:"B",eligibility:"pair",colorIdentity:"B"},{oracleId:c,name:"C",eligibility:"solo",colorIdentity:"R"},{oracleId:d,name:"D",eligibility:"preview",colorIdentity:"G"}],pairing:(x,y)=>({status:"current",valid:x===a&&y===b})};
 return {snapshot,admission,catalog,now};
}
test("no source admission, revoked or changed revision means no shelves",()=>{
 for(const mutate of [x=>delete x.admission,x=>x.admission.status="revoked",x=>x.admission.revision="c".repeat(64),x=>x.snapshot.source="EDHREC",x=>x.now+=86400000*3]){
  const f=fixture();mutate(f);const r=createDiscoveryRankings(f);assert.deepEqual(r.sections,[]);assert.equal(r.competitive,null);
 }
});
test("ranking uses canonical legal configurations, preserves exact rank, scope and denominators",()=>{
 const r=createDiscoveryRankings(fixture());const [popular,trending]=r.sections;
 assert.equal(popular.label,"Popular in EverCraft");assert.deepEqual(popular.sample,{decks:100,contributors:50});assert.equal(popular.rankedConfigurations,5);assert.equal(popular.unresolvedConfigurations,2);
 assert.deepEqual(popular.rows.map(x=>[x.rank,x.cards.map(c=>c.oracleId),x.deckShare]),[[1,[a,b],.25],[3,[c],.15],[4,[a],.1]]);
 assert.equal(popular.rows[0].colorIdentity,"WB");assert.equal(trending.label,"Trending in EverCraft");assert.deepEqual(trending.previous.sample,{decks:100,contributors:50});assert.equal(trending.rows[0].shareChange,.15);assert.equal(r.competitive,null);
});
test("partial, expired or revoked catalog/rules withhold all rankings",()=>{
 for(const mutate of [x=>x.catalog.sources.catalog.coverage="partial",x=>x.catalog.sources.rules.status="revoked",x=>x.catalog.sources.rules.asOf="2026-12-23T00:00:00Z",x=>x.catalog.sources.catalog.asOf="2026-12-26T00:00:00Z"]){const f=fixture();mutate(f);assert.deepEqual(createDiscoveryRankings(f).sections,[]);}
});
test("missing or duplicate identities and unverified pairs never become false card rankings",()=>{
 const f=fixture();f.catalog.rows.push({...f.catalog.rows[0]});f.catalog.pairing=()=>({status:"unavailable",valid:null});const r=createDiscoveryRankings(f);assert.deepEqual(r.sections[0].rows.map(x=>x.cards[0].oracleId),[c]);assert.equal(r.sections[0].rows[0].rank,3);
});
test("trends without comparable window remain absent, no synthetic popularity fallback",()=>{
 const f=fixture();f.snapshot.previous=null;assert.deepEqual(createDiscoveryRankings(f).sections.map(s=>s.metric),["popular"]);f.snapshot.current={...f.snapshot.current,deckTotal:null,contributorTotal:null,commanderSets:[],mainboardCards:[]};assert.deepEqual(createDiscoveryRankings(f).sections,[]);
});
test("release-feed-only identities require current release evidence and the visible page is bounded",()=>{
 const f=fixture();f.catalog.rows[0].source="release-feed";
 assert.deepEqual(createDiscoveryRankings(f).sections[0].rows.map(r=>r.cards[0].oracleId),[c]);
 f.catalog.sources.releases={status:"current",asOf};f.limit=1;
 const result=createDiscoveryRankings(f);assert.equal(result.sections[0].rows.length,1);assert.deepEqual(result.sections[0].rows[0].cards.map(x=>x.oracleId),[a,b]);assert.equal(result.sections[0].rankedConfigurations,5);
});
