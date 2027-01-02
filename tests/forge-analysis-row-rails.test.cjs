// Exercise the exact mixed Home/Forge renderer and scoped CSS source contract.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const app=readFileSync(join(__dirname,'../app.js'),'utf8');
const css=readFileSync(join(__dirname,'../styles.css'),'utf8');
const slice=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a);assert(a>=0&&b>a);return app.slice(a,b)};
const credit=slice('function commanderRightsCredit(','function commanderArtworkAttributionBody(');
const caption=slice('function commanderCoverCaption(','function refreshLoadedCommanderDecorations(');
const recent=slice('function homeRecentArtworkCredit(','function emptyStateAction(');
const o=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const deck={id:'fixture-deck',name:'AnExtremelyLongUnbrokenDeckName'.repeat(4),cmd:['commander'],opened:0};
const art={credit:'Art by '+('Multiple credited artists with long names / '.repeat(8)),rights:'© rights holder',source:'approved-art.webp'};
function render({artwork=art,analysis=true,d=deck,reason='unavailable'}={}){
 return runInNewContext(credit+caption+recent+'\nrenderRecentDeck(deck,{analysis})',{
  deck:d,analysis,o,deckCommanderCoverPresentation:()=>artwork,Ae:()=>['Very long commander name','Partner'],Ft:()=>['W','U','B','R','G'],ee:x=>x,m:{next:''},
  decorativeDeckImage:()=>'<span class="recent-deck-art" aria-hidden="true">art</span>',
  deckCommanderLabel:()=>'<span class="dt-commander"><span class="dt-commander-name">Commander</span><span class="dt-commander-pips">W U B R G</span></span>',
  commanderArtworkFallbackReason:()=>reason
 });
}
const block=sel=>{const i=css.indexOf(sel+'{');assert(i>=0,'missing '+sel);return css.slice(i+sel.length+1,css.indexOf('}',i))};
test('Forge link retains full deck label and associates its existing live artwork caption by stable ID',()=>{
 const html=render();
 assert.match(html,/href="#\/analysis\/fixture-deck"/);
 assert.ok(html.includes('aria-label="Analyze '+deck.name+'"'));
 assert.match(html,/aria-describedby="forge-cover-fixture-deck"/);
 assert.match(html,/id="forge-cover-fixture-deck" data-commander-cover-caption>/);
 assert.ok(html.includes('data-full-attribution="'+o(art.credit+' · '+art.rights)+'"'));
 assert.ok(html.includes(o(art.credit)));
 const held=render({artwork:null,reason:'held'});
 assert.match(held,/aria-describedby="forge-cover-fixture-deck"/);
 assert.match(held,/Matching commander artwork has not been approved/);
 assert.doesNotMatch(held,/data-commander-rights/);
});
test('Home retains its approved credit overlay, existing destination and no Forge-only description',()=>{
 const html=render({analysis:false});
 assert.match(html,/href="#\/list\/fixture-deck"/);
 assert.match(html,/data-home-recent-credit/);
 assert.doesNotMatch(html,/aria-describedby="forge-cover-/);
 assert.equal((html.match(/data-commander-rights/g)||[]).length,1);
});
test('Forge rows reserve exact shared title, commander and two-caption-line tracks inside the existing 96px density',()=>{
 const s=block('.forge-analysis-decks .recent-deck-name');
 assert.match(s,/display:grid/);
 assert.match(s,/grid-template-rows:var\(--ec-leading-body\) var\(--ec-leading-subhead\) calc\(2 \* var\(--ec-leading-caption\)\)/);
 assert.match(s,/gap:2px/);
 const row=block('.forge-analysis-decks .row-deck.recent-deck');
 assert.match(row,/padding-block:6px/);
 // 96px - 2px border - 12px block padding == 22px title + 20px commander + 2×18px credit + 4px gaps.
 const token=n=>Number(css.match(new RegExp('--'+n+':(\\d+)px'))[1]);
 assert.equal(token('list-row-size')-2-12,token('ec-leading-body')+token('ec-leading-subhead')+2*token('ec-leading-caption')+4);
});
test('bounded copy, full mana pips and two-line credit clamp without changing hide-state rules',()=>{
 const commander=block('.forge-analysis-decks .recent-deck-name>.dt-commander');
 assert.match(commander,/min-inline-size:0/);assert.match(commander,/flex-wrap:nowrap/);
 const name=block('.forge-analysis-decks .recent-deck-name .dt-commander-name');
 assert.match(name,/flex:1 1 auto/);assert.match(name,/text-overflow:ellipsis/);
 const pips=block('.forge-analysis-decks .recent-deck-name .dt-commander-pips');
 assert.match(pips,/flex:none/);
 const caption=block('.forge-analysis-decks .recent-deck-name>[data-commander-cover-caption]');
 assert.match(caption,/max-block-size:calc\(2 \* var\(--ec-leading-caption\)\)/);
 const bounded=block(':where(.forge-analysis-decks) [data-commander-cover-caption]>:is(.commander-rights-credit,.commander-cover-status)');
 assert.match(bounded,/-webkit-line-clamp:2/);assert.match(bounded,/overflow:hidden/);
 assert.match(css,/\.recent-deck \[data-commander-cover-caption\] \.commander-cover-status\[data-deck-load-status\]\{display:none\}/);
});
