const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {runInNewContext}=require("node:vm");
const source=readFileSync(join(__dirname,"../app.js"),"utf8");
const css=readFileSync(join(__dirname,"../styles.css"),"utf8");
const slice=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);return source.slice(a,b)};
const credit=slice("function commanderRightsCredit(","function commanderArtworkAttributionBody(");
const caption=slice("function commanderCoverCaption(","function refreshLoadedCommanderDecorations(");
const recent=slice(source.includes("function homeRecentArtworkCredit(")?"function homeRecentArtworkCredit(":"function renderRecentDeck(","function emptyStateAction(");
const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const deck={id:"private-fixture",name:"Deck fixture",cmd:["commander"],opened:Date.now()};
const artwork={credit:"Art by Alexander Konstantinov & Genevieve de la Fontaine",rights:"© rights holder",source:"illustration.webp"};
function render(art=artwork,analysis=false,d=deck){
  return runInNewContext(credit+caption+recent+"\nrenderRecentDeck(deck,{analysis})",{
    deck:d,analysis,o:escape,deckCommanderCoverPresentation:()=>art,Ae:()=>["Commander"],Ft:()=>[],ee:x=>x,m:{next:""},
    decorativeDeckImage:()=>'<span class="recent-deck-art" aria-hidden="true">artwork</span>',
    deckCommanderLabel:()=>"<span>Commander</span>",commanderArtworkFallbackReason:()=>"held"
  });
}
test("Home artist credit is attached outside hidden artwork and before text rows, exactly once",()=>{
  const html=render(),a=html.indexOf('data-home-recent-credit'),b=html.indexOf('class="recent-deck-name"');
  assert.ok(a>html.indexOf('aria-hidden="true">artwork</span>')&&a<b);
  assert.match(html,/data-full-attribution="Art by Alexander Konstantinov &amp; Genevieve de la Fontaine · © rights holder"/);
  assert.equal((html.match(/data-commander-rights/g)||[]).length,1);
  assert.match(html,/href="#\/list\/private-fixture"/);
});
test("Forge analysis chooser keeps original caption location and no Home overlay",()=>{
  const html=render(artwork,true);
  assert.doesNotMatch(html,/data-home-recent-credit/);
  assert.match(html,/data-commander-cover-caption><span class="commander-rights-credit/);
  assert.match(html,/href="#\/analysis\/private-fixture"/);
});
test("Unavailable artwork keeps explicit metadata status, no artist on fallback image",()=>{
  const html=render(null);
  assert.doesNotMatch(html,/data-commander-rights/);
  assert.match(html,/data-commander-cover-caption>.*Matching commander artwork has not been approved/);
});
test("Home overlay uses shared readable caption, wrap, unobtrusive bottom-right, and cannot intercept taps",()=>{
  assert.match(css,/\.home-page \.recent-deck-cover>\[data-home-recent-credit\]\s*\{[^}]*inset:auto 6px 6px 6px;[^}]*pointer-events:none/);
  assert.match(css,/\.home-page \.recent-deck-cover>\[data-home-recent-credit\]>\.commander-rights-credit\s*\{[^}]*font-size:var\(--ec-type-caption\)[^}]*white-space:normal;overflow-wrap:anywhere;text-align:end/);
  const overlay=css.match(/\.home-page \.recent-deck-cover>\[data-home-recent-credit\]>\.commander-rights-credit\s*\{([^}]*)\}/)?.[1];
  assert.ok(overlay);
  assert.match(overlay,/padding:0;border-radius:0/);
  assert.match(overlay,/color:var\(--muted\);background:transparent/);
  assert.match(overlay,/font-weight:var\(--ec-weight-400\)/);
  // The newer screenshot clarified that only the letter edges need a clean outline.
  assert.match(overlay,/text-shadow:-\.75px 0 0 var\(--bg\),\.75px 0 0 var\(--bg\),0 -\.75px 0 var\(--bg\),0 \.75px 0 var\(--bg\)/);
  assert.match(css,/\.home-page \.recent-deck:has\(\.recent-deck-art>img\[data-commander-full-card\]:not\(\[hidden\]\)\)\s*\[data-home-recent-credit\]\{display:none/);
});
test("Hydration replaces rather than duplicates current artwork credit",()=>{
  const refresh=slice("function refreshCommanderDecorationLayer(","function exactDeckCardPreview(");
  assert.match(refresh,/commanderCoverCaption\(art,deck,!homeCredit\)/);
  assert.match(refresh,/homeCredit\.innerHTML=credit/);
  assert.equal((refresh.match(/refreshCaption\(\);/g)||[]).length,2);
});

