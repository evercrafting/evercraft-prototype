const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {gunzipSync}=require('node:zlib');
const {runInNewContext}=require('node:vm');
const path=require('node:path');
const root=path.join(__dirname,'..');
const app=readFileSync(path.join(root,'app.js'),'utf8');
const part=(first,last)=>app.slice(app.indexOf(first),app.indexOf(last,app.indexOf(first)));
const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5))}throw Error('condition did not settle')};
test('mechanical ranking completes during policy outage; only a current receipt admits ranked cards',async()=>{
 const run={},deck={id:'gisa',cards:{cmd:1},cmd:['cmd']};
 const state={status:'loading',checked:0,results:[],bySlug:new Map()};
 const raw={name:'Fit',oracle_id:'fit',legal_commander:'legal'},blocked={name:'Blocked',oracle_id:'blocked',legal_commander:'legal'};
 const rows=[raw,blocked].map(card=>({name:card.name,card,evidence:[]}));
 let policy=null,rankings=0,renders=0;
 const sandbox={AbortController,Promise,E:deck,M:{base:'synergy'},accountShellDocument:null,Ht:()=>'current',hasReadinessDraft:()=>false,ue:()=>run,synergyPageState:()=>state,
  currentCommanderRuntime:()=>policy,refreshCommanderRuntime:async()=>policy,commanderLegalFor:card=>card.oid==='blocked'?'banned':card.legal,
  EvercraftRecommendationCatalog:[raw,blocked],loadRecommendationCatalog:async()=>true,recommendationCatalogRevision:'20261226000000',
  synergyModuleRequest:Promise.resolve({rankDeckSynergies:async()=>{rankings++;return {checked:31606,results:rows}}}),
  ee:()=>({n:'Commander'}),Ft:()=>['B'],nt:n=>n.toLowerCase(),document:{querySelector:()=>null},
  refreshSynergyResults:()=>renders++,h:{prefs:{noInfinite:false}},navigator:{connection:{saveData:true}}};
 runInNewContext(part('function prepareDeckSynergy(','function activateDeckSynergy(')+part('function validateSynergyPagePolicy(','function synergyPageStatus(')+'\nthis.prepare=prepareDeckSynergy;this.validate=validateSynergyPagePolicy;',sandbox);
 await sandbox.prepare(deck);await waitFor(()=>state.mechanical);
 assert.equal(state.checked,0);assert.equal(state.bySlug.size,0);assert.deepEqual(state.mechanical.results,rows);assert(renders>0);
 policy={policy:{artifactSha256:'verified'}};await sandbox.prepare(deck);
 assert.equal(state.checked,31606);assert.deepEqual(state.results,[rows[0]]);assert.equal(state.bySlug.has('blocked'),false);
 assert.equal(rankings,1,'same roster and catalog reuses mechanical ranking');
 policy=null;sandbox.validate(state);assert.equal(state.checked,0);assert.equal(state.bySlug.size,0);assert.equal(state.mechanical.results.length,2);
});
test('owned interactions report actual total, append beyond 12, and never depend on discovery',()=>{
 const sandbox={h:{prefs:{noInfinite:true}},synergyPageSize:12,synergyEmptyRows:[],accountShellDocument:null,be:()=>'<img>',o:String,
  currentCommanderRuntime:()=>null,progressiveBrowseMarkup:()=>'<div data-browse-tail></div>'};
 runInNewContext(part('function synergyPageMatches(','function warmOwnedSynergyFallback(')+part('function synergyPageResults(','function synergyLayoutMarkup(')+'\nthis.results=synergyPageResults;this.tiles=synergyPageTiles;this.rows=synergyPageRows;this.matches=synergyPageMatches;',sandbox);
 const ownedFits=Array.from({length:29},(_,i)=>({name:'Owned '+i,card:{s:'owned-'+i,tl:'Creature'},reason:'Provides tokens',evidence:[]}));
 const state={scope:'owned',query:'',layout:'grid',shown:12,checked:0,ownedFits,results:[],status:'unavailable',bySlug:new Map()};
 let markup=sandbox.results(state);
 assert.match(markup,/<strong>29<\/strong>/);
 assert.equal((markup.match(/data-synergy-owned=/g)||[]).length,12);assert.match(markup,/data-browse-tail/);
 const next=sandbox.tiles(state,sandbox.matches(state,sandbox.rows(state)),12,24,'owned');
 assert.equal((next.match(/data-synergy-owned=/g)||[]).length,12);assert.match(next,/owned-23/);
 state.shown=36;markup=sandbox.results(state);assert.equal((markup.match(/data-synergy-owned=/g)||[]).length,29);assert.doesNotMatch(markup,/data-browse-tail/);
 state.query='Owned 26';assert.match(sandbox.results(state),/<strong>1<\/strong>/);
 state.scope='all';state.query='';assert.match(sandbox.results(state),/<strong>29<\/strong>/,'catalog absence still has the complete owned list');
});
test('Gisa discovery excludes generic matches without a fixed result cap',async()=>{
 const {rankDeckSynergies}=await import('../synergy-intelligence.mjs');
 const catalog=Array.from({length:6},(_,i)=>JSON.parse(gunzipSync(readFileSync(path.join(root,'upgrade-catalog-'+i+'.bin'))))).flat();
 const map=new Map(catalog.map(card=>[card.name,card]));const names=['Ghoulcaller Gisa','Gravecrawler','Blood Artist','Carrion Feeder'];
 const result=await rankDeckSynergies({catalog,roster:names.map((name,i)=>({card:map.get(name),commander:i===0})),colors:['B'],eligible:card=>card.legal_commander==='legal',yieldTask:()=>Promise.resolve()});
 assert(result.checked>30000);assert(result.results.length>12&&result.results.length<1000);
 assert(result.results.every(row=>row.evidence.some(match=>match.explicit)&&row.card.color_identity.every(c=>c==='B')&&!names.includes(row.name)));
 assert(result.results.some(row=>row.name==='Bastion of Remembrance'));
 assert(!result.results.some(row=>row.name==="Witch's Cottage"),'incidental land is not a strong synergy for this roster');
});
