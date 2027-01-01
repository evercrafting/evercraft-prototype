const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");

test("Card Viewer price block renders no repeated Scryfall/finish subtitle",()=>{
  assert.doesNotMatch(app,/marketLabel\s*=\s*"Scryfall/,"the price subtitle must not repeat Scryfall");
  const market=app.indexOf('setViewerDetailPart(parts,"market"');
  assert(market>0,"viewer market part exists");
  const call=app.slice(market,market+400);
  assert.match(call,/vl\(card,null,marketUnresolved\?false:null,"vprice","vtcg",""\)/,
    "viewer price block passes no subtitle under the price");
});

test("Card Viewer keeps the bottom-right Scryfall credit link and Change printing finish",()=>{
  assert.match(app,/setViewerDetailPart\(parts,"credit",'<p class="credit">[\s\S]{0,400}>Scryfall<\/a><\/p>'\)/,
    "panel credit keeps the Scryfall link");
  assert.equal(app.split(`<b>Change printing</b><small id="vprint"><span class="card-panel-print-set">'+o(viewerPrintingSetLabel(basePrintingName))+'</span><span class="card-panel-print-meta">'+o(viewerPrintingNumberLabel(basePrintingName))+finishHtml+'</span></small>`).length-1,2,
    "Change printing row keeps set, number and finish, with the set name in its own ellipsizing span");
});
