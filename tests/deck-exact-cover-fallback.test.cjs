const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const app=readFileSync("app.js","utf8");
const start=app.indexOf("function exactDeckCardPreview("),end=app.indexOf("function renderCoverCardFallback(",start);
const id="909e62fa-4585-495e-812b-5df56af24610",other="bbd9aba4-6db6-417b-8515-5617f0acdc9b";
const src=(i,size="normal")=>"https://cards.scryfall.io/"+size+"/front/"+i[0]+"/"+i[1]+"/"+i+".jpg";
const preview=runInNewContext(app.slice(start,end)+"; exactDeckCardPreview",{
 exactArtworkPrinting:id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||""),
 We:src,Te:card=>card.local||""
});
const original={sid:other};
test("missing or mismatched full-card URL uses the same selected printing, not the default",()=>{
 for(const bad of [undefined,src(other),src(id,"art_crop"),src(id).replace("/front/","/back/"),src(id).replace("cards.scryfall.io","example.org")]){
  const x=preview(original,{id,normal:bad});
  assert.equal(x.source,src(id));
  assert.equal(x.retry,src(id,"large"));
 }
});
test("the expected stored full rendition works and the missing exact normal pin only retries the exact large",()=>{
 const exact=src(id)+"?1735021123";
 assert.equal(preview(original,{id,normal:exact}).source,exact);
 assert.equal(preview(original,{}).source,src(other));
 assert.equal(preview({local:"img/gandalf-the-white.webp"},null).source,"img/gandalf-the-white.webp");
 assert.equal(preview({local:"https://example.org/a.jpg"},null),null);
});
test("interactive Command Zone and Decklist use the full-card path; reviewed illustration remains decorative",()=>{
 const deck=app.slice(app.indexOf("function Oi("),app.indexOf("function decklistRowMetadata"));
 assert.match(deck,/be\(e,\{thumb:1,deckTile:true\}\)/);
 assert.doesNotMatch(deck,/commanderIllustrationTile/);
 const overview=app.slice(app.indexOf("function overviewCommanderEntry("),app.indexOf("\nfunction ",app.indexOf("function overviewCommanderEntry(")+12));
 assert.match(overview,/exactDeckCardPreview/);
 assert.match(overview,/be\(card,/);
 assert.doesNotMatch(overview,/commanderIllustrationTile/);
});
