const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const fs=require("node:fs"),path=require("node:path");
const catalog=require("../feed5.json");
const authenticDarkhold=catalog.previews.find(row=>row.card.n==="The Darkhold");
const shaddamDrop=catalog.sl.find(row=>row.id.endsWith(":balance-of-power"));
const shaddam=shaddamDrop.cards.find(row=>row.s==="padishah-emperor-shaddam-iv");
// Isolated temporal proof only. The existing card/source and Oracle text are
// authentic; this preview date is deliberately synthesized in loopback.
const laterPreview={...authenticDarkhold,id:"preview:"+shaddam.oid,
  set:{code:"sld",name:"Secret Lair Drop",parent_set_code:null},released:"2027-01-20",source:shaddamDrop.source,
  pv:{previewed_at:"2026-12-12",outlet_url:shaddamDrop.source,outlet_is_official:true},
  card:{...authenticDarkhold.card,...shaddam,sid:"",legal:"unknown_until_release"}};
// The real bundled catalog rejects a timestamp more than 48 hours in the
// future. Keep the simulated release window but do not make its verified
// artwork registry artificially future-dated; no validator is mocked.
const artworkBundle=require("../data/commander-artwork.json");
const now=Math.max(Date.parse("2026-12-13T17:00:00Z"),Date.parse(artworkBundle.source.updatedAt)+3600000);
const deck=(id,cmd,opened)=>({id,name:"An intentionally long identical title for two decks",cmd:[cmd],
  cards:{[cmd]:1,plains:7},pr:{},newAt:{},runs:[],kind:"personal",status:"draft",visibility:"private",opened});
