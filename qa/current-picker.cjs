const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const source=require("./fixtures/card-source-quality.json")[0];
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const id=(n)=>"66f00000-3471-4369-9d68-b264cc0274"+n;
const row=(n,name,values={})=>({
  ...source,id:id(n),oracle_id:id(50+n),name,object:"card",set:"tqa",set_name:"Test catalog",collector_number:String(260+n),
  legalities:{commander:"legal"},color_identity:[],lang:"en",layout:"normal",type_line:"Artifact",games:["paper"],digital:false,
  cmc:1,mana_cost:"{1}",oracle_text:"",finishes:["nonfoil","foil"],prices:{usd:"1.25",usd_foil:"4.70"},
  released_at:"2026-12-01",...values
});
const match=row(11,"Aether Test Artifact"), overflow=row(12,"Aether Draft Artifact"), off=row(13,"Aether Off Color",{color_identity:["U"]});
const upcoming=row(14,"Aether Preview Artifact",{released_at:"2027-04-09",legalities:{commander:"not_legal"}});
const rows=[match,overflow,off,upcoming];
const editions=Array.from({length:12},(_,i)=>row(20+i,match.name,{
  oracle_id:match.oracle_id, set:"tqa",collector_number:String(300+i),
  prices:{usd:"1.25",usd_foil:"4.70"},tcgplayer_id:7100+i
}));
const selected=editions.at(-1),deckName="Ghoulcaller Gisa Endless Horde Legendary Zombie Army Very Long Saved Deck Title v2";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await (engine==="webkit"?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for (const [width,height,installed] of [[320,568,false],[390,844,true],[667,270,true],[1440,900,false]]){
      const ctx=await browser.newContext({...(width>1000?{hasTouch:true}:devices[engine==="webkit"?"iPhone 13":"Pixel 7"]),viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
      const cmd="ghoulcaller-gisa";
      await useLocalLibrary(ctx,"QA",{
        decks:{adderfixture:{id:"adderfixture",name:deckName,cmd:[cmd],pr:{},cards:{[cmd]:1,swamp:90,"arcane-signet":1,"cosmos-elixir":1,"horn-of-gondor":1,"idol-of-oblivion":1,"liquimetal-torque":1,"mind-stone":1,"fellwar-stone":1,"thought-vessel":1},
          status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"}}
      });
      await ctx.addInitScript(standalone=>{
        if(standalone)Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
        window.EvercraftAccount={localAccess:()=>true};
        navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException("Fixture denied","NotAllowedError")};
      },installed);
      await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
        const url=new URL(route.request().url());
        if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
          const query=(url.searchParams.get("q")||"").toLowerCase();
          const oracle=query.match(/oracleid:([\w-]+)/)?.[1];
          const data=(oracle?[...rows,...editions]:rows).filter(card=>oracle?card.oracle_id===oracle:query.includes(card.name.toLowerCase())||query.includes("aether"));
          return route.fulfill({json:{object:"list",total_cards:data.length,has_more:false,data},headers:{"access-control-allow-origin":"*"}});
        }
        if(url.hostname==="api.scryfall.com"){
          const data=[...rows,...editions].find(card=>url.pathname==="/cards/"+card.set+"/"+card.collector_number||url.pathname==="/cards/"+card.id);
          if(data)return route.fulfill({json:data,headers:{"access-control-allow-origin":"*"}});
        }
        if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"});
        return route.abort();
      });
      const page=await ctx.newPage(), errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.clock.setFixedTime(new Date("2026-12-13T19:00:00Z"));
      page.setDefaultTimeout(22000);
      await page.goto(host.base+"#/list/adderfixture");
      const saved=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.adderfixture);
      const before=await saved();
      const add=page.getByRole("button",{name:"Decklist options",exact:true});
      await add.waitFor();
      if(installed) await page.evaluate(()=>{
        document.documentElement.style.setProperty("--sat","20px");
        document.documentElement.style.setProperty("--sab","34px");
      });
      await add.evaluate(el=>el.click());
      await page.getByRole("button",{name:"Advanced Search",exact:true}).evaluate(el=>el.click());
      const adder=page.getByRole("dialog",{name:"Add cards"}),search=adder.getByRole("searchbox");
      await search.fill("Aether");
      const launch=adder.getByRole("button",{name:"Choose a printing for "+match.name,exact:true});
      await launch.waitFor();
      await search.blur();
      await launch.tap();
      const picker=page.getByRole("dialog",{name:"Choose a printing"}), print=picker.locator('[data-pid="'+selected.id+'"]');
      await print.waitFor({state:"attached"});
      const grid=picker.locator(".pk-grid");
      await grid.waitFor();
      const g=await grid.evaluate(root=>{
        const rect=node=>{const {x,y,width,height}=node.getBoundingClientRect();return {x,y,width,height}};
        const s=getComputedStyle(root),frames=[...root.querySelectorAll(".pim")].map(node=>({box:rect(node),image:node.querySelector("img")?getComputedStyle(node.querySelector("img")).objectFit:null,radius:getComputedStyle(node).borderRadius}));
        return {cols:s.gridTemplateColumns.split(" ").length,gap:[parseFloat(s.columnGap),parseFloat(s.rowGap)],frames,overflow:root.scrollWidth>root.clientWidth+1};
      });
      console.log("PICKER",engine,width,JSON.stringify(g));
      assert(!g.overflow&&g.frames.length>2);
      const first=g.frames[0].box;
      for(let i=0;i<g.frames.length;i++){
        const f=g.frames[i],base=g.frames[i%g.cols].box,row=g.frames[Math.floor(i/g.cols)*g.cols].box;
        assert(Math.abs(f.box.width-first.width)<1&&Math.abs(f.box.height-first.height)<1&&Math.abs(f.box.x-base.x)<1&&Math.abs(f.box.y-row.y)<1,"equal cards in each picker row "+JSON.stringify(f));
        assert(Math.abs(f.box.width/f.box.height-146/204)<.015);
        if(f.image)assert.equal(f.image,"contain");
      }
      if(process.env.EVERCRAFT_GRID_SHOTS)await picker.screenshot({path:process.env.EVERCRAFT_GRID_SHOTS+"/picker-"+engine+"-"+width+".png"});
      await print.click();
      await picker.getByRole("radio",{name:/^Foil/}).click();
      assert.match(await picker.getByRole("radio",{name:/^Foil/}).innerText(),/4\.70/);
      await picker.getByRole("button",{name:"Cancel",exact:true}).click();
      await picker.waitFor({state:"detached"});
      assert.deepEqual(await saved(),before);
      assert.deepEqual(errors,[]);
      console.log(engine,width,"exact picker geometry and selection cancel PASS");
      await ctx.close();
    }
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
