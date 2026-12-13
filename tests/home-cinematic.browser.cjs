const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const now=Date.parse("2026-12-13T17:00:00Z");
const deck=(id,cmd,opened)=>({id,name:"An intentionally long identical title for two decks",cmd:[cmd],
  cards:{[cmd]:1,plains:7},pr:{},newAt:{},runs:[],kind:"personal",status:"draft",visibility:"private",opened});
async function run(base,engine,width,decks){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
  try{
    const ctx=await browser.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],
      viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"Home QA",{decks,pins:decks?.feature?["feature"]:[]});
    await ctx.route(url=>url.origin!==new URL(base).origin,r=>r.abort());
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(30000);
    await page.clock.setFixedTime(new Date(now));
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    const art=page.locator(".home-masthead img").first();
    await art.evaluate(img=>img.decode());
    assert.match(await art.getAttribute("src"),/home/);
    const discovery=page.locator(".home-discover");
    assert.ok(await discovery.locator("li").count()>=1);
    assert.ok(await discovery.locator("li").count()<=3);
    await discovery.locator("img").evaluateAll(imgs=>Promise.all(imgs.map(img=>{
      img.loading="eager";
      return img.decode().then(()=>{if(img.naturalWidth<240)throw Error("Discovery art too small")});
    })));
    if(!decks?.feature){
      assert.equal(await page.locator(".home-resume-tile,.home-recent,.home-fits").count(),0);
      await page.getByRole("button",{name:"Create a deck",exact:true}).tap();
      await page.getByRole("button",{name:/Build from scratch/}).waitFor();
      await page.getByRole("button",{name:"Close New Deck"}).tap();
      await page.getByRole("button",{name:"Import a deck",exact:true}).tap();
      await page.locator("main textarea").waitFor();
      assert.match(page.url(),/#\/import/);
      await page.goBack();
      await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
      const build=discovery.getByRole("button",{name:/Build a deck with Gandalf/});
      await build.tap();
      await page.getByRole("heading",{name:"Build from scratch"}).waitFor();
      assert.equal(await page.locator(".scratch-builder .ndc b").innerText(),"Gandalf the White");
      await page.locator(".scratch-builder").getByRole("button",{name:"Close",exact:true}).tap();
    }else{
      const featured=page.locator("#dt-feature");
      await featured.waitFor();
      assert.equal(await page.locator("#dt-ignored,#recent-feature,#recent-ignored,.home-fits").count(),0);
      assert.equal(await featured.locator(".dt-card").count(),0);
      assert.match(await featured.locator(".dt-txt").innerText(),/Draft/);
      assert.equal(await featured.locator(".pin-tag").count(),1);
      await featured.locator(".deck-tile-art img").evaluate(img=>img.decode());
      assert.match(await featured.locator(".dt-cr").textContent(),/Art by/);
      const rows=page.locator(".home-recent .recent-deck");
      assert.deepEqual(await rows.evaluateAll(xs=>xs.map(x=>x.id)),["recent-recent","recent-older"]);
      assert.equal(await rows.first().locator(".recent-deck-art").evaluate(x=>x.getBoundingClientRect().width)>=82,true);
      assert.equal(await rows.first().locator(".when").getAttribute("datetime"),new Date(decks.recent.opened).toISOString());
      assert.match(await page.getByRole("link",{name:"All decks"}).getAttribute("href"),/#\/decks/);
      assert.equal(await discovery.getByRole("button",{name:/Build a deck with Gandalf/}).count(),0);
      assert.ok(await featured.locator(".dt-cr").isVisible());
      const geometry=await featured.evaluate(el=>{
        const art=el.querySelector(".deck-tile-art").getBoundingClientRect(), copy=el.querySelector(".dt-txt").getBoundingClientRect(),
          title=el.querySelector(".dt-txt h2").getBoundingClientRect(), card=el.getBoundingClientRect();
        return {gap:copy.top-art.bottom,width:art.width,card:card.width,titleVisible:title.bottom<=card.bottom};
      });
      assert.ok(geometry.gap>=-1&&geometry.titleVisible&&geometry.width>=geometry.card-3,"one full-width artwork plane followed by visible metadata");
      const landing=featured.locator(".deck-tile-art");
      const hit=await landing.evaluate(el=>{
        el.scrollIntoView({block:"center",behavior:"instant"});
        const rect=el.getBoundingClientRect();
        return document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.closest(".dt-hit")?.getAttribute("href");
      });
      assert.equal(hit,"#/deck/feature","the artwork itself remains a tappable deck destination");
      if(process.env.EVERCRAFT_HOME_SHOTS){
        await featured.evaluate(e=>e.scrollIntoView({block:"start",behavior:"instant"}));
        await page.screenshot({path:process.env.EVERCRAFT_HOME_SHOTS+"/"+engine.name()+"-"+width+"-decks.png"});
      }
      await featured.getByRole("button",{name:/More for/}).tap();
      await page.getByRole("button",{name:/Unpin/}).waitFor();
      await page.keyboard.press("Escape");
    }
    const coming=page.locator(".home-coming");
    await coming.waitFor();
    const hero=coming.locator(".magic-feature");
    assert.match(await hero.innerText(),/Nauctis: The Sunken Realm/);
    assert.equal(await hero.locator("time").first().getAttribute("datetime"),"2027-02-05");
    assert.match(await hero.locator("figcaption").innerText(),/MAKORON/);
    const reminder=hero.getByRole("checkbox",{name:/Remind me at release/});
    await reminder.tap();
    assert.equal(await reminder.isChecked(),true);
    await page.reload({waitUntil:"domcontentloaded"});
    await reminder.waitFor();
    assert.equal(await reminder.isChecked(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(errors,[]);
    if(decks?.feature){
      const before=await page.locator("main.screen").evaluate(el=>{el.scrollTo(0,160);return el.scrollTop});
      await page.getByRole("navigation",{name:"Navigation"}).getByRole("link",{name:"Tools",exact:true}).tap();
      await page.getByRole("heading",{name:"Tools",exact:true}).waitFor();
      await page.getByRole("navigation",{name:"Navigation"}).getByRole("link",{name:"Home",exact:true}).tap();
      await page.waitForFunction(value=>Math.abs(document.querySelector("main.screen").scrollTop-value)<=2,before);
      // The deterministic run is from an actual Chromium Analyze of this
      // synthetic on-disk fixture. Inject only a reviewed fit presentation for
      // the authentic printed Darkhold row and keep model/input checks intact.
      const darkhold=require("../feed5.json").previews.find(row=>row.card.n==="The Darkhold");
      const fixture=require("./fixtures/home-reviewed-fixture.json");
      assert.ok(darkhold);
      await page.evaluate(({slug,fixture})=>{
        const state=JSON.parse(localStorage.ec5);
        state.decks.older.runs=[{...fixture,recommendations:{fits:{
          [slug]:{why:"Draws cards, but the life loss scales with your hand size.",score:2,strength:"conditional"}
        }}}];
        localStorage.ec5=JSON.stringify(state);
      },{slug:darkhold.card.s,fixture});
      await page.reload({waitUntil:"domcontentloaded"});
      const fit=page.locator(".home-fits .home-fit-card").filter({hasText:"The Darkhold"});
      await fit.waitFor();
      assert.match(await fit.textContent(),/Preview.*Potential fit.*Draws cards.*life loss/i);
      assert.equal(await page.locator(".home-fits").getByRole("checkbox",{name:/The Darkhold/}).count(),1);
      const exact=await fit.getAttribute("data-home-exact");
      assert.match(exact,/^[0-9a-f-]{36}$/);
      await fit.tap();
      await page.locator(".cdsheet").getByText("The Darkhold",{exact:true}).first().waitFor();
      assert.equal(await page.locator(".cdsheet").getByRole("button",{name:/Save to Test Next/}).count(),0);
      await page.keyboard.press("Escape");
      await page.evaluate(()=>{
        const state=JSON.parse(localStorage.ec5);state.prefs.noInfinite=false;
        localStorage.ec5=JSON.stringify(state);
      });
      await page.reload({waitUntil:"domcontentloaded"});
      await coming.waitFor();
      await page.locator(".home-fits").waitFor({state:"detached"});
    }else{
      // Date-only releases cannot keep a passed item on Home.
      await page.clock.setFixedTime(new Date("2027-02-06T17:00:00Z"));
      await page.reload({waitUntil:"domcontentloaded"});
      await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
      await page.waitForFunction(()=>document.querySelector(".home-coming time")?.dateTime>"2027-02-05" ||
        !document.querySelector(".home-coming")&&document.querySelector("#home-coming-soon")?.renderedMarkup==="");
      assert.equal(await page.locator('.home-coming time[datetime="2027-02-05"]').count(),0);
    }
    if(process.env.EVERCRAFT_HOME_SHOTS){
      if(await coming.count())await coming.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
      await page.screenshot({path:process.env.EVERCRAFT_HOME_SHOTS+"/"+engine.name()+"-"+width+(decks?.feature?"-personal":"-new")+".png"});
    }
    console.log(engine.name(),width,decks?.feature?"personal":"no personal decks","Home entry, exact art, order, nonduplicated rows, selection/actions, shared reminder reload, no overflow: PASS");
  }finally{await browser.close()}
}
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const decks={feature:deck("feature","gandalf-the-white",now-60000),
    recent:deck("recent","kaalia-of-the-vast",now-120000),
    older:deck("older","ghoulcaller-gisa",now-180000),
    ignored:{...deck("ignored","gandalf-the-white",now),kind:"sample"}};
  decks.older.cards={"ghoulcaller-gisa":1,swamp:99};
  try{for(const [engine,width] of [[chromium,360],[webkit,390],[webkit,320]]){
    if(process.env.EVERCRAFT_QA_ENGINE&&engine.name()!==process.env.EVERCRAFT_QA_ENGINE)continue;
    if(process.env.EVERCRAFT_QA_WIDTH&&width!==Number(process.env.EVERCRAFT_QA_WIDTH))continue;
    await run(server.base,engine,width,decks);
    await run(server.base,engine,width,undefined);
  }}finally{await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
