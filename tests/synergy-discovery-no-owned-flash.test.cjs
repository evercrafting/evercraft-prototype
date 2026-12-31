const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const path=require('node:path');
const app=readFileSync(path.join(__dirname,'../app.js'),'utf8');
const part=(first,last)=>app.slice(app.indexOf(first),app.indexOf(last,app.indexOf(first)));
test('the live discovery route never mounts owned cards while the recommendation catalog is pending or unavailable',()=>{
 const deck={},run={},sandbox={ue:()=>run,deckSynergyStates:new WeakMap(),synergyPageSize:12,directoryGridDensity:()=>3,
  h:{prefs:{noInfinite:true}},synergyEmptyRows:[],o:String,currentCommanderRuntime:()=>null,progressiveBrowseMarkup:()=>'',directoryCard:()=>'<li data-external>New match</li>',synergyOracleCard:row=>row};
 runInNewContext(part('function synergyPageState(','function synergyPageMatches(')+part('function synergyPageMatches(','function warmOwnedSynergyFallback(')+part('function synergyPageResults(','function synergyLayoutMarkup(')+'\nthis.state=synergyPageState;this.results=synergyPageResults;this.key=synergyPageKey;',sandbox);
 const state=sandbox.state(deck);
 assert.equal(state.scope,'discovery');
 state.ownedFits=[{name:'Existing deck card',card:{s:'owned'},role:'Tokens',reason:'Existing',evidence:[]}];
 const initial=sandbox.key(state);
 for(const status of ['loading','unavailable','error']){
  state.status=status;
  const html=sandbox.results(state);
  assert.match(html,/role="status"/);
  assert.doesNotMatch(html,/Existing deck card|data-synergy-owned|synergy-owned-fallback|Interactions in your deck|synergy-result-count/);
  assert.equal(sandbox.key(state)[1],initial[1],'pending status changes do not replace the grid');
 }
 state.mechanical={checked:100,key:[{},true],results:[{name:'New match',card:{s:'new'},evidence:[]}]};
 assert.match(sandbox.results(state),/Potential deck matches/);
 assert.match(sandbox.results(state),/data-external/);
 assert.doesNotMatch(sandbox.results(state),/data-synergy-owned/);
});
