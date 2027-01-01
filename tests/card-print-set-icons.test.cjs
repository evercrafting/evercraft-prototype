
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const extract=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+1);assert(a>=0&&b>a,start);return app.slice(a,b);};
const source=extract("const directorySetIndexKey=","function setIconMarkup(")+
 extract("function setIconMarkup(","function directorySetRowMarkup(")+
 extract("function cardPrintIdentity(","function synergyPrintSubject(");
const sets=[
 {code:"hho",name:"Happy Holidays",card_count:23,icon_svg_uri:"https://svgs.scryfall.io/sets/star.svg?1798434000"},
 {code:"cmm",name:"Commander Masters",card_count:700,icon_svg_uri:"https://svgs.scryfall.io/sets/cmm.svg?1798434000"}
];
function build({offline=false,cache=new Map(),unsafe=false}={}){
 let fetches=0;const head=[];
 const document={createElement:()=>({textContent:""}),head:{append:e=>head.push(e)}};
 const ctx={URL,URLSearchParams,Date,document,localStorage:{getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v)},
  o:x=>String(x??""),directoryMetadataText:x=>typeof x==="string"?x.trim():"",
  Ee:async url=>{assert.equal(url,"https://api.scryfall.com/sets");fetches++;if(offline)throw Error("offline");
   return {object:"list",has_more:false,data:unsafe?[{...sets[0],icon_svg_uri:"https://example.com/bad.svg"}]:sets};}};
 vm.createContext(ctx);
 vm.runInContext(source+"\nglobalThis.render=cardPrintMetadata;",ctx);
 return {render:code=>ctx.render({set:code,cn:"1"}),head,cache,fetches:()=>fetches};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test("card printing icons use Scryfall's icon_svg_uri, including shared hho icon",async()=>{
 const x=build();
 const pending=x.render("HHO");
 assert.match(pending,/class="ec-set-symbol /);
 assert(!pending.includes("hho.svg"));
 assert.match(pending,/HHO · #1/);
 x.render("cmm");
 await settle();
 assert.equal(x.fetches(),1,"all printing icons share one set-index request");
 assert.equal(x.head.length,1);
 assert(x.head[0].textContent.includes('[data-print-set="hho"]>.ec-set-symbol[data-set-icon-pending]{--ec-set-symbol:url(https://svgs.scryfall.io/sets/star.svg)}'));
 assert(x.head[0].textContent.includes('[data-print-set="cmm"]>.ec-set-symbol[data-set-icon-pending]{--ec-set-symbol:url(https://svgs.scryfall.io/sets/cmm.svg)}'));
 assert(x.render("hho").includes("url(https://svgs.scryfall.io/sets/star.svg)"));
 const cached=build({offline:true,cache:x.cache});
 assert(cached.render("hho").includes("url(https://svgs.scryfall.io/sets/star.svg)"));
 assert(cached.render("cmm").includes("url(https://svgs.scryfall.io/sets/cmm.svg)"));
 assert.equal(cached.fetches(),0);
});
test("unavailable set icons leave reserved space and readable printing text without repeated requests",async()=>{
 const x=build({offline:true});
 x.render("hho");await settle();
 for(let i=0;i<3;i++){
  const html=x.render("hho");
  assert.match(html,/<span class="ec-set-symbol " data-set-icon-pending=""/);
  assert(!html.includes("url("));assert(!html.includes("<img"));
  assert.match(html,/HHO · #1/);
 }
 await settle();
 assert.equal(x.fetches(),1);
 assert.equal(x.head.length,0);
 const known=build();known.render("unknown");await settle();
 assert(!known.render("unknown").includes("url("));
});
