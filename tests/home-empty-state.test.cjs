const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const test = require('node:test');
const app = readFileSync(join(__dirname, '../app.js'), 'utf8');
const css = readFileSync(join(__dirname, '../styles.css'), 'utf8');
const snippet=app.slice(app.indexOf('function emptyStateAction('),app.indexOf('function ef(e)'));
const o=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function home(decks, name){
  return runInNewContext(snippet+';vc()', {
    o, h:{decks}, m:{newd:'[new]',imp:'[import]',next:'[next]'}, homeGreetingForSession:()=>({text:'Welcome',name}),
    ae:()=>'', primaryArtwork:(_page,_class,caption)=>caption, homeDiscoverCommanders:()=>'',Qo:()=>true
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
test('a real saved deck suppresses first-use Home without changing library or new-card controls',()=>{
  const markup=home({kept:{id:'kept',kind:'local'}},'QA User');
  assert.doesNotMatch(markup,/home-onboarding|data-a="(?:newdeck|import)"/);
  assert.match(markup,/href="#\/decks">All decks/);
  assert.match(markup,/id="home-new-cards"/);
});
test('shared treatment is opt-in, responsive, focus-visible and reduced-motion aware',()=>{
  assert.match(css,/\.ec-empty-actions\{[^}]*auto-fit/);
  assert.match(css,/\.ec-empty-action\{[^}]*min-block-size:max\(56px,var\(--ec-control-touch\)\)/);
  assert.match(css,/\.ec-empty-action:focus-visible\{outline:2px/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)\{\s*\.ec-empty-action\{transition:none\}/);
  assert.match(app,/class="ec-empty-state ec-empty-state--message">No deck matches/);
});
