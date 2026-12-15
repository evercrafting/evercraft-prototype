const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const fixture=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
const cards=Array.from({length:100},(_,index)=>{
  const uuid="4a76e44f-9fb0-4a24-9f58-"+String(index).padStart(12,"0");
  return {slug:"cover-card-"+index,uuid,raw:{...fixture,name:"Cover Card "+index,id:uuid,oracle_id:uuid,
    type_line:"Artifact",set:"tst",collector_number:String(index+1),lang:"en",finishes:["nonfoil"]}};
});
function delay(){let release;const promise=new Promise(r=>release=r);return {promise,release}}
async function main(){
  const baseline=process.argv.includes("--baseline");
  const server=await serveHomeScreen(()=>process.cwd());
  const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await (web?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...devices[process.env.EVERCRAFT_TEST_DEVICE||(web?"iPhone 13":"Pixel 7")],
      serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Cover stability QA");
    const cached=new Map(cards.map(card=>[card.uuid,card.raw]));
    const held=[delay(),delay()];
    const batches=[0,0];
    let phase=0;
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin===new URL(server.base).origin){
        if(url.pathname!=="/app.js")return route.continue();
        const r=await route.fetch(),source=await r.text(),mark="Gn(),markLocalShell()";
        assert.equal(source.split(mark).length,2);
        return route.fulfill({response:r,body:source.replace(mark,"window.coverStableQA={decks:()=>h.decks};"+mark)});
      }
      if(url.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
      if(url.hostname!=="api.scryfall.com")return route.abort();
      if(url.pathname==="/cards/collection"){
        const requestPhase=phase;
        const ids=route.request().postDataJSON().identifiers.map(row=>row.id);
        const found=ids.filter(id=>cached.has(id));
        if(found.length&&++batches[requestPhase]===2)await held[requestPhase].promise;
        const data=found.map(id=>({...cached.get(id),prices:{usd:requestPhase?"2.00":"1.00"}}));
        return route.fulfill({json:{data,not_found:ids.filter(id=>!cached.has(id)).map(id=>({id}))}});
      }
      return route.fulfill({json:{data:[],not_found:[],status:404}});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(server.base+"#/decks");
    await page.waitForFunction(()=>window.coverStableQA?.decks().gisa);
    await page.evaluate(cards=>{
      const state=JSON.parse(localStorage.ec5),seed=window.coverStableQA.decks().gisa,now=Date.now();
      const deck={...seed,id:"atomic-price",name:"Stable fixture",kind:"built",status:"complete",cmd:[cards[0].slug],
        cards:Object.fromEntries(cards.map(card=>[card.slug,1])),
        pr:Object.fromEntries(cards.map(card=>[card.slug,{id:card.uuid,set:"tst",cn:card.raw.collector_number,finish:"nonfoil",usd:null}])),
        runs:[],opened:now+60000};
      state.decks={[deck.id]:deck};
      for(let i=0;i<9;i++){
        const draft={...seed,id:"placeholder-"+i,name:"Draft fixture "+i,status:"draft",cards:{"ghoulcaller-gisa":1},pr:{},runs:[],opened:now-i};
        state.decks[draft.id]=draft;
      }
      state.cardDB={...state.cardDB,...Object.fromEntries(cards.map(c=>[c.slug,{s:c.slug,n:c.raw.name,tl:"Artifact",
        mc:"{1}",mv:1,ci:[],legal:"legal",oid:c.uuid,sid:c.uuid,set:"TST",cn:c.raw.collector_number,fin:["nonfoil"]}]))};
      localStorage.ec5=JSON.stringify(state);
      localStorage.removeItem("evercraft.public-price-quotes.v1");
    },cards);
    await page.goto(server.base+"?stable-prices=1#/decks");
    const selector="#dt-atomic-price [data-deck-cover-value]";
    const chip=page.locator(selector);
    await chip.waitFor();
    await page.evaluate(selector=>{
      const chip=document.querySelector(selector);
      window.coverPriceTrace=[chip.textContent];
      new MutationObserver(()=>window.coverPriceTrace.push(chip.textContent)).observe(chip,{childList:true,subtree:true,characterData:true});
    },selector);
    const until=async (phase,count)=>{
      for(let t=0;t<105&&batches[phase]<count;t++)await new Promise(r=>setTimeout(r,40));
      assert(batches[phase]>=count,"expected delayed batch "+phase+" "+count);
    };
    try{
      await until(0,2);
      await page.waitForTimeout(110);
      assert.equal(await chip.textContent(),baseline?"$75.00":"—","never publish the first 75 cards of a 100-card deck");
      held[0].release();
      if(baseline)return;
      await chip.filter({hasText:/^\$100\.00$/}).waitFor();
      assert.deepEqual(await page.evaluate(()=>[...new Set(window.coverPriceTrace)]),["—","$100.00"]);
      phase=1;
      await page.clock.setFixedTime(new Date((await page.evaluate(()=>Date.now()))+7*3600000));
      await page.evaluate(()=>dispatchEvent(new Event("online")));
      await until(1,2);
      assert.equal(await chip.textContent(),"$100.00","keep the last settled figure while fresh batches arrive");
      await page.evaluate(()=>{
        const screen=document.querySelector("main.screen");
        let down=false;
        window.coverScroll=setInterval(()=>{down=!down;screen.scrollTop=down?20:0;screen.dispatchEvent(new Event("scroll"))},35);
      });
      await page.waitForTimeout(75);
      held[1].release();
      await page.waitForTimeout(350);
      assert.equal(await chip.textContent(),"$100.00","do not replace the cover amount during active scrolling");
      await page.evaluate(()=>clearInterval(window.coverScroll));
      await chip.filter({hasText:/^\$200\.00$/}).waitFor();
      assert.deepEqual(await page.evaluate(()=>[...new Set(window.coverPriceTrace)]),["—","$100.00","$200.00"]);
      await page.evaluate(()=>location.hash="#/home");
      await chip.filter({hasText:/^\$200\.00$/}).waitFor();
      assert.deepEqual(errors,[]);
      console.log("100-card cover: no initial subtotal, holds last finished value across refresh batches, publishes once after scrolling stops.");
    }finally{for(const h of held)h.release()}
  }finally{await browser.close();await server.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
