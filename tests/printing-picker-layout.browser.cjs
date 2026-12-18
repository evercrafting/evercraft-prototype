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
      const add=page.getByRole("button",{name:"Add Cards",exact:true});
      await add.waitFor();
      if(installed) await page.evaluate(()=>{
        document.documentElement.style.setProperty("--sat","20px");
        document.documentElement.style.setProperty("--sab","34px");
      });
      await add.tap();
      const adder=page.getByRole("dialog",{name:"Add cards"}),search=adder.getByRole("searchbox");
      await search.fill("Aether");
      const launch=adder.getByRole("button",{name:"Choose a printing for "+match.name,exact:true});
      await launch.waitFor();
      await search.blur();
      await launch.tap();
      const picker=page.getByRole("dialog",{name:"Choose a printing"}), print=picker.locator('[data-pid="'+selected.id+'"]');
      await print.waitFor({state:"attached"});
      const rects=()=>picker.evaluate(el=>{
        const r=o=>{const b=o.getBoundingClientRect();return {l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,h:b.height}};
        const body=el.querySelector(".sheet-scroll"),list=el.querySelector(".pk-list"),footer=el.querySelector(".pk-foot");
        const buttons=[...footer.querySelectorAll("button")].map(b=>{
          const box=r(b);return {...box,inside:b.contains(document.elementFromPoint(box.l+box.w/2,box.t+box.h/2)),text:b.textContent};
        });
        return {width:innerWidth,height:innerHeight,sheet:r(el),body:r(body),list:r(list),footer:r(footer),
          overflow:el.scrollWidth-el.clientWidth,footerOverflow:footer.scrollWidth-footer.clientWidth,bodyTop:body.scrollTop,listTop:list.scrollTop,buttons};
      });
      const beforeScroll=await rects();
      assert.equal(await picker.getByRole("button",{name:"Add printing",exact:true}).count(),1);
      assert(beforeScroll.overflow<=1&&beforeScroll.footerOverflow<=1,JSON.stringify(beforeScroll));
      assert(beforeScroll.body.b<=beforeScroll.footer.t+1,JSON.stringify(beforeScroll));
      assert(beforeScroll.buttons.every(b=>b.w>=44&&b.h>=44&&b.inside&&b.l>=0&&b.r<=beforeScroll.width),
        JSON.stringify(beforeScroll));
      if(width<1000){
        assert(Math.abs(beforeScroll.sheet.t)<=1 && Math.abs(beforeScroll.sheet.b-height)<=1
          && Math.abs(beforeScroll.sheet.l)<=1 && Math.abs(beforeScroll.sheet.r-width)<=1,JSON.stringify(beforeScroll));
        if(installed)assert(beforeScroll.sheet.b-beforeScroll.footer.b>=34,JSON.stringify(beforeScroll));
      }
      await print.tap();
      const afterScroll=await rects();
      assert(Math.abs(afterScroll.footer.t-beforeScroll.footer.t)<=1,JSON.stringify({beforeScroll,afterScroll}));
      if(height>560)assert(afterScroll.listTop>0&&afterScroll.bodyTop===0,JSON.stringify(afterScroll));
      else assert(afterScroll.bodyTop>0,JSON.stringify(afterScroll));
      const finish=picker.getByRole("radio",{name:/^Foil/});
      await finish.tap();
      assert.equal(await finish.getAttribute("aria-checked"),"true");
      assert.match(await finish.innerText(),/4\.70/);
      const cart=picker.locator("#pkprev .tcgi[href]");
      if(await cart.count()){
        const href=new URL(await cart.getAttribute("href"));
        assert.match(href.pathname,new RegExp("/"+selected.tcgplayer_id+"(?:/|$)"));
        assert.equal(href.searchParams.get("Printing"),"Foil");
      }
      await picker.getByRole("button",{name:"Cancel",exact:true}).tap();
      await picker.waitFor({state:"detached"});
      assert.deepEqual(await saved(),before);
      await launch.tap();
      await print.tap();
      await picker.getByRole("radio",{name:/^Foil/}).tap();
      await picker.getByRole("button",{name:"Add printing",exact:true}).tap();
      await picker.waitFor({state:"detached"});
      await adder.getByText(match.name+" added to draft",{exact:true}).waitFor();
      await page.locator(".toast.ec-notice-compact-success").getByText("Added to draft",{exact:true}).waitFor();
      assert.equal(await adder.locator("#ad-feedback").getByRole("button",{name:"Undo",exact:true}).count(),1);
      assert.equal(await adder.locator("#adcount").textContent(),"100 / 100");
      assert.deepEqual(await saved(),before,"draft addition must not mutate the stored deck");
      assert.deepEqual(errors,[]);
      console.log(engine,width,height,installed?"installed model":"browser",JSON.stringify(afterScroll));
      await ctx.close();
    }
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