async function run(base,engine,width,decks){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]}:{proxy:{server:"http://127.0.0.1:9",bypass:"127.0.0.1,localhost"}});
  try{
    const ctx=await browser.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],
      viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"Home QA",{decks,pins:decks?.feature?["feature"]:[]});
    const sourceDir=process.env.EVERCRAFT_HOME_ART_FIXTURE;
    await ctx.route(url=>url.origin!==new URL(base).origin,r=>{
      const url=new URL(r.request().url());
      const print=authenticDarkhold.card.sid;
      const tier=url.pathname.split("/")[1];
      if(sourceDir&&url.hostname==="cards.scryfall.io"&&url.pathname.endsWith("/"+print+".jpg")&&["normal","large"].includes(tier))
        return r.fulfill({path:path.join(sourceDir,tier+".jpg"),contentType:"image/jpeg"});
      // Use the existing Gisa illustration for isolated geometry; preserve
      // the approved exact printing URL and credit assertion above.
      if(url.hostname==="cards.scryfall.io"&&/\/(?:art_crop|art)\/front\/b\/b\/bbd9aba4-6db6-417b-8515-5617f0acdc9b\.(?:jpg|webp)$/.test(url.pathname))
        return r.fulfill({path:path.join(process.cwd(),"img/ghoulcaller-gisa-art.webp"),contentType:"image/webp"});
      return r.abort();
    });
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(30000);
    await page.clock.setFixedTime(new Date(now));
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    const art=page.locator(".home-page > .primary-five-banner img").first();
    await art.evaluate(img=>img.decode());
    assert.match(await art.getAttribute("src"),/mountain-kingdom/);
    const discovery=page.locator(".home-discover");
    await discovery.getByRole("link",{name:"Explore Commanders",exact:true}).waitFor();
    assert.equal(await discovery.locator("#home-discover-title > a").count(),1);
    assert.equal(await discovery.getByText("Find a new deck idea.",{exact:false}).count(),0);
    assert.equal(await discovery.locator(".home-commander-grid button > small").count(),0);
    if(process.env.EVERCRAFT_HOME_SHOTS){
      await discovery.evaluate(el=>el.scrollIntoView({block:"center"}));
      await page.screenshot({path:process.env.EVERCRAFT_HOME_SHOTS+"/"+engine.name()+"-"+width+(decks?.feature?"-clean-commanders":"-clean-guest-commanders")+".png"});
    }
    assert.equal(await discovery.locator(".home-commander-grid button[data-key] > b").count(),await discovery.locator(".home-commander-grid button[data-key]").count());
    assert.ok(await discovery.locator("li").count()>=1);
    assert.ok(await discovery.locator("li").count()<=3);
    await discovery.locator("img").evaluateAll(imgs=>Promise.all(imgs.map(img=>{
      img.loading="eager";
      return img.decode().then(()=>{if(img.naturalWidth<240)throw Error("Discovery art too small")});
    })));
    if(!decks?.feature){
      assert.equal(await page.locator(".home-resume-tile,.home-recent,.home-fits").count(),0);
      await page.getByRole("button",{name:/^Create a deck\b/i}).tap();
      await page.getByRole("button",{name:/Build from scratch/}).waitFor();
      await page.getByRole("button",{name:"Close New Deck"}).tap();
      await page.getByRole("button",{name:/^Import a deck\b/i}).tap();
      await page.getByLabel("Paste your decklist",{exact:true}).waitFor();
      assert.match(page.url(),/#\/import/);
      await page.goBack();
      await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
      assert.equal(await discovery.getByRole("button",{name:/Build a deck with/}).count(),0);
      const selected=discovery.locator("[data-key]").first();
      const selectedName=await selected.locator("b").innerText();
      await selected.tap();
      await page.locator(".cdsheet").getByRole("button",{name:"Build a deck with "+selectedName,exact:true}).tap();
      await page.getByRole("heading",{name:"Build from scratch"}).waitFor();
      assert.equal(await page.locator(".scratch-builder .ndc b").innerText(),selectedName);
      await page.locator(".scratch-builder").getByRole("button",{name:"Close",exact:true}).tap();
    }else{
      const featured=page.locator("#dt-feature");
      await featured.waitFor();
      assert.equal(await page.locator("#dt-ignored,#recent-feature,#recent-ignored,.home-fits").count(),0);
      assert.equal(await featured.locator(".dt-card").count(),0);
      assert.match(await featured.locator(".dt-txt").innerText(),/Draft/);
      assert.equal(await featured.locator(".pin-tag").count(),1);
      const cleanArt=featured.locator(".deck-tile-art img[data-commander-rights-image]:not([hidden])");
      await cleanArt.waitFor();
      await cleanArt.evaluate(img=>img.decode());
      assert.match(await cleanArt.getAttribute("src"),/ghoulcaller-gisa-art\.webp$|bbd9aba4-6db6-417b-8515-5617f0acdc9b\.(?:jpg|webp)$/);
      assert.match(await featured.locator(".dt-cr").textContent(),/Art by Karla Ortiz/);
      const rows=page.locator(".home-recent .recent-deck");
      assert.deepEqual(await rows.evaluateAll(xs=>xs.map(x=>x.id)),["recent-recent","recent-older"]);
      // Illustration and intact full-card fallbacks reserve the very same
      // landscape box. Distinct deck links remain tappable despite duplicate names.
      const covers=await rows.evaluateAll(xs=>xs.map(x=>{
        const art=x.querySelector(".recent-deck-art"),box=art.getBoundingClientRect(),fallback=art.querySelector("img[data-commander-full-card]:not([hidden])");
        return {left:box.left,top:box.top,width:box.width,height:box.height,fit:fallback?getComputedStyle(fallback).objectFit:null,href:x.getAttribute("href"),nameTop:x.querySelector(".recent-deck-name").getBoundingClientRect().top};
      }));
      assert.ok(covers.every(x=>x.width>=100&&Math.abs(x.width/x.height-626/457)<.025&&x.nameTop>=x.top+x.height+6&&(!x.fit||x.fit==="contain")),JSON.stringify(covers));
      assert.ok(Math.abs(covers[0].top-covers[1].top)<=1&&Math.abs(covers[0].width-covers[1].width)<=1,JSON.stringify(covers));
      assert.deepEqual(covers.map(x=>x.href),["#/deck/recent","#/deck/older"]);
      assert.equal(await rows.first().locator(".when").getAttribute("datetime"),new Date(decks.recent.opened).toISOString());
      assert.match(await page.getByRole("link",{name:"All decks"}).getAttribute("href"),/#\/decks/);
      assert.equal(await discovery.getByRole("button",{name:/Build a deck with Ghoulcaller Gisa/}).count(),0);
      assert.ok(await featured.locator(".dt-cr").isVisible());
      const geometry=await featured.evaluate(el=>{
        const art=el.querySelector(".deck-tile-art").getBoundingClientRect(), copy=el.querySelector(".dt-txt").getBoundingClientRect(),
          title=el.querySelector(".dt-txt h2").getBoundingClientRect(), card=el.getBoundingClientRect();
        return {separated:art.right<=copy.left+1||art.bottom<=copy.top+1,width:art.width,card:card.width,titleVisible:title.bottom<=card.bottom,fit:getComputedStyle(el.querySelector(".deck-tile-art img[data-commander-rights-image]")).objectFit,framed:el.querySelector(".deck-tile-art img[data-commander-rights-image]").dataset.commanderPainted==="1"};
      });
      assert.ok(geometry.separated&&geometry.titleVisible&&geometry.width>80&&(geometry.fit==="contain"||geometry.fit==="fill"&&geometry.framed),"exact original/approved framed illustration and complete title in distinct regions: "+JSON.stringify(geometry));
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
    assert.equal(await hero.evaluate(el=>el.classList.contains("home-coming-banner")),true);
    assert.match(await hero.locator("figcaption").textContent(),/MAKORON/);
    const reminder=hero.getByRole("checkbox",{name:/Remind me at release/});
    await reminder.tap();
    assert.equal(await reminder.isChecked(),true);
    await page.reload({waitUntil:"domcontentloaded"});
    await reminder.waitFor();
    assert.equal(await reminder.isChecked(),true);
    const pillLines=await hero.locator(".magic-bell-face small").evaluate(el=>el.getBoundingClientRect().height/parseFloat(getComputedStyle(el).lineHeight));
    assert.ok(pillLines<=1.1,"Home reminder label stays on one line");
    const releaseId=await reminder.getAttribute("data-alert");
    if(decks?.feature){
      await coming.getByRole("link",{name:"View New Releases",exact:true}).tap();
      await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
      const shared=page.locator(".magic-feature").getByRole("checkbox",{name:/Remind me at release/});
      assert.equal(await shared.getAttribute("data-alert"),releaseId);
      assert.equal(await shared.isChecked(),true);
      await shared.tap();
      assert.equal(await shared.isChecked(),false);
      await page.goBack();
      await reminder.waitFor();
      assert.equal(await reminder.isChecked(),false);
      await reminder.tap();
      assert.equal(await reminder.isChecked(),true);
      assert.equal(await page.evaluate(id=>!!JSON.parse(localStorage.ec5).feed.alerts[id],releaseId),true);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(errors,[]);
    if(decks?.feature){
      const before=await page.locator("main.screen").evaluate(el=>{el.scrollTo(0,160);return el.scrollTop});
      await page.getByRole("navigation",{name:"Navigation"}).getByRole("link",{name:"Forge",exact:true}).tap();
      await page.getByRole("heading",{name:"Forge",exact:true}).waitFor();
      await page.getByRole("navigation",{name:"Navigation"}).getByRole("link",{name:"Home",exact:true}).tap();
      await page.waitForFunction(value=>Math.abs(document.querySelector("main.screen").scrollTop-value)<=2,before);
      // The deterministic run is from an actual Chromium Analyze of this
      // synthetic on-disk fixture. Inject only a reviewed fit presentation for
      // the authentic printed Darkhold row and keep model/input checks intact.
      const darkhold=authenticDarkhold;
      const fixture=require("./fixtures/home-reviewed-fixture.json");
      assert.ok(darkhold);
      await page.evaluate(({slug,fixture})=>{
        const state=JSON.parse(localStorage.ec5);
        state.decks.older.runs=[{...fixture,at:Date.parse("2026-12-11"),evidence:{cards:{"ghoulcaller-gisa":["token"]}},recommendations:{checkedReveals:[],fits:{
          [slug]:{why:"Draws cards, but the life loss scales with your hand size.",score:2,strength:"conditional"}
        }}}];
        localStorage.ec5=JSON.stringify(state);
      },{slug:darkhold.card.s,fixture});
      await page.reload({waitUntil:"domcontentloaded"});
      const fit=page.locator(".home-fits .home-fit-card").filter({hasText:"The Darkhold"});
      await fit.waitFor();
      assert.match(await fit.textContent(),/Preview.*Potential fit.*Life loss scales with hand size/i);
      assert.equal(await fit.locator(":scope > span > span").count(),0,"optional role captions belong in the existing details");
      const previewReminder=page.locator(".home-fits").getByRole("checkbox",{name:/The Darkhold/});
      await previewReminder.tap();
      assert.equal(await previewReminder.isChecked(),true);
      assert.equal(await page.evaluate(id=>!!JSON.parse(localStorage.ec5).feed.alerts[id],darkhold.id),true);
      assert.equal(await page.locator(".cdsheet").count(),0,"reminders must not open card details");
      const later=page.locator(".home-fits .home-fit-card").filter({hasText:"Padishah Emperor Shaddam IV"});
      await later.waitFor();
      assert.match(await later.textContent(),/Preview.*Potential fit.*Requires the monarch/i);
      assert.doesNotMatch(await later.textContent(),/nontoken|Trade-off:/i,"Full explanations stay in card details");
      assert.equal(await page.locator(".home-fit-list.directory-grid .home-fit-card").count(),2);
      if(process.env.EVERCRAFT_HOME_SHOTS){
        await fit.evaluate(el=>el.scrollIntoView({block:"center"}));
        await page.screenshot({path:process.env.EVERCRAFT_HOME_SHOTS+"/"+engine.name()+"-"+width+"-clean-fits.png"});
      }
      await later.tap();
      assert.match(await page.locator(".cdsheet").textContent(),/Ghoulcaller Gisa.*nontoken.*monarch/i);
      assert.match(await page.locator(".cdsheet").textContent(),/New reveal checked against your last completed analysis/);
      await page.keyboard.press("Escape");
      await page.locator(".cdsheet").waitFor({state:"hidden"});
      const exact=await fit.getAttribute("data-home-exact");
      assert.match(exact,/^[0-9a-f-]{36}$/);
      const homeScroll=await fit.evaluate(el=>{
        el.scrollIntoView({block:"center",behavior:"instant"});
        return el.closest("main").scrollTop;
      });
      await fit.tap();
      await page.locator(".cdsheet").getByText("The Darkhold",{exact:true}).first().waitFor();
      assert.equal(await page.locator(".cdsheet").getByRole("button",{name:/Save to Test Next/}).count(),0);
      if(sourceDir){
        const fullButton=page.locator(".cdsheet").getByRole("button",{name:"View full screen"});
        await fullButton.tap();
        const art=page.locator(".lb .lb-img:not([aria-hidden])").first();
        await art.waitFor();
        await art.evaluate(async img=>{await img.decode();if(img.naturalWidth<488)throw Error("Preview exact zoom art too small")});
        assert.ok((await art.getAttribute("src")).includes(authenticDarkhold.card.sid));
        await page.keyboard.press("Escape");
        await page.locator(".lb").waitFor({state:"hidden"});
        await page.locator(".cdsheet").waitFor();
      }
      await page.keyboard.press("Escape");
      await page.locator(".cdsheet").waitFor({state:"hidden"});
      const restored=await page.locator("main.screen").evaluate(el=>el.scrollTop);
      assert.ok(Math.abs(restored-homeScroll)<=2,`shared detail closes to the previous Home position (${homeScroll} → ${restored})`);
      await page.evaluate(id=>{
        const state=JSON.parse(localStorage.ec5);
        state.decks.older.runs.at(-1).recommendations.checkedReveals=[id];
        localStorage.ec5=JSON.stringify(state);
      },laterPreview.card.oid);
      await page.reload({waitUntil:"domcontentloaded"});
      await fit.waitFor();
      assert.equal(await later.count(),0,"already-checked negatives cannot be promoted");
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
      await page.locator('.home-coming time[datetime="2027-04-09"]').waitFor();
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
  const server=await serveHomeScreen(()=>process.cwd(),{transform:(asset,bytes)=>{
    if(asset==="/index.html")return bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:)[^>]*>/gi,"");
    if(asset!=="/feed5.json")return bytes;
    const data=JSON.parse(bytes);
    data.previews.unshift(laterPreview);
    return JSON.stringify(data);
  }});
  const decks={feature:deck("feature","ghoulcaller-gisa",now-60000),
    recent:deck("recent","kaalia-of-the-vast",now-120000),
    older:deck("older","ghoulcaller-gisa",now-180000),
    ignored:{...deck("ignored","gandalf-the-white",now),kind:"sample"}};
  // Pin an exact, approved C14 printing. Do not rely on a legacy root
  // card slug to resolve to a different or unapproved illustration.
  const approvedId="bbd9aba4-6db6-417b-8515-5617f0acdc9b";
  decks.feature.pr["ghoulcaller-gisa"]={id:approvedId,set:"c14",cn:"23",artist:"Karla Ortiz",art:"https://cards.scryfall.io/art_crop/front/b/b/"+approvedId+".jpg",normal:"https://cards.scryfall.io/normal/front/b/b/"+approvedId+".jpg",large:"https://cards.scryfall.io/large/front/b/b/"+approvedId+".jpg",finish:"nonfoil"};
  decks.older.cards={"ghoulcaller-gisa":1,swamp:99};
  try{for(const [engine,width] of [[chromium,360],[webkit,390],[webkit,320]]){
    if(process.env.EVERCRAFT_QA_ENGINE&&engine.name()!==process.env.EVERCRAFT_QA_ENGINE)continue;
    if(process.env.EVERCRAFT_QA_WIDTH&&width!==Number(process.env.EVERCRAFT_QA_WIDTH))continue;
    await run(server.base,engine,width,decks);
    await run(server.base,engine,width,undefined);
  }}finally{await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
