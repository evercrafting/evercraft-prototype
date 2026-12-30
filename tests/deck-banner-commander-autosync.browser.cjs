const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

// Deck Overview background always follows the active commander printing, and the
// manual background picture button is gone.
const engine=process.env.EVERCRAFT_QA_ENGINE==="webkit"?"webkit":"chromium";
const live=process.env.EVERCRAFT_AUTOSYNC_LIVE;
const legacyCover={art:"https://cards.scryfall.io/art_crop/front/b/a/ba149706-cd17-4da6-8403-ccfe2d6cb437.jpg?1783940743",
  n:"Avacyn, Angel of Hope",artist:"Jason Chan"};
const karla={crop:"bbd9aba4-6db6-417b-8515-5617f0acdc9b",artist:"Karla Ortiz"};
const mercado={pid:"909e62fa-4585-495e-812b-5df56af24610",crop:"909e62fa-4585-495e-812b-5df56af24610",artist:"Miguel Mercado"};
const c14={pid:"bbd9aba4-6db6-417b-8515-5617f0acdc9b"};

const deck=(id,cmd,extra={})=>({id,name:id,kind:"built",status:"draft",cmd,cards:{...Object.fromEntries(cmd.map(c=>[c,1])),swamp:12},
  pr:{},runs:[],visibility:"private",...extra});

