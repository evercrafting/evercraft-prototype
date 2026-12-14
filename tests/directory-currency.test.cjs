const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=fs.readFileSync(require.resolve("../app.js"),"utf8");
const block=app.slice(app.indexOf("const directoryFXEndpoint="),app.indexOf("function quoteUSD("));
const day="2026-12-11";
const now=Date.parse("2026-12-13T18:00:00Z");
const header="KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE,OBS_STATUS";
const csv=(date=day,rate="1.082",status="A")=>header+"\nEXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,"+date+","+rate+","+status;
function make(){
 const submitted=[];
 const context={h:{prefs:{}},M:{base:"cards"},document:{hidden:false},navigator:{onLine:true},Date:class extends Date{static now(){return now;}},
   xe:(value,preorder)=>(preorder?"Preorder ":"")+"$"+value.toFixed(2),
   euroQuote:new Intl.NumberFormat("en-US",{style:"currency",currency:"EUR"}),
   priceStillChecking:()=>false,AbortController,setTimeout,clearTimeout,quoteUI:()=>{},
   fetch:(url,opts)=>{submitted.push({url,opts});return Promise.resolve({ok:true,headers:new Headers({"content-type":"text/csv"}),text:()=>Promise.resolve(csv())})}};
 const api=runInNewContext(block+"\n({parseDirectoryFX,directoryQuoteDisplay,h,write:value=>{directoryFX=value},done:()=>directoryFXPending})",context);
 return {api,submitted};
}
test("only the exact official dated reference is valid; no stale, impossible, or provisional rate",()=>{
 const {api}=make();
 assert.equal(api.parseDirectoryFX(csv(),now).usd,1.082);
 assert.equal(api.parseDirectoryFX(csv(),now).day,day);
 for(const rejected of [csv("2026-11-30"),csv("2026-12-14"),csv("2026-12-32"),csv(day,"0"),csv(day,"99"),csv(day,"1e2"),csv(day,"1.08","P"),csv().replace("EXR.D.USD.EUR","EXR.D.CAD.EUR"),csv()+"\nunexpected row",csv()+" ".repeat(4096)]){
  assert.equal(api.parseDirectoryFX(rejected,now),null);
 }
});
test("one anonymous request only for mismatched quotes, accurate display rounding and status",async()=>{
 const {api,submitted}=make();
 const quote=(currency,amount,kind="market",label="Market")=>({currency,amount,kind,label});
 assert.equal(api.directoryQuoteDisplay(quote("USD",24.95)).label,"$24.95");
 assert.equal(submitted.length,0);
 assert.equal(api.directoryQuoteDisplay(quote("EUR",24.95)).label,"No USD price");
 api.directoryQuoteDisplay(quote("EUR",9));
 assert.equal(submitted.length,1);
 assert.equal(submitted[0].opts.credentials,"omit");
 assert.equal(submitted[0].opts.referrerPolicy,"no-referrer");
 assert.equal(submitted[0].opts.redirect,"error");
 assert.equal(new URL(submitted[0].url).hostname,"data-api.ecb.europa.eu");
 await api.done();
 assert.equal(api.directoryQuoteDisplay(quote("EUR",24.95)).label,"≈$27.00");
 assert.equal(api.directoryQuoteDisplay(quote("EUR",24.95,"estimate")).label,"≈$27.00 est.");
 assert.equal(api.directoryQuoteDisplay(quote("EUR",24.95,"alternative","Last verified · Cardmarket")).label,"≈$27.00 last");
 assert.equal(api.directoryQuoteDisplay(quote("EUR",24.95),null,true).label,"≈$27.00 preorder");
 api.h.prefs.cxCurrency="EUR";
 assert.equal(api.directoryQuoteDisplay(quote("USD",27)).label,"≈€24.95");
 assert.equal(api.directoryQuoteDisplay(quote("EUR",24.95)).label,"€24.95");
 api.write({usd:1.082,day:"2026-11-30"});
 assert.equal(api.directoryQuoteDisplay(quote("USD",27)).label,"No EUR price");
 assert.equal(api.directoryQuoteDisplay(null).label,"No price");
});

test("Directory never coerces malformed amounts or unknown currency; a literal zero quote stays explicit",()=>{
 const {api,submitted}=make();
 for(const amount of [NaN,Infinity,-Infinity,-2,null,undefined,"NaN","1.20",{}]){
  assert.equal(api.directoryQuoteDisplay({amount,currency:"EUR",kind:"market"}).label,"No price");
 }
 assert.equal(submitted.length,0,"invalid quotes cannot schedule conversion");
 assert.equal(api.directoryQuoteDisplay({amount:2,currency:"invalid",kind:"market"}).label,"No price");
 assert.equal(api.directoryQuoteDisplay({amount:0,currency:"USD",kind:"market"}).label,"$0.00");
 api.h.prefs.cxCurrency="EUR";
 assert.equal(api.directoryQuoteDisplay({amount:12,currency:"EUR",kind:"alternative"}).label,"€12.00");
});
