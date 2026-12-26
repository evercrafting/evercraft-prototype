import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {buildCommanderIntelligence,buildCommanderIntelligenceAsync} from "../commander-intelligence/v1.mjs";

const oid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const now=Date.parse("2026-12-25T16:00:00Z");
const catalog=n=>({oracle_id:oid(n),name:"Card "+n,type_line:"Legendary Creature — Human",legal_commander:"legal",color_identity:["W"],oracle_text:"",keywords:[]});
const feed=(n,released="2026-12-25",preview=false)=>({oid:oid(n),n:"Card "+n,tl:"Legendary Creature — Human",ci:["W"],legal:preview?"pending_release":"legal",kw:[],ot:"",preview,relState:"confirmed",reprint:false,released});
const evidence=()=>({schema:1,source:"scryfall-default-cards",asOf:"2026-12-25T10:06:28.825000+00:00",windowStart:"2026-09-27",windowEnd:"2026-12-25",coverage:"complete",rows:[
 {oracleId:oid(1),earliestPaperDate:"2026-10-25",firstNonReprintPrintingId:oid(11)},
 {oracleId:oid(2),earliestPaperDate:"2020-01-01",firstNonReprintPrintingId:oid(12)},
 {oracleId:oid(3),earliestPaperDate:"2026-12-24",firstNonReprintPrintingId:null},
 {oracleId:oid(4),earliestPaperDate:"2026-12-25",firstNonReprintPrintingId:oid(14)}
]});
const input=()=>({catalogCards:[1,2,3,4,5,6].map(catalog),catalogRevision:"20261225100203",releaseCards:[feed(2),feed(3),feed(4,"2026-12-24"),feed(5),feed(7,"2027-01-12",true)],releaseAsOf:"2026-12-25",now,
 classify:{eligibility:c=>c.preview?"preview":"solo",tags:()=>[],tribes:()=>[],potential:()=>null,pair:()=>({ok:false})}});
const row=(m,n)=>m.rows.find(x=>x.oracleId===oid(n));

test("confirmed older-than-feed first dates appear, older reprint and contradictory source do not masquerade as newest",()=>{
 const r=buildCommanderIntelligence({...input(),firstPaperReleases:evidence()});
 assert.equal(r.sources.firstPaperReleases.status,"current");
 assert.equal(r.sources.firstPaperReleases.coverage,"complete");
 assert.deepEqual(r.recent,[oid(5),oid(1)]);
 assert.equal(row(r,1).firstReleaseSource,"scryfall-default-cards");
 assert.equal(row(r,1).firstReleasePrintingId,oid(11));
 assert.equal(row(r,2).firstReleaseDate,"2020-01-01");
 assert.equal(row(r,3).firstReleaseDate,null);
 assert.equal(row(r,4).firstReleaseDate,null);
 assert.equal(row(r,5).firstReleaseSource,"release-feed");
 assert.equal(row(r,6).firstReleaseDate,null);
 assert.deepEqual(r.upcoming,[oid(7)]);
});
test("known already-released candidate cannot be promoted into future preview",()=>{
 const source=evidence();
 source.rows.push({oracleId:oid(7),earliestPaperDate:"2026-12-20",firstNonReprintPrintingId:null});
 const m=buildCommanderIntelligence({...input(),firstPaperReleases:source});
 assert.deepEqual(m.upcoming,[]);
});
test("bad/absent optional evidence does not invalidate the existing verified 30-day feed",()=>{
 const baseline=buildCommanderIntelligence(input());
 for(const mutate of [
  x=>x.rows.push({...x.rows[0]}),
  x=>x.windowStart="2026-09-28",
  x=>x.asOf="2026-12-30T10:00:00.000Z",
  x=>x.rows[0].earliestPaperDate="2027-01-01",
  x=>x.rows[0].firstNonReprintPrintingId="invalid",
  x=>x.source="another-site"
 ]){
  const x=evidence();mutate(x);const r=buildCommanderIntelligence({...input(),firstPaperReleases:x});
  assert.equal(r.sources.firstPaperReleases.status,"unavailable");
  assert.deepEqual(r.recent,baseline.recent);
  assert.deepEqual(r.upcoming,baseline.upcoming);
 }
});
test("stale evidence preserves its original timestamp, revoked evidence is suppressed, async output matches",async()=>{
 const x={...input(),now:Date.parse("2026-12-28T16:00:00Z"),firstPaperReleases:evidence()};
 const r=buildCommanderIntelligence(x);
 assert.equal(r.sources.firstPaperReleases.status,"stale");
 assert.equal(r.sources.firstPaperReleases.asOf,x.firstPaperReleases.asOf);
 assert.equal(row(r,1).firstReleaseDate,"2026-10-25");
 const asyncResult=await buildCommanderIntelligenceAsync(x,{sliceMs:1});
 assert.deepEqual(JSON.parse(JSON.stringify(asyncResult)),JSON.parse(JSON.stringify(r)));
 const revoked=buildCommanderIntelligence({...x,revokedSources:["scryfall"]});
 assert.equal(revoked.sources.firstPaperReleases.status,"revoked");
 assert.equal(revoked.rows.length,0);
});
test("existing publisher stream, retained-data rules and exact first-paper evidence Python fixtures",()=>{
 execFileSync("python3",["tests/commander-first-release-evidence.test.py"],{stdio:"pipe"});
});