test("Home only uses an inline atomic last-word plus mana group, with full accessible name",()=>{
 const label=slice("function deckCommanderLabel(","// Only the exceptional overflowing Home labels");
 const colors=["W","U","B","R","G"],name="Kenrith, the Returned King";
 const renderLabel=(home)=>runInNewContext(label+"\ndeckCommanderLabel(names,colors,true,home)",{names:[name],colors,home,o:escape,ed:cs=>'<span class="mana">'+cs.map(c=>'<svg>'+c+'</svg>').join("")+'</span>'});
 const html=renderLabel(true);
 assert.match(html,/class="vh">Kenrith, the Returned King<\/span>/);
 assert.match(html,/title="Kenrith, the Returned King"/);
 assert.match(html,/data-home-commander-prefix="Kenrith, the Returned ">Kenrith, the Returned <\/span><span class="home-commander-tail"><span class="home-commander-last" aria-hidden="true">King<\/span><span class="dt-commander-pips"><span class="mana">(?:<svg>[WUBRG]<\/svg>){5}/);
 assert.doesNotMatch(renderLabel(false),/home-commander-tail/);
 assert.match(recent,/deckCommanderLabel\(commander,colors,true,!analysis\)/);
 assert.match(css,/\.home-page \.recent-deck-name \.dt-commander--home \.home-commander-tail\{[^}]*display:inline-flex;[^}]*white-space:nowrap/);
 assert.match(css,/\.home-page \.recent-deck-name \.dt-commander--home \.dt-commander-pips\{[^}]*flex:none/);
 assert.match(css,/\.dt-commander--home \.dt-commander-name>\[data-home-commander-prefix\]\{[^}]*font:inherit/);
 assert.match(css,/\.dt-commander--home \.home-commander-tail\{[^}]*vertical-align:top;[^}]*block-size:var\(--ec-leading-subhead\);[^}]*font:inherit/);
 assert.match(css,/\.dt-commander--home \.home-commander-last\{[^}]*font:inherit/);
 assert.match(css,/\.home-page \.recent-deck-name \.dt-commander--home \.dt-commander-name\{[^}]*max-block-size:calc\(2 \* var\(--ec-leading-subhead\)\)/);
});
test("only exceptional overflow shortens the visible prefix and wider layouts restore it",()=>{
 const code=slice("function fitHomeRecentCommander(","let homeCommanderResize=");
 const prefix={dataset:{homeCommanderPrefix:"An extraordinarily lengthy commander name "},textContent:""};
 let capacity=18;
 const name={clientWidth:140,clientHeight:40,get scrollHeight(){return prefix.textContent.length<=capacity?40:60},querySelector:()=>prefix};
 const fit=()=>runInNewContext(code+"\nfitHomeRecentCommander(name)",{name});
 fit();assert.match(prefix.textContent,/… $/);assert.ok(prefix.textContent.length<=capacity);
 capacity=100;fit();assert.equal(prefix.textContent,prefix.dataset.homeCommanderPrefix);
});

test("Home commander fitting measures only changed widths and retires the previous shelf observer",()=>{
 const code=slice("let homeCommanderResize=null;","/* Library static material:");
 let calls=0;const observers=[],shelf={clientWidth:181,isConnected:true,querySelectorAll:()=>[{}]};
 const context={document:{querySelector:()=>shelf},ResizeObserver:class{
   constructor(cb){this.cb=cb;this.disconnected=false;observers.push(this)}
   observe(el){this.el=el}
   disconnect(){this.disconnected=true}
 },fitHomeRecentCommander:()=>calls++};
 const f=runInNewContext(code+"\n({mountHomeRecentCommanderFit,stopHomeRecentCommanderFit})",context);
 f.mountHomeRecentCommanderFit();assert.equal(calls,1);assert.equal(observers.length,1);
 observers[0].cb();assert.equal(calls,1);
 shelf.clientWidth=150;observers[0].cb();assert.equal(calls,2);
 f.mountHomeRecentCommanderFit();assert.equal(observers[0].disconnected,true);assert.equal(calls,3);
 f.stopHomeRecentCommanderFit();assert.equal(observers[1].disconnected,true);
 assert.match(source,/Me\.home=function\(\)\{\s*mountHomeRecentCommanderFit\(\);/);
 assert.match(source,/function releaseScreenEffects\(\)\{\s*stopHomeRecentCommanderFit\(\);/);
});
