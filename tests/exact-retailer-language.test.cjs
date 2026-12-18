const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),test=require("node:test");
const s=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const a=s.indexOf("function hl(e,t)"),b=s.indexOf("function $a(",a);
assert(a>=0&&b>a);
const hl=vm.runInNewContext(s.slice(a,b)+"\nhl",{URL,ge:()=>null,hn:()=>"nonfoil",publicHttpsUrl:v=>/^https:\/\/www\.tcgplayer\.com\//.test(v)?v:"",retailerHosts:[]});
const ja=require("./fixtures/retailer-etched-ja.json");
test("exact Japanese etched SKU keeps its finish without forcing English",()=>{
 const p={lang:ja.lang,set:ja.set,cn:ja.collector_number,finish:"etched",tcg:ja.tcgplayer_id,tcgE:ja.tcgplayer_etched_id};
 const url=new URL(hl(ja,p).url);
 assert.equal(url.pathname,"/product/235164");
 assert.equal(url.searchParams.get("Printing"),"Foil");
 assert.equal(url.searchParams.get("Language"),null);
 assert.equal(hl(ja,{...p,tcgE:null}),null,"etched must not silently use the nonetched product");
});
test("English keeps its existing query; provider URL still keeps valid parameters",()=>{
 const english=hl({lang:"en",tcg:991,cn:"7",set:"abc"},null);
 assert.equal(new URL(english.url).searchParams.get("Language"),"English");
 assert.equal(new URL(english.url).searchParams.get("Printing"),"Normal");
 const p={lang:"ja",set:"abc",cn:"7",finish:"foil",purchase:"https://www.tcgplayer.com/product/991?Language=English&Printing=Foil&utm_source=scryfall"};
 const localized=new URL(hl({},p).url);
 assert.equal(localized.searchParams.get("Language"),null);
 assert.equal(localized.searchParams.get("Printing"),"Foil");
 assert.equal(localized.searchParams.get("utm_source"),"scryfall");
});
