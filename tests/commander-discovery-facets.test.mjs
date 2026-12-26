import test from "node:test";
import assert from "node:assert/strict";
import {createFacetExplorer} from "../commander-intelligence/discovery-facets.mjs";
const id=i=>"a1111111-1111-4111-8111-"+String(i).padStart(12,"0");
const row=(i,name,extra={})=>({oracleId:id(i),name,eligibility:"solo",creatureTypes:["Time Lord"],mechanics:["First strike"],strategies:["Combat"],...extra});
const source={status:"current",coverage:"complete",revision:"20261225100203",asOf:"2026-12-25T10:02:03Z"};
const snapshot=(rows,index,extra={})=>({schema:1,sources:{catalog:{...source,...extra},releases:{status:"current",asOf:"2026-12-25T00:00:00Z"}},rows,index,external:{commanderPopularity:{status:"authorization-required",data:null}}});
test("all actual observed categories, alphabetic search and separate preview counts",()=>{
  const rows=[row(1,"Zed"),row(2,"Alpha"),row(3,"Preview",{eligibility:"preview"}),row(4,"Aardvark",{creatureTypes:["Ætherborn"]})];
  const x=createFacetExplorer(snapshot(rows,{creatureType:{"Time Lord":[id(1),id(2),id(3)],"Ætherborn":[id(4)]},mechanic:{"First strike":rows.map(x=>x.oracleId)},strategy:{Combat:rows.map(x=>x.oracleId)}}));
  assert.equal(x.browse().groups.length,3);
  assert.equal(x.browse({group:"creatureType",search:"time lord"}).entries[0].commanderCount,2);
  assert.equal(x.browse({group:"creatureType",search:"time lord"}).entries[0].previewCount,1);
  assert.equal(x.browse({group:"creatureType",search:"æther"}).entries[0].label,"Ætherborn");
  const chosen=x.select({group:"creatureType",key:"Time Lord"});
  assert.deepEqual(chosen.oracleIds,[id(2),id(1)]);
  assert.equal(chosen.query,"(oracleid:"+id(2)+" or oracleid:"+id(1)+")");
  const upcoming=x.select({group:"creatureType",key:"Time Lord",preview:true});
  assert.deepEqual(upcoming.oracleIds,[id(3)]);assert.equal(upcoming.query,null);
});
test("large real taxonomy paginates without hiding categories or injecting query strings",()=>{
  const rows=Array.from({length:70},(_,i)=>row(i+1,"Card "+String(i).padStart(3,"0"),{creatureTypes:["Type "+i,"Common"]}));
  const idx=Object.fromEntries(rows.map((r,i)=>["Type "+i,[r.oracleId]]));idx.Common=rows.map(r=>r.oracleId);
  const x=createFacetExplorer(snapshot(rows,{creatureType:idx,mechanic:{},strategy:{}}));
  assert.equal(x.browse({pageSize:16}).total,71);
  assert.equal(x.browse({pageSize:16,page:5}).entries.length,7);
  assert.equal(x.select({group:"creatureType",key:"Common",pageSize:999}).oracleIds.length,24);
  assert.equal(x.select({group:"creatureType",key:"Common",page:3}).oracleIds.length,22);
  assert.equal(x.select({group:"creatureType",key:'Common OR f:commander'}).query,null);
});
test("stale and partial provenance is not passed off as comprehensive current data",()=>{
  const x=createFacetExplorer(snapshot([row(1,"A")],{creatureType:{"Time Lord":[id(1)]}},{status:"stale",coverage:"partial"}));
  assert.equal(x.browse().status,"stale");assert.equal(x.browse().complete,false);
  assert.equal(x.select({group:"creatureType",key:"Time Lord"}).asOf,source.asOf);
  const revoked=createFacetExplorer(snapshot([row(1,"A")],{creatureType:{"Time Lord":[id(1)]}},{status:"revoked"}));
  assert.equal(revoked.browse().total,0);assert.equal(revoked.browse().status,"unavailable");
  assert.equal(revoked.select({group:"creatureType",key:"Time Lord"}).query,null);
});
test("bad, duplicate or inconsistent index members do not fabricate cards or counts",()=>{
  const x=createFacetExplorer(snapshot([row(1,"A"),row(2,"B"),row(2,"duplicate"),row(3,"C",{creatureTypes:["Other"]})],{creatureType:{"Time Lord":[id(1),id(1),id(2),id(3),"bad id"]}}));
  assert.equal(x.browse().entries[0].commanderCount,1);
  assert.deepEqual(x.select({group:"creatureType",key:"Time Lord"}).oracleIds,[id(1)]);
});

test("unavailable release feed cannot advertise previews or supply legal-query results",()=>{
  const data=snapshot([row(1,"A"),row(2,"Future",{eligibility:"preview"})],{creatureType:{"Time Lord":[id(1),id(2)]}});
  data.sources.releases={status:"unavailable"};
  const x=createFacetExplorer(data);
  assert.equal(x.browse().entries[0].previewCount,0);
  assert.equal(x.browse().releases.status,"unavailable");
  assert.equal(x.select({group:"creatureType",key:"Time Lord",preview:true}).query,null);
});
