const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
const snippet=(start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
  assert(a>=0&&b>a,start);return source.slice(a,b);
};
const now=Date.parse("2026-12-30T06:00:00Z");
class FixedDate extends Date{static now(){return now}}
const future="2027-02-05";
const card=(sid,oid,set,pv,released=future)=>({sid,oid,set,pv,released,status:"preview",n:sid,s:sid});
const preview=({sid,oid,set,pv,released})=>({id:"preview:"+oid,rel_state:"confirmed",released,set:{code:set,name:set},pv,card:{sid,oid,n:sid,s:sid}});
const print=(c,{sid=c.sid,lang="en",revealed="",released=c.released,cn="1"}={})=>[c.n,c.oid,c.set,cn,released,["nonfoil"],[],"https://scryfall.com/card/"+c.set+"/"+cn,sid,sid,lang,c.set,revealed,false,"normal","Artifact",[],"{1}"];
function gallery(G,legacy=[]){
  const ctx=vm.createContext({G,Date:FixedDate,todayReleaseDay:()=>Date.parse("2026-12-30"),
    parsedReleaseDays:new Map(),nt:x=>x.toLowerCase(),mn:(id,q)=>q+"/"+id,xa:()=>legacy});
  vm.runInContext(snippet("function releaseDay(","// Catalog release dates")+snippet("function releasePreviewCard(","const bundledReleaseUrl=")+snippet("function exactUpcomingCards(","function Ma("),ctx);
  return Array.from(vm.runInContext("exactUpcomingCards()",ctx));
}
test("Recently Revealed orders Dec 29 observed Nauctis before Oct 9 official Darkhold without losing exact printings",()=>{
  const darkhold=card("darkhold","marvel","mdc",{previewed_at:"2026-10-09"},"2027-04-09");
  const nauctis=card("nauctis","nau","nau",{previewed_at:"",observed_at:"2026-12-29T23:07:00Z"});
  const commander=card("commander","nac","nac",{previewed_at:"",observed_at:"2026-12-29T23:07:00Z"});
  const unknown=card("unknown","other","qa",{},"2027-01-01");
  const cards=gallery({previews:[preview(darkhold),preview(nauctis),preview(commander)],previewPrints:[
    print(darkhold,{revealed:"2026-10-09"}),print(nauctis),print(commander),print(unknown),print(unknown,{sid:"unknown-ja",lang:"ja",cn:"2"})
  ]});
  assert.deepEqual(cards.map(x=>x.sid),["nauctis","commander","darkhold","unknown","unknown-ja"]);
  assert.equal(cards[0].pv.previewed_at,"");
  assert.equal(cards[0].pv.observed_at,"2026-12-29T23:07:00Z");
  assert.equal(cards.at(-1).lang,"ja");
  assert.equal(new Set(cards.map(x=>x.sid)).size,5);
});
test("official reveal outranks later observation for the same card; invalid/future evidence stays unknown, independent of release dates",()=>{
  const rows=[
    card("unknown-first","a","qa",{},"2027-05-01"),
    card("official-old","b","qa",{previewed_at:"2026-10-09",observed_at:"2026-12-29T23:07:00Z"}),
    card("future-evidence","c","qa",{previewed_at:"2027-01-05",observed_at:"2027-01-04T00:00:00Z"}),
    card("latest","d","qa",{previewed_at:"2026-12-29"}),
    card("observed","e","qa",{previewed_at:"",observed_at:"2026-12-28T14:00:00Z"}),
    card("invalid","f","qa",{previewed_at:"2026-02-31",observed_at:"not a date"},"2027-01-01"),
    card("unknown-last","g","qa",{},"2027-01-02")
  ];
  const expected=["latest","observed","official-old","unknown-first","future-evidence","invalid","unknown-last"];
  assert.deepEqual(gallery({previews:rows.map(preview),previewPrints:[]}).map(x=>x.sid),expected);
  assert.deepEqual(gallery({previews:[]},rows).map(x=>x.sid),expected,"offline legacy feed uses the same chronology");
});
test("an actual exact-print reveal date takes precedence over inherited Oracle observation and equal timestamps remain stable",()=>{
  const c=card("original","same","qa",{observed_at:"2026-12-29T23:07:00Z"});
  const data=gallery({previews:[preview(c)],previewPrints:[
    print(c,{sid:"older-variant",revealed:"2026-11-01",cn:"2"}),
    print(c,{sid:"same-time-variant",cn:"3"})
  ]});
  assert.deepEqual(data.map(x=>x.sid),["original","same-time-variant","older-variant"]);
  assert.equal(data[2].pv.previewed_at,"2026-11-01");
  assert.ok(data.every(x=>x.oid==="same"));
});
