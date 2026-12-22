const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm");
const path=require("node:path");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
function part(a,b){const i=app.indexOf(a),j=app.indexOf(b,i+1);assert.ok(i>=0&&j>i);return app.slice(i,j)}
const day=86400000,source="https://magic.wizards.com/en/products/";
const image="https://images.ctfassets.net/s5n2t79q9icq/a/b/box.webp";
const box={id:"precon:example",deck:"Example",title:"Example",artwork:image,artworkFrame:{source:image,width:548,height:433,bounds:[160,37,387,394]},set:{code:"ex",parent_set_code:"example"},released:"2027-02-05"};
const rows=["first","second","third"].map((name,i)=>({id:"expansion:"+name,title:name,source:source+name,set:{code:name,name},released:["2027-02-05","2027-04-09",null][i]}));
const ctx={URL,Date,Map,Set,Number,String,G:{precons:[],expansions:rows},now:Date.parse("2026-12-22"),releaseDay:x=>x?Date.parse(x):NaN,
 todayReleaseDay:()=>ctx.now,releaseDayMs:day,visiblePrecons:()=>[],productArtworkRecord:item=>({path:item.artwork}),
 magicExpansionArtwork:{},wizardArtworkSpace:"/s5n2t79q9icq/",o:x=>String(x),Ot:x=>x,m:{next:""},releaseSource:()=>"",releaseReminder:()=>"",
 releaseProductActions:()=>"",releaseArt:()=>"",magicReleaseCountdown:()=>""};
vm.createContext(ctx);
vm.runInContext(part("function validOfficialExpansionRows","function validOfficialProducts")+
 part("function officialArtworkURL","function officialMarketingArt")+
 part("function officialMarketingArt","const curatedDropArtwork")+
 part("function normalizedBoxFrame","function useReleaseArtworkSourceFallback")+
 part("function magicExpansionRecords","function magicPreconIdentity"),ctx);
assert.equal(ctx.validOfficialExpansionRows(rows),true);
assert.equal(ctx.validOfficialExpansionRows([...rows,rows[0]]),false);
assert.equal(ctx.validOfficialExpansionRows([{...rows[0],source:"https://other.example/en/products/first"}]),false);
assert.equal(ctx.magicUpcomingExpansions()[0].id,"expansion:first");
assert.equal(ctx.magicExpansionReminders().length,2);
assert.match(ctx.magicFeaturedRelease(null,{setLevel:true}),/magic-expansion-cinematic magic-expansion-fallback/);
assert.match(ctx.magicFeaturedRelease(null,{setLevel:true}),/data-release-id="expansion:first"/);
assert.match(ctx.magicExpansionSchedule(),/magic-expansion-row/);
assert.match(ctx.magicExpansionSchedule(),/expansion%3Asecond/);
assert.match(ctx.magicExpansionSchedule(),/expansion%3Athird/);
assert.doesNotMatch(ctx.magicExpansionSchedule(),/expansion%3Afirst/);
assert.doesNotMatch(ctx.magicExpansionSchedule(),/<details|<summary/);
ctx.now=Date.parse("2027-02-06");
assert.equal(ctx.magicUpcomingExpansions()[0].id,"expansion:second");
assert.match(ctx.magicFeaturedRelease(null,{setLevel:true}),/expansion:second/);
assert.match(ctx.magicExpansionSchedule(),/expansion%3Athird/);
assert.doesNotMatch(ctx.magicExpansionSchedule(),/expansion%3Afirst|expansion%3Asecond/);
ctx.now=Date.parse("2027-04-10");
assert.equal(ctx.magicUpcomingExpansions()[0].id,"expansion:third");
assert.match(ctx.magicFeaturedRelease(null,{setLevel:true}),/Date pending/);
assert.equal(ctx.magicExpansionSchedule(),"");
assert.equal(ctx.normalizedBoxFrame(box).ratio,227/357);
assert.equal(ctx.normalizedBoxFrame({...box,artworkFrame:{...box.artworkFrame,bounds:[160,37,800,394]}}),null);
assert.equal(ctx.normalizedBoxFrame({...box,artwork:"https://images.ctfassets.net/s5n2t79q9icq/a/b/new.webp"}),null);
assert.match(ctx.normalizedPreconArt(box,'<div class="release-art"><img src="'+image+'"></div>'),/precon-normalized-frame/);
assert.equal(ctx.officialMarketingArt({kind:"expansion",source:source+"first",path:image,width:1600,height:900},"expansion").path,image);
console.log("PASS independent expansion dates, stable IDs, source validation, release rollover, missing date and normalized box bounds");
