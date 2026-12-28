const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const app=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const start=app.indexOf("function isPaperPrintingFor("),end=app.indexOf("function Xi(",start);
const oracle="bdb1e24d-783a-494f-8e14-f86af3c736ba";
const raw=(id,over={})=>({id,oracle_id:oracle,set:"fic",collector_number:id,games:["paper"],finishes:["nonfoil"],...over});
const first=raw("first"),second=raw("second"),foreign=raw("foreign",{oracle_id:"another"}),digital=raw("digital",{digital:true});
function fixture(fetcher){
 let calls=0,stored=[];
 const cache={match:async()=>null,put:async(key,response)=>stored.push(await response.json()),keys:async()=>[]};
 const ctx=vm.createContext({URL,Response,location:{href:"https://test.invalid/"},Date,navigator:{onLine:true},
  Ne:{nonfoil:"Non-foil",foil:"Foil"},priceReceivedAt:new WeakMap(),
  isDigitalOnlySet:()=>false,rememberPriceRow(){},
  readRecentEntry:(map,k)=>map.get(k),rememberRecentEntry:(map,k,v)=>map.set(k,v),
  caches:{open:async()=>cache},Ee:async(url,options)=>{calls++;return fetcher(url,options,calls)}});
 const f=vm.runInContext(app.slice(start,end)+";({Ur,printingPartialRecords,printingRecords,fetchPrintingPage})",ctx);
 return {...f,stored,calls:()=>calls};
}
test("transient network failure retries once without escaping the shared scheduler",async()=>{
 const f=fixture((url,opts,count)=>{assert.equal(opts.retryTransient,true);if(count===1)throw new TypeError("connection");return {data:[first],has_more:false}});
 const result=await f.Ur({oid:oracle});
 assert.deepEqual(Array.from(result,r=>r.id),["first"]);assert.equal(f.calls(),2);assert.equal(f.stored.length,1);
});
test("failed later page retains only verified paper rows, never writes a partial cache, and next request restores the complete catalog",async()=>{
 let healthy=false;
 const f=fixture((url,options)=>{
  if(url.includes("page=2")){
   if(!healthy)throw Error("Scryfall 503");
   return {data:[second],has_more:false};
  }
  return {data:[first,foreign,digital],has_more:true,next_page:"https://api.scryfall.com/cards/search?page=2"};
 });
 await assert.rejects(f.Ur({oid:oracle}),/503/);
 assert.deepEqual(Array.from(f.printingPartialRecords.get(oracle).rows,r=>r.id),["first"]);assert.equal(f.stored.length,0);
 assert.equal(f.printingRecords.has(oracle),false);
 healthy=true;
 const result=await f.Ur({oid:oracle});
 assert.deepEqual(Array.from(result,r=>r.id),["first","second"]);assert.equal(f.printingPartialRecords.has(oracle),false);
 assert.equal(f.stored.length,1);
});
test("rate limiting is never immediately retried or mistaken for a completed catalog",async()=>{
 const f=fixture(()=>{throw Error("Scryfall asked us to slow down.")});
 await assert.rejects(f.Ur({oid:oracle}),/slow down/);
 assert.equal(f.calls(),1);assert.equal(f.stored.length,0);
});