(async()=>{
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const host=live?null:await serveHomeScreen(()=>process.cwd());
  const base=live||host.base;
  try{
    for(const width of [390,320]){
      const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(ctx,"Banner autosync QA",{decks:{
        legacy:deck("legacy",["ghoulcaller-gisa"],{cover:legacyCover}),
        plain:deck("plain",["ghoulcaller-gisa"]),
        partners:deck("partners",["ghoulcaller-gisa","gandalf-the-white"]),
      }});
      const page=await ctx.newPage();page.setDefaultTimeout(30000);
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      const state=()=>page.evaluate(()=>{
        const hero=document.querySelector(".decklist-commander-art img[data-deck-decoration]");
        const bar=document.querySelector("header.bar");
        const controls=[...bar.querySelectorAll(".bar-row a, .bar-row button")].filter(n=>n.getClientRects().length)
          .map(n=>{const r=n.getBoundingClientRect();return {label:n.getAttribute("aria-label"),left:r.left,right:r.right,w:r.width,h:r.height};});
        return {
          hero:hero?(hero.currentSrc||hero.src):"",
          frame:hero?.dataset.commanderFrame||"",
          credit:document.querySelector("#decklist-cover-rights [data-commander-rights]")?.textContent||"",
          cards:[...document.querySelectorAll("#listmain #sec-Commander [data-card]")].map(c=>[c.dataset.card,c.querySelector("img")?.getAttribute("src")||""]),
          coverButtons:document.querySelectorAll('[data-a="cover"],[data-a="covreset"],.cover-art-sheet,[aria-label="Commander artwork"],[aria-label="Choose deck artwork"]').length,
          controls,viewport:innerWidth,
          legacyCover:JSON.parse(localStorage.ec5).decks.legacy?.cover||null,
        };
      });
      const headerOk=(s,id)=>{
        assert.equal(s.coverButtons,0,id+" has no manual background picture control");
        assert.deepEqual(s.controls.map(c=>c.label),["Decks","Open menu"],id+" header controls");
        const menu=s.controls[1];
        assert(menu.w>=44&&menu.h>=44,id+" menu touch target "+JSON.stringify(menu));
        assert(menu.right<=s.viewport-4&&menu.right>=s.viewport-12,id+" menu sits at the right edge "+JSON.stringify(menu));
      };
      const heroIs=(s,want,id)=>{
        assert(s.hero.includes(want.crop),id+" hero follows commander printing: "+s.hero);
        assert(!s.hero.includes("ba149706"),id+" hero ignores the legacy custom cover");
        assert.equal(s.credit,"Art by "+want.artist,id+" artist credit follows commander printing");
      };

      // 1. Opening a deck with a legacy custom banner shows the commander printing art.
      await page.goto(base+"#/deck/legacy");
      await page.locator("#listmain #sec-Commander [data-card] img").first().waitFor();
      await page.waitForFunction(()=>document.querySelector("#decklist-cover-rights [data-commander-rights]"));
      let s=await state();
      headerOk(s,"legacy");heroIs(s,karla,"legacy");
      assert.deepEqual(s.legacyCover,legacyCover,"legacy cover data is left untouched in storage");
      if(width===390&&process.env.EVERCRAFT_AUTOSYNC_SHOTS)await page.screenshot({path:process.env.EVERCRAFT_AUTOSYNC_SHOTS+"/"+engine+"-390-legacy.png"});

      await page.goto(base+"#/deck/plain");
      await page.waitForFunction(()=>document.querySelector("#decklist-cover-rights [data-commander-rights]"));
      s=await state();headerOk(s,"plain");heroIs(s,karla,"plain");

      // 2. Changing the commander printing updates the commander card and hero immediately (before Save).
      await page.locator("#listmain #sec-Commander [data-card]").first().tap();
      await page.locator(".viewer").waitFor();
      const choose=async pid=>{
        await page.locator(".viewer").getByText("Change printing",{exact:true}).first().tap();
        const option=page.locator('.sheet [data-pid="'+pid+'"]');
        await option.waitFor();await option.tap();
        await page.getByRole("button",{name:"Use this printing"}).tap();
        await page.locator(".sheet").waitFor({state:"detached"});
      };
      await choose(mercado.pid);
      await page.waitForFunction(crop=>document.querySelector(".decklist-commander-art img[data-deck-decoration]")?.getAttribute("src")?.includes(crop),mercado.crop);
      s=await state();heroIs(s,mercado,"after printing change");
      assert(s.cards[0][1].includes(mercado.pid),"commander card shows the new printing: "+s.cards[0][1]);
      await page.keyboard.press("Escape");
      await page.locator(".viewer").waitFor({state:"detached"});
      s=await state();heroIs(s,mercado,"after closing viewer");
      headerOk(s,"after printing change");
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.plain.pr?.["ghoulcaller-gisa"]?.id||null),mercado.pid,
        "printing auto-saves immediately without a manual Save button");
      if(width===390&&process.env.EVERCRAFT_AUTOSYNC_SHOTS)await page.screenshot({path:process.env.EVERCRAFT_AUTOSYNC_SHOTS+"/"+engine+"-390-changed.png"});

      // Selecting the original printing restores the previous printing on the card and the hero.
      await page.locator("#listmain #sec-Commander [data-card]").first().tap();
      await page.locator(".viewer").waitFor();
      await choose(c14.pid);
      await page.waitForFunction(crop=>document.querySelector(".decklist-commander-art img[data-deck-decoration]")?.getAttribute("src")?.includes(crop),karla.crop);
      await page.keyboard.press("Escape");
      await page.locator(".viewer").waitFor({state:"detached"});
      s=await state();heroIs(s,karla,"after restoring original printing");
      assert(!s.cards[0][1].includes(mercado.pid),"commander card restored after printing change");

      // Decklist Change printing also updates the decklist commander art immediately.
      await page.goto(base+"#/list/plain");
      await page.locator(".decklist-commander-art img").first().waitFor();
      await page.locator("#sec-Commander .ec-card-quick-trigger").first().tap();
      await page.getByRole("button",{name:"Change printing or finish",exact:true}).tap();
      const option=page.locator('.sheet [data-pid="'+mercado.pid+'"]');
      await option.waitFor();await option.tap();
      await page.getByRole("button",{name:/Use this printing/}).tap();
      await page.waitForFunction(crop=>document.querySelector(".decklist-commander-art img")?.getAttribute("src")?.includes(crop),mercado.crop);
      await page.locator('#capnav a[href="#/list/plain"]').tap();
      await page.waitForFunction(()=>document.querySelector("#decklist-cover-rights [data-commander-rights]"));
      s=await state();heroIs(s,mercado,"overview after decklist printing change");

      // 3. Library tile ignores the legacy custom banner.
      await page.goto(base+"#/decks");
      const tile=page.locator("#dt-legacy");
      await tile.locator(".deck-tile-art img").first().waitFor();
      const tileSrc=await tile.locator(".deck-tile-art img").first().getAttribute("src");
      assert(!tileSrc.includes("ba149706"),"library tile ignores legacy custom cover: "+tileSrc);
      assert(!(await tile.locator(".dt-cr").textContent()).includes("Jason Chan"));

      // 4. Partner commanders still render both cards with the first commander's art.
      await page.goto(base+"#/deck/partners");
      await page.waitForFunction(()=>document.querySelector("#decklist-cover-rights [data-commander-rights]"));
      s=await state();headerOk(s,"partners");heroIs(s,karla,"partners");
      assert.deepEqual(s.cards.map(c=>c[0]),["ghoulcaller-gisa","gandalf-the-white"],"partner commander cards");
      assert(s.cards.every(c=>c[1]),"partner commander cards have artwork");

      assert.deepEqual(errors,[]);
      console.log(engine+" "+width+"px: no background picture button, legacy cover ignored, printing change/undo/decklist sync hero + credit, partners OK");
      await ctx.close();
    }
  }finally{await browser.close();await host?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
