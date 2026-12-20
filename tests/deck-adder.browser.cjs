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
const variant=row(15,match.name,{oracle_id:match.oracle_id});
const extra=row(16,"Aether Extra Artifact");
const rows=[match,overflow,off,upcoming,variant,extra];
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await (engine==="webkit"?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for (const width of [320,390]){
      const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:690},serviceWorkers:"block",reducedMotion:"reduce"});
      const cmd="ghoulcaller-gisa";
      await useLocalLibrary(ctx,"QA",{
        decks:{adderfixture:{id:"adderfixture",name:"Test Deck",cmd:[cmd],pr:{},cards:{[cmd]:1,swamp:90,"arcane-signet":1,"cosmos-elixir":1,"horn-of-gondor":1,"idol-of-oblivion":1,"liquimetal-torque":1,"mind-stone":1,"fellwar-stone":1,"thought-vessel":1},
          status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"},
          unrelated:{id:"unrelated",name:"Another Deck",cmd:[cmd],pr:{},cards:{[cmd]:1,swamp:99},status:"ready",runs:[],notes:[],tests:[],newAt:{},visibility:"private"}}
      });
      await ctx.addInitScript(standalone=>{
        window.EvercraftAccount={localAccess:()=>true};
        Object.defineProperty(navigator,"standalone",{configurable:true,value:standalone});
        Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
          enumerateDevices:async()=>[],
          getUserMedia:async()=>{throw new DOMException("Fixture denied","NotAllowedError")}
        }});
      },width===390);
      await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
        const url=new URL(route.request().url());
        if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
          const query=(url.searchParams.get("q")||"").toLowerCase();
          const oracle=query.match(/oracleid:([\w-]+)/)?.[1];
          const data=rows.filter(card=>oracle?card.oracle_id===oracle:card!==variant&&(query.includes(card.name.toLowerCase())||query.includes("aether")));
          return route.fulfill({json:{object:"list",total_cards:data.length,has_more:false,data},headers:{"access-control-allow-origin":"*"}});
        }
        if(url.hostname==="api.scryfall.com"){
          const data=rows.find(card=>url.pathname==="/cards/"+card.set+"/"+card.collector_number||url.pathname==="/cards/"+card.id);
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
      const geometry=anchorId=>{
        const main=document.getElementById("listmain");
        const grid=document.getElementById("decklist-results");
        const chrome=document.getElementById("listchrome");
        const anchor=anchorId?document.getElementById(anchorId):[...main.querySelectorAll(".gc")].find(card=>card.getBoundingClientRect().bottom>Math.max(0,chrome.getBoundingClientRect().bottom)+4);
        const mainTop=main.getBoundingClientRect().top,gridTop=grid.getBoundingClientRect().top,cardTop=anchor.getBoundingClientRect().top;
        return {id:anchor.id,relative:cardTop-mainTop,raw:main.scrollTop,content:cardTop-gridTop,gridStart:gridTop-mainTop+main.scrollTop};
      };
      await page.locator("#listmain").evaluate(el=>{el.scrollTop=125});
      const prior=await page.evaluate(geometry,null);
      assert(prior.raw>0,"fixture needs a nonzero Decklist scroll position");
      await add.evaluate(el=>el.click());
      await page.getByRole("button",{name:"Advanced Search",exact:true}).evaluate(el=>el.click());
      const adder=page.getByRole("dialog",{name:"Add cards"}), search=adder.getByRole("searchbox");
      await adder.getByText("Test Deck",{exact:true}).waitFor();
      assert.equal(await adder.locator("#adcount").textContent(),"99 / 100");
      const header=adder.locator(".ad-chrome");
      assert.equal(await header.evaluate(el=>getComputedStyle(el).filter),"none");
      assert.equal(await adder.locator(".ad-back").evaluate(el=>Math.round(el.getBoundingClientRect().width)),44);
      await search.fill("Aether Probe");
      await search.fill("Aether");
      await adder.getByRole("button",{name:"Inspect "+match.name,exact:true}).waitFor();
      assert.equal(await adder.locator(".srl").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),3);
      await adder.getByRole("button",{name:"List",exact:true}).tap();
      assert.equal(await adder.getByRole("button",{name:"List",exact:true}).getAttribute("aria-pressed"),"true");
      assert.equal(await search.inputValue(),"Aether");
      await adder.getByRole("button",{name:"Grid",exact:true}).tap();
      await adder.getByRole("button",{name:"Inspect "+match.name,exact:true}).tap();
      await page.locator(".cdsheet").getByRole("heading",{name:match.name,exact:true}).waitFor();
      const detail=page.locator(".cdsheet");
      const beforeOther=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.unrelated);
      const secondary=detail.getByRole("button",{name:"Add to Deck",exact:true});
      await detail.locator('[data-cdp="'+variant.id+'"]').tap();
      await detail.locator('[data-cdf="foil"]').tap();
      assert.equal(await secondary.getAttribute("aria-haspopup"),null,"do not open the global deck selector");
      await secondary.tap();
      await detail.locator(".success-toast").getByText("Added to draft",{exact:true}).waitFor();
      assert.equal(await page.locator(".discovery-deck-selector").count(),0);
      assert.equal(await adder.locator("#adcount").textContent(),"100 / 100");
      await secondary.tap();
      await detail.getByText("Already in this deck",{exact:true}).waitFor();
      assert.equal(await adder.locator("#adcount").textContent(),"100 / 100");
      await detail.getByRole("button",{name:"Undo",exact:true}).tap();
      await detail.getByText("Addition undone",{exact:true}).waitFor();
      assert.equal(await adder.locator("#adcount").textContent(),"99 / 100");
      await detail.getByRole("button",{name:"Close card detail"}).tap();
      assert.equal(await search.inputValue(),"Aether");
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.unrelated),beforeOther);
      async function choose(card,finish){
        await adder.getByRole("button",{name:"Choose a printing for "+card.name,exact:true}).tap();
        await page.getByRole("heading",{name:"Choose a printing"}).waitFor();
        await page.locator('#pkgrid [data-pid="'+card.id+'"]').tap();
        if(finish){
          await page.locator('#pkprev [data-fin="'+finish+'"]').tap();
          await page.locator('#pkprev [data-fin="'+finish+'"][aria-checked=true]').waitFor();
        }
      }
      await choose(off);
      await page.locator("#pkuse").tap();
      await page.getByText("Outside commander color identity",{exact:true}).waitFor();
      await page.keyboard.press("Escape");
      await choose(upcoming);
      await page.locator("#pkuse").tap();
      await page.locator(".adder-printing-status").waitFor();
      assert.equal(await adder.locator("#adcount").textContent(),"99 / 100");
      await page.keyboard.press("Escape");
      await adder.getByRole("button",{name:"Inspect "+match.name,exact:true}).tap();
      await detail.locator('[data-cdp="'+variant.id+'"]').tap();
      await detail.locator('[data-cdf="foil"]').tap();
      await secondary.tap();
      const compactNotice=detail.locator(".ec-notice-compact-success");
      await compactNotice.getByText("Added to draft",{exact:true}).waitFor();
      const noticePaint=await compactNotice.evaluate(el=>{
        const style=getComputedStyle(el),box=el.getBoundingClientRect(),undo=el.querySelector("button").getBoundingClientRect();
        return {border:style.borderWidth,emerald:style.color,inside:box.left>=0&&box.right<=innerWidth,undo:undo.height};
      });
      assert.equal(noticePaint.border,"0px");
      assert.equal(noticePaint.emerald,await detail.evaluate(el=>{
        const sample=document.createElement("span");sample.style.color="var(--ec-state-success)";
        el.append(sample);const value=getComputedStyle(sample).color;sample.remove();return value;
      }));
      assert.equal(noticePaint.inside,true);
      assert(noticePaint.undo>=44);
      await detail.getByRole("button",{name:"Close card detail"}).tap();
      await adder.getByText(match.name+" added to draft",{exact:true}).waitFor();
      assert.equal(await adder.locator("#adcount").textContent(),"100 / 100");
      assert.equal(await search.inputValue(),"Aether");
      const countChip=adder.locator("#adcount");
      assert.equal(await countChip.evaluate(el=>el.classList.contains("warn")),false);
      await adder.getByRole("button",{name:"Inspect "+overflow.name,exact:true}).tap();
      await detail.locator('[data-cdp="'+overflow.id+'"]').tap();
      await detail.locator('[data-cdf="foil"]').tap();
      await secondary.tap();
      await detail.locator(".ec-notice-compact-success").getByText("Added to draft",{exact:true}).waitFor();
      assert.equal(await countChip.textContent(),"101 / 100");
      assert.equal(await countChip.evaluate(el=>el.classList.contains("warn")),true);
      assert.equal(await detail.getByRole("button",{name:"Add to draft",exact:true}).count(),0);
      await detail.getByRole("button",{name:"Undo",exact:true}).tap();
      await detail.getByText("Addition undone",{exact:true}).waitFor();
      assert.equal(await countChip.textContent(),"100 / 100");
      assert.equal(await countChip.evaluate(el=>el.classList.contains("warn")),false);
      await secondary.tap();
      assert.equal(await countChip.textContent(),"101 / 100");
      await detail.getByRole("button",{name:"Close card detail"}).tap();
      await choose(extra,"nonfoil");
      await page.locator("#pkuse").tap();
      await adder.getByText(extra.name+" added to draft",{exact:true}).waitFor();
      assert.equal(await countChip.textContent(),"102 / 100");
      assert.equal(await countChip.evaluate(el=>el.classList.contains("warn")),true);
      assert.equal(await page.getByRole("button",{name:"Add to draft",exact:true}).count(),0);
      await adder.getByRole("button",{name:"Undo",exact:true}).tap();
      await adder.getByText("Addition undone",{exact:true}).waitFor();
      assert.equal(await countChip.textContent(),"101 / 100");
      assert.deepEqual((await saved()).cards,before.cards);
      assert.deepEqual((await saved()).pr,before.pr);
      await adder.getByRole("button",{name:"Scan into this deck"}).tap();
      await page.getByText("Camera access was blocked.",{exact:true}).waitFor();
      await page.getByRole("button",{name:"Close scanner"}).tap();
      assert.equal(await search.inputValue(),"Aether");
      await adder.getByRole("button",{name:"Back to decklist"}).tap();
      await adder.waitFor({state:"detached"});
      await page.waitForFunction(({id,relative})=>{
        const card=document.getElementById(id),main=document.getElementById("listmain");
        return card&&Math.abs(card.getBoundingClientRect().top-main.getBoundingClientRect().top-relative)<=1;
      },prior,{timeout:5000});
      const returned=await page.evaluate(geometry,prior.id);
      assert(Math.abs(returned.relative-prior.relative)<=1,"the same card stays at the same visible position");
      if(Math.abs(returned.content-prior.content)<.5&&Math.abs(returned.gridStart-prior.gridStart)<.5)
        assert.equal(returned.raw,prior.raw,"identical Decklist layout restores the exact raw scroll");
      await page.locator("#g-aether-test-artifact .open").tap();
      await page.locator(".viewer #vprint").filter({hasText:"Test catalog · #275 · Foil"}).waitFor();
      assert.equal(await page.locator(".viewer #vqty").textContent(),"1 copy");
      assert.deepEqual((await saved()).pr,before.pr);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.unrelated),beforeOther);
      assert.deepEqual(errors,[]);
      await ctx.close();
      console.log(engine+" "+width+": Add Cards inspect, exact draft, denial, 100→101→102 without a cap prompt, Undo, and Decklist scroll accepted");
    }
  }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
