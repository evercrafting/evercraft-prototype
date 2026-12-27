const {test}=require('node:test');
const assert=require('node:assert/strict');
const rankDeckSynergies=async options=>(await import('../synergy-intelligence.mjs')).rankDeckSynergies(options);
const card=(name,type_line,oracle_text,cmc=3,color_identity=['W'])=>({name,oracle_id:name,type_line,oracle_text,cmc,color_identity,legal_commander:'legal'});
const commander=card('Token General','Legendary Creature — Human','Whenever you create one or more tokens, draw a card.');
const maker=card('Token Maker','Creature — Human','When Token Maker enters, create two 1/1 white Soldier creature tokens.');
const draw=card('Draw Artifact','Artifact','{T}: Draw a card.');
const tokenDoubler=card('Token Doubler','Enchantment','If one or more tokens would be created under your control, twice that many of those tokens are created instead.');
const counterPayoff=card('Counter Payoff','Creature — Human','Whenever one or more +1/+1 counters are put on a creature you control, draw a card.');
const counterSource=card('Counter Source','Creature — Human','When Counter Source enters, put two +1/+1 counters on target creature you control.');
const genericLand=card('Generic Land','Land','{T}: Add {W}.',0);
const landCommander=card('Land General','Legendary Creature — Human','Landfall — Whenever a land enters the battlefield under your control, create a 1/1 white Soldier creature token.');
const landEngine=card('Land Engine','Artifact','You may play an additional land on each of your turns.');
const rank=(roster,catalog)=>rankDeckSynergies({catalog,roster:roster.map((card,i)=>({card,commander:i===0})),colors:['W'],eligible:c=>c.legal_commander==='legal',yieldTask:()=>Promise.resolve()});
test('token strategy favors supported payoff over unrelated counter payoff',async()=>{
 const r=await rank([commander,maker,draw],[counterPayoff,tokenDoubler,genericLand]);
 assert.equal(r.results[0].name,tokenDoubler.name);
 assert(!r.results.find(x=>x.name===counterPayoff.name)?.evidence.some(x=>x.key==='counter'));
});
test('counter triggers are not false counter sources; genuine sources remain supported',async()=>{
 const counterCommander=card('Counter General','Legendary Creature — Human','Whenever one or more +1/+1 counters are put on a creature you control, draw a card.');
 let r=await rank([counterCommander,draw],[counterPayoff,counterSource]);
 assert.equal(r.results[0].name,counterSource.name);
 assert(!r.results.find(x=>x.name===counterPayoff.name)?.evidence.some(x=>x.key==='counter'));
 r=await rank([counterCommander,counterSource],[counterPayoff]);
 assert(r.results[0]?.evidence.some(x=>x.key==='counter'));
});
test('supported land strategies can still recommend a real land engine',async()=>{
 const r=await rank([landCommander,maker],[landEngine,genericLand]);
 assert.equal(r.results[0].name,landEngine.name);
 assert(r.results[0].commanderFit);
});
test('identity, color, legality and cancellation remain strict',async()=>{
 const r=await rank([commander,maker],[maker,{...tokenDoubler,color_identity:['B']},{...tokenDoubler,name:'Banned',legal_commander:'banned'},tokenDoubler]);
 assert.deepEqual(r.results.map(x=>x.name),[tokenDoubler.name]);
 const stop=new AbortController();stop.abort();
 assert.equal(await rankDeckSynergies({catalog:[tokenDoubler],roster:[{card:commander,commander:true}],colors:['W'],signal:stop.signal}),null);
});
test('a counter-trigger clause cannot supply the very counter it requires',async()=>{
 const falseSource=card('Trigger-only Commander','Legendary Creature — Human','Whenever you put one or more +1/+1 counters on a creature, draw a card.');
 const r=await rank([falseSource,draw],[counterPayoff]);
 assert(!r.results.some(row=>row.evidence.some(e=>e.key==='counter')),'unsupported counter trigger was treated as a counter producer');
});
test('real Adeline token roster promotes token engines above incidental utility lands',async()=>{
 const {readFileSync}=require('node:fs'),{gunzipSync}=require('node:zlib'),{join}=require('node:path');
 const catalog=Array.from({length:6},(_,i)=>JSON.parse(gunzipSync(readFileSync(join(__dirname,'..','upgrade-catalog-'+i+'.bin'))))).flat();
 const byName=new Map(catalog.map(c=>[c.name,c]));
 const names=['Adeline, Resplendent Cathar','Hero of Bladehold','Myrel, Shield of Argive','Welcoming Vampire','Mentor of the Meek','Skullclamp','Anointed Procession','Intangible Virtue'];
 const roster=names.map((name,i)=>({card:byName.get(name),commander:i===0}));
 assert(roster.every(row=>row.card));
 const r=await rankDeckSynergies({catalog,roster,colors:['W'],eligible:c=>c.legal_commander==='legal',yieldTask:()=>Promise.resolve()});
 assert(r.checked>30000);assert(r.results.length>=100);
 const top=r.results.slice(0,10).map(row=>row.name);
 assert(top.includes("Caretaker's Talent"));
 assert(r.results.findIndex(row=>row.name==="Caretaker's Talent")<r.results.findIndex(row=>row.name==="Trading Post")&&!top.includes("Lazotep Quarry"),'incidental utility cards displaced token engine matches');
 assert(r.results.slice(0,100).every(row=>row.card.color_identity.every(c=>c==='W')&&row.evidence.length&&row.card.legal_commander==='legal'));
});
test('unverified rules settle visibly even if catalog is still loading, with exact-run rebinding',async()=>{
 const {readFileSync}=require('node:fs'),{join}=require('node:path'),{runInNewContext}=require('node:vm');
 const app=readFileSync(join(__dirname,'..','app.js'),'utf8');
 const code=app.slice(app.indexOf('function prepareDeckSynergy('),app.indexOf('function activateDeckSynergy('));
 const run={},deck={id:'gisa'},state={status:'loading',checked:0,results:[],bySlug:new Map()};
 let renders=0;
 const sandbox={AbortController,Promise,E:deck,M:{base:'analysis'},accountShellDocument:null,
  Ht:()=>'current',hasReadinessDraft:()=>false,ue:()=>run,synergyPageState:()=>state,
  currentCommanderRuntime:()=>null,refreshCommanderRuntime:async()=>null,
  loadRecommendationCatalog:()=>new Promise(()=>{}),synergyModuleRequest:Promise.resolve({}),
  document:{querySelector:()=>null},refreshSynergyResults:()=>renders++,h:{prefs:{}},};
 runInNewContext(code+'\nthis.prepare=prepareDeckSynergy;',sandbox);
 const work=sandbox.prepare(deck);
 sandbox.E={...deck};sandbox.M.base='synergy';
 let timer;
 try{await Promise.race([work,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('unverified policy was blocked by catalog')),250))]);}finally{clearTimeout(timer)}
 assert.equal(state.status,'unavailable');assert.equal(state.checked,0);assert.equal(state.request,null);assert(renders>0);
});
test('verified cached catalog ranks once and reuses exact results across deck tabs',async()=>{
 const {readFileSync}=require('node:fs'),{join}=require('node:path'),{runInNewContext}=require('node:vm');
 const app=readFileSync(join(__dirname,'..','app.js'),'utf8');
 const code=app.slice(app.indexOf('function prepareDeckSynergy('),app.indexOf('function activateDeckSynergy('));
 const run={},deck={id:'gisa',cards:{cmd:1},cmd:['cmd']},state={status:'loading',checked:0,results:[],bySlug:new Map()},policy={};
 const row={name:'Exact Match',card:{name:'Exact Match',oracle_id:'match',legal_commander:'legal'},evidence:[]};
 let rankings=0;
 const model={rankDeckSynergies:async()=>{rankings++;return {checked:31609,results:[row]}}};
 const sandbox={AbortController,Promise,E:deck,M:{base:'analysis'},accountShellDocument:null,
  Ht:()=>'current',hasReadinessDraft:()=>false,ue:()=>run,synergyPageState:()=>state,
  currentCommanderRuntime:()=>policy,refreshCommanderRuntime:async()=>policy,commanderLegalFor:card=>card.legal,
  EvercraftRecommendationCatalog:[row.card],loadRecommendationCatalog:async()=>true,
  recommendationCatalogRevision:'20261226',synergyModuleRequest:Promise.resolve(model),
  ee:()=>({n:'Commander'}),Ft:()=>['W'],nt:name=>name.toLowerCase(),
  document:{querySelector:()=>null},refreshSynergyResults:()=>{},h:{prefs:{noInfinite:false}},navigator:{connection:{saveData:true}}};
 runInNewContext(code+'\nthis.prepare=prepareDeckSynergy;',sandbox);
 await sandbox.prepare(deck);
 assert.equal(state.status,'ready');assert.equal(state.results[0],row);assert.equal(state.checked,31609);
 sandbox.E={...deck};sandbox.M.base='synergy';
 await sandbox.prepare(sandbox.E);
 assert.equal(rankings,1);assert.equal(state.bySlug.get('exact match'),row);
});
