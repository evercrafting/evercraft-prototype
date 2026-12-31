const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const test=require("node:test");
const app=readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const start=app.indexOf("function directoryPreviewNotice("),end=app.indexOf('I["card-release-toggle"]',start);
assert(start>=0&&end>start);
function fixture(){
 const context={M:{base:"new"},h:{feed:{alerts:{}}},notificationBell:"<svg></svg>",
  directoryReleaseLabel:d=>d||"",releaseDatePassed:d=>d==="2026-12-01",
  o:s=>String(s),externalHref:url=>'href="'+url+'"'};
 runInNewContext(app.slice(start,end)+"\nthis.render=directoryPreviewNotice",context);
 const card={sid:"exact-print",set:"NAU",cn:"220",preview:true,feedId:"preview:exact",
  relState:"confirmed",released:"2027-02-05",source:{url:"https://example.test/official",label:"Official source"}};
 return {context,card,render:()=>context.render(card)};
}
test("optional official source is a separate row and cannot change the exact date/action markup",()=>{
 const f=fixture(),withSource=f.render();
 f.card.source=null;
 const withoutSource=f.render();
 assert.equal(withSource.replace('<a class="link" href="https://example.test/official" target="_blank" rel="noopener noreferrer">Official source</a>',""),withoutSource);
 assert.match(withSource,/<div class="card-release-date-action"><div><b>Upcoming release<\/b><span>2027-02-05<\/span><\/div><button [^>]*data-v="preview:exact"[^>]*>.*Remind Me<\/span><\/button><\/div><a /);
 assert.match(withoutSource,/Remind Me<\/span><\/button><\/div><\/div>$/);
});
test("exact selected reminder state and attribution are retained independently",()=>{
 const f=fixture();
 f.context.h.feed.alerts[f.card.feedId]=true;
 assert.match(f.render(),/data-v="preview:exact" aria-pressed="true">.*Reminder Set/);
 assert.match(f.render(),/Official source<\/a>/);
});
test("an unconfirmed or already past release never exposes an actionable reminder",()=>{
 const f=fixture();
 f.card.relState="tentative";
 assert.match(f.render(),/Release date unconfirmed/);
 assert.doesNotMatch(f.render(),/card-release-toggle/);
 f.card.relState="confirmed";f.card.released="2026-12-01";
 assert.doesNotMatch(f.render(),/card-release-toggle/);
 assert.match(f.render(),/Official source/);
});
test("scanner and a different released printing cannot acquire preview alerts",()=>{
 const f=fixture();
 f.context.M.base="scan";
 assert.doesNotMatch(f.render(),/card-release-toggle/);
 f.context.M.base="new";
 const released={sid:"other",set:"OTHER",cn:"7",preview:false};
 assert.equal(f.context.render(released,f.card),"");
});
