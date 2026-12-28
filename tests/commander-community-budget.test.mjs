import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {publicDeckBudget} from "../commander-intelligence/community-discovery.mjs";
const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
const card=(n,qty=1,finish="nonfoil")=>({printingId:id(n+100),oracleId:id(n),finish,quantity:qty});
const deck={commanders:[card(1),card(2,1,"foil")],cards:[card(3,97),card(4,1,"etched")]};
const market=(ref,cents=125)=>({...ref,status:"current",currency:"USD",cents});
test("exact 100-card paired valuation includes commanders and actual quantities and finishes",()=>{
 const seen=[];
 const result=publicDeckBudget(deck,(ref,options)=>{seen.push([ref,options]);return market(ref,ref.finish==="foil"?300:ref.finish==="etched"?250:125);},{refresh:true});
 assert.deepEqual(result,{status:"current",cents:12800,priced:100});
 assert.equal(seen.length,4);
 assert(seen.every(([,opt])=>opt.refresh===true));
 assert.deepEqual(seen.map(([ref])=>ref.finish),["nonfoil","foil","nonfoil","etched"]);
});
test("no partial total, old/comparable/foreign/wrong-print or wrong-finish estimates",()=>{
 for(const bad of [{status:"last"},{status:"estimate"},{currency:"EUR"},{oracleId:id(9)},{printingId:id(999)},{finish:"nonfoil"},{cents:0},{cents:NaN}]){
  const result=publicDeckBudget(deck,ref=>({...market(ref),...(ref.finish==="foil"?bad:{})}));
  assert.deepEqual(result,{status:"unavailable",cents:null,priced:99});
 }
 assert.deepEqual(publicDeckBudget(deck,ref=>ref.finish==="foil"?{...ref,status:"pending"}:market(ref)),{status:"pending",cents:null,priced:99});
});
test("incomplete lists are not quoted; duplicate exact rows reuse one quote",()=>{
 let calls=0;
 const reader=ref=>{calls++;return market(ref)};
 assert.equal(publicDeckBudget({...deck,cards:[card(3,97)]},reader).status,"unavailable");
 assert.equal(publicDeckBudget({...deck,cards:[null]},reader).status,"unavailable");
 assert.equal(calls,0);
 const duplicate={commanders:[card(1)],cards:[card(3,50),card(3,49)]};
 assert.deepEqual(publicDeckBudget(duplicate,reader),{status:"current",cents:12500,priced:100});
 assert.equal(calls,2);
});
test("installed adapter requires exact paper identity, finish, current USD and uses existing shared cache/queue",()=>{
 const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
 const get=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 const ref={printingId:id(101),oracleId:id(1),finish:"foil"};
 let outcome={kind:"market",amount:2.34,currency:"USD"}, calls=[];
 const priceQuotes=new Map(),pricePending=new Map();
 const ctx=vm.createContext({priceUUID:/^[a-f0-9-]{36}$/,priceQuotes,pricePending,Ne:{foil:1,nonfoil:1,etched:1},priceAge:n=>n,priceFreshFor:60,navigator:{onLine:true},
   resolvePrice:(subject,options)=>{calls.push([subject,options]);return outcome;}});
 vm.runInContext(get("function readCommanderPublicQuote(","function priceStillChecking("),ctx);
 const read=()=>JSON.parse(JSON.stringify(ctx.readCommanderPublicQuote(ref,{refresh:true})));
 const record={id:ref.printingId,oracle:ref.oracleId,paper:true,markets:{foil:{}},checkedAt:1};
 priceQuotes.set(ref.printingId,record);
 assert.deepEqual(read(),market(ref,234));
 assert.equal(calls[0][1].estimate,false);assert.equal(calls[0][1].refresh,true);
 for(const changed of [{oracle:id(5)},{paper:false},{id:id(999)},{markets:{}},{checkedAt:60}]){
  priceQuotes.set(ref.printingId,{...record,...changed});assert.equal(read().status,"unavailable");
 }
 priceQuotes.set(ref.printingId,record);
 for(const result of [{kind:"last",currency:"USD",amount:2},{kind:"market",currency:"EUR",amount:2}]){
  outcome=result;assert.equal(read().status,"unavailable");
 }
 priceQuotes.delete(ref.printingId);pricePending.set(ref.printingId,"exact");
 assert.equal(read().status,"pending");
 ctx.navigator.onLine=false;assert.equal(read().status,"unavailable");assert.equal(calls.at(-1)[1].refresh,false);
});
