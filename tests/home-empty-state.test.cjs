const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const test = require('node:test');
const app = readFileSync(join(__dirname, '../app.js'), 'utf8');
const css = readFileSync(join(__dirname, '../styles.css'), 'utf8');
const snippet=app.slice(app.indexOf('function emptyStateAction('),app.indexOf('function ef(e)'));
const slice=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const eligibility=slice('function homeOwnedDeck(', 'function homeGreetingForSession(');
const adopted=slice('function commanderAdoptedDeck(', 'function commanderDeckContext(');
const o=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const starter={id:'gandalf',kind:'sample',cards:{plains:2,'sol-ring':1},opened:123};
function home(decks, name){
  return runInNewContext(adopted+eligibility+snippet+';vc()', {
    o, h:{decks}, deckSaveRecord:value=>!!value&&typeof value==='object'&&!Array.isArray(value), N:{sample:starter.cards}, qs:()=>'',
    ca:deck=>'<a href="#/deck/'+o(deck.id)+'">Fixture deck</a>',
    renderRecentDeck:deck=>'<a href="#/deck/'+o(deck.id)+'">Recent deck</a>', m:{newd:'[new]',imp:'[import]',next:'[next]'}, homeGreetingForSession:()=>({text:'Welcome',name}),
    homeAccountState:()=>'',homeGreetingHeld:()=>false,ae:()=>'', primaryArtwork:(_page,_class,caption)=>caption, homeDiscoverCommanders:()=>'',Qo:()=>true
  });
}
test('fresh guest or signed-in zero-deck Home uses the same accessible first-use actions',()=>{
  for(const [name,decks] of [['',{}],['QA User',{sample:{kind:'sample'},fixture:{kind:'test'},showcase:{kind:'showcase'}}]]){
    const markup=home(decks,name);
    assert.match(markup,/class="home-onboarding ec-empty-state" aria-labelledby="home-empty-title"/);
    assert.match(markup,/<h2 id="home-empty-title">Start your first deck<\/h2>/);
    assert.equal((markup.match(/<button type="button" class="ec-empty-action" data-a="(?:newdeck|import)"/g)||[]).length,2);
    assert.match(markup,/Create a deck/); assert.match(markup,/Import a deck/);
    assert.equal((markup.match(/class="ec-empty-(?:icon|next)" aria-hidden="true"/g)||[]).length,4);
    assert.doesNotMatch(markup,/class="btn pri"/);
  }
});
test('a real saved deck suppresses first-use Home, keeps compact deck actions and existing browse routes',()=>{
  const markup=home({kept:{id:'kept',kind:'local'}},'QA User');
  assert.doesNotMatch(markup,/home-onboarding|Start your first deck|class="ec-empty-action"/);
  assert.match(markup,/class="home-workspace-actions" role="group" aria-label="Deck actions"/);
  for(const action of ['newdeck','import']){
    assert.equal((markup.match(new RegExp('data-a="'+action+'"','g'))||[]).length,1);
  }
  assert.match(markup,/>New Deck<\/span>/);
  assert.match(markup,/>Import Deck<\/span>/);
  assert.match(markup,/href="#\/decks">All decks/);
  assert.match(markup,/id="home-new-cards"/);
});
test('Home resumes a materially edited starter without promoting analysis-only examples',()=>{
  const changed={...starter,cards:{plains:3,'sol-ring':1}};
  const untouchedAnalysis={...starter,runs:[{manual:true}]};
  const unknown={...starter,id:'unknown',cards:{plains:26}};
  const broken={...starter,cards:null};
  for(const deck of [starter,untouchedAnalysis,unknown,broken]){
    assert.match(home({[deck.id]:deck},''),/Start your first deck/);
  }
  const saved={gandalf:changed,fixture:{...changed,id:'fixture',kind:'test'},showcase:{...changed,id:'show',kind:'showcase'}};
  const before=JSON.stringify(saved);
  const markup=home(saved,'');
  assert.equal(JSON.stringify(saved),before);
  assert.match(markup,/aria-label="Last Opened"/);
  assert.match(markup,/href="#\/decks">All decks/);
  assert.equal((markup.match(/href="#\/deck\/gandalf"/g)||[]).length,1);
  assert.doesNotMatch(markup,/home-onboarding|#\/deck\/(?:fixture|show)/);
});
test('shared treatment is opt-in, responsive, focus-visible and reduced-motion aware',()=>{
  assert.match(css,/\.ec-empty-actions\{[^}]*auto-fit/);
  assert.match(css,/\.ec-empty-action\{[^}]*min-block-size:max\(56px,var\(--ec-control-touch\)\)/);
  assert.match(css,/\.ec-empty-action:focus-visible\{outline:2px/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)\{\s*\.ec-empty-action\{transition:none\}/);
  assert.match(app,/class="ec-empty-state ec-empty-state--message">No deck matches/);
});
