const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const app=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
test('complete exact-scope cached prices are ready on launch and retained during renewal, without showing partial estimates as complete',()=>{
 const source=app.slice(app.indexOf('const deckCoverMarketSnapshots='),app.indexOf('function deckCoverMarketLabel('));
 let summary={scope:'exact',count:100,priced:100,estimated:22,usd:125,refreshing:false,checking:0};
 const snap=vm.runInNewContext(source+';deckCoverMarketSnapshot',{navigator:{onLine:true},deckMarketSummary:()=>summary});
 const deck={};
 const initial=snap(deck,false);
 assert.equal(initial.usd,125);assert.equal(initial.estimated,22);
 summary={...summary,priced:30,usd:30,refreshing:true,checking:70};
 assert.equal(snap(deck,true),initial);
 summary={...summary,scope:'changed printing'};
 assert.equal(snap(deck,false),null);
 assert.equal(snap(deck,true),null);
 summary={...summary,priced:100,usd:130,checking:0,refreshing:false};
 assert.equal(snap(deck,true).usd,130);
 const another={};
 summary={...summary,refreshing:true};
 const firstDuringRefresh=snap(another,true);
 summary={...summary,priced:20,checking:80};
 assert.equal(snap(another,true),firstDuringRefresh);
});

test('foreground entry reconciles a completed held policy without waiting for the network deadline',()=>{
 const source=app.slice(app.indexOf('let commanderRetryTimer=0;'),app.indexOf('/* Decklist card detail:',app.indexOf('let commanderRetryTimer=0;')));
 assert.match(source,/const key=currentCommanderRuntime\(\)\?\.policy\?\.artifactSha256\?\?null;\s*if\(key!==commanderRenderedPolicyKey\|\|Date.now\(\)>=commanderRuntimeNext\)void reconcileCommanderPolicy\(\)/);
});

test('cold documents retain validated exact aliases and bounded public comparable receipts',()=>{
 const source=app.slice(app.indexOf('const priceQuotes=new Map()'),app.indexOf('function priceSubject('));
 const id='bbd9aba4-6db6-417b-8515-5617f0acdc9b',now=Date.now(),oracle='0dd894cb-1968-471c-af08-ea7ec5ce8428';
 const valid={id,usdAt:now,checkedAt:now,oracle,markets:{nonfoil:{last:2,lastAt:now}}};
 const rows=[[id,valid],['c14/25/en',valid],['oracle:'+oracle,{checkedAt:now,ids:[id,'bad']}],['bad',valid],['oracle:bad',{checkedAt:now,ids:[id]}]];
 const result=vm.runInNewContext(source+';({quotes:[...priceQuotes],related:[...priceRelated]})',{localStorage:{getItem:()=>JSON.stringify(rows)},priceKeepFor:30*86400000,priceFreshFor:6*3600000});
 assert.equal(result.quotes.length,2);assert.equal(result.quotes[1][0],'c14/25/en');
 assert.equal(result.related.length,1);assert.equal(result.related[0][1].ids.length,1);assert.equal(result.related[0][1].ids[0],id);
});
