const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");

const app=readFileSync("app.js","utf8");
const html=readFileSync("index.html","utf8");

test("Deck Overview header has no manual background/Commander artwork picture button",()=>{
  assert.doesNotMatch(app,/data-a="cover"/,"the top-right picture button must be removed");
  assert.doesNotMatch(app,/aria-label="Commander artwork"/);
  assert.doesNotMatch(html,/data-a="cover"/);
  const overview=app.slice(app.indexOf("function td(){"),app.indexOf("function overviewCommanderEntry("));
  assert.match(overview,/return ae\(\{back:"#\/decks",backLabel:"Decks",title:"",over:true,menuIcon:m\.more\}\)/,
    "the overview header renders only Back and the menu");
});

test("Commander artwork sheet and saved-cover reset are gone, with no dead handlers",()=>{
  for(const dead of ["function rd(){","cover-art-sheet","covreset","storeReviewedCover","restoreReviewedDeckCover",
    'v==="cover"','v==="covreset"',"Clear saved cover","unless a deck cover is chosen"]){
    assert(!app.includes(dead),"dead artwork picker code remains: "+dead);
  }
});

test("Legacy saved custom covers never override the commander palette or framing",()=>{
  const rt=app.slice(app.indexOf("function Rt(e){"),app.indexOf("function Ka(){"));
  assert(!rt.includes("e.cover"),"Rt must ignore a legacy deck.cover");
  assert.match(app,/function deckUsesAutomaticCover\(deck\)\{\s*return deck\.kind!=="showcase";\s*\}/);
});

test("Deck artwork resolves the open deck's active draft commander and printing",()=>{
  assert.match(app,/function deckCommanderArtworkDeck\(deck\)\{/);
  for(const fn of ["function deckCommanderCoverPresentation(source){","function commanderArtworkFallbackReason(source){",
    "function exactCommanderFullCard(source,surface){"]){
    const start=app.indexOf(fn);
    assert(start>0,fn);
    assert.match(app.slice(start,start+200),/deckCommanderArtworkDeck\(source\)/,fn+" uses the active draft");
  }
  assert.match(app,/M\.base==="list"\?refreshDeckPrinting\(e\):On\(e\.s,!0\)[,;]refreshOverviewCommanderArtwork\(\)/,
    "choosing a printing refreshes the overview hero immediately");
});
