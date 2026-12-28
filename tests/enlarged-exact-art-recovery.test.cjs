const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
test("full screen retries failed local and CDN sources using only the exact selected printing",async()=>{
  const id="12345678-1234-4234-8234-123456789abc",oracle="abcdef01-2345-4234-8234-123456789abc";
  const card={s:"rosie-cotton-of-south-lane",n:"Rosie Cotton of South Lane",sid:id,oid:oracle};
  const versioned="https://cards.scryfall.io/large/front/1/2/"+id+".jpg?verified=1";
  const wrong="https://cards.scryfall.io/large/front/a/b/"+oracle+".jpg";
  const attempts=[],view={list:["current",card.s],carouselCards:[null,card],deck:null,neighbors:new Map()};
  function Image(){this.dataset={};this.naturalWidth=0;this.decode=async()=>{if(this.src!==versioned)throw Error("Bad source");this.naturalWidth=672;};}
  const ctx=vm.createContext({W:view,Image,navigator:{onLine:true},Te:()=>"/img/rosie-cotton-of-south-lane-lg.webp",no:x=>x,
    fullCardArtworkSource:x=>x,isReadableCardArtwork:x=>!!x,upgradeArtworkPrinting:()=>id,exactArtworkPrinting:x=>x===id,
    We:(printing,quality)=>"https://cards.scryfall.io/"+quality+"/front/1/2/"+printing+".jpg",
    bn:async url=>{attempts.push(url);if(url!==versioned)throw Error("Unavailable");},
    recoveredPrintingArt:new Map(),artworkRecoveryKey:(url,id,quality)=>url+"|"+id+"|"+quality,
    recoverPrintingArtwork:async()=>null, Ee:async()=>({id,oracle_id:oracle,name:card.n,image_uris:{large:wrong,normal:versioned}}),
    Ke:raw=>raw.image_uris,nt:s=>s.toLowerCase(),Ps:()=>false});
  vm.runInContext(app.slice(app.indexOf("function enlargedNeighborSources("),app.indexOf("function warmEnlargedNeighbors("))+";this.neighbor=enlargedNeighbor;",ctx);
  const next=ctx.neighbor(view,1);
  assert.equal(await next.ready,true);
  assert.equal(next.card.s,card.s);
  assert.equal(next.url,versioned);
  assert.equal(next.decoded,true);
  assert(attempts.includes("/img/rosie-cotton-of-south-lane-lg.webp"));
  assert(!attempts.includes(wrong),"never substitute another printing");
});
