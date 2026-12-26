const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const app=readFileSync("app.js","utf8");
const start=app.indexOf("function exactDeckCardPreview("),end=app.indexOf("function decorativeDeckImage(",start);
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
test("saved exact printing keeps its canonical Scryfall source for the Viewer attribution link",()=>{
 const begin=app.indexOf("function Wr("),finish=app.indexOf("function refreshDeckPrinting",begin);
 assert(begin>=0&&finish>begin,"extract exact printing serializer");
 const savePrinting=runInNewContext(app.slice(begin,finish)+"; Wr",{
  ya:row=>row.image_uris,Hr:()=>4.31
 });
 const uri="https://scryfall.com/card/cmm/685/meren-of-clan-nel-toth";
 const saved=savePrinting({
  id,set:"cmm",collector_number:"685",set_name:"Commander Masters",lang:"en",artist:"Vance Kelly",
  scryfall_uri:uri+"?utm_source=api",image_uris:{normal:src(id),large:src(id,"large")}
 },"foil");
 assert.equal(saved.id,id);
 assert.equal(saved.finish,"foil");
 assert.equal(saved.uri,uri);
});
test("pre-migration exact printings derive their own Scryfall page instead of borrowing the base card",()=>{
 const begin=app.indexOf("function selectedPrintingPageSource("),finish=app.indexOf("function viewerPanelArtwork",begin);
 assert(begin>=0&&finish>begin,"extract exact printing source resolver");
 const resolve=runInNewContext(app.slice(begin,finish)+"; selectedPrintingPageSource",{
  exactArtworkPrinting:value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value||""),encodeURIComponent
 });
 const oldDefault="https://scryfall.com/card/tdc/297/meren-of-clan-nel-toth";
 assert.equal(resolve({id,set:"CMM",cn:"685",lang:"en"},oldDefault),"https://scryfall.com/card/cmm/685");
 assert.equal(resolve({id,set:"CMM",cn:"685",lang:"ja"},oldDefault),"https://scryfall.com/card/cmm/685/ja");
 assert.equal(resolve({id:"not-exact",set:"CMM",cn:"685"},oldDefault),oldDefault);
 assert.equal(resolve({id,set:"CMM",cn:"685",uri:"https://scryfall.com/card/cmm/685/meren-of-clan-nel-toth"},oldDefault),
  "https://scryfall.com/card/cmm/685/meren-of-clan-nel-toth");
});
