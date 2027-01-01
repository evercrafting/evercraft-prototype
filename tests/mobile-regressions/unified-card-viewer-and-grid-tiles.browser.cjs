const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");

async function checkGridTileCaptions(page,label){
  const stats=await page.evaluate(()=>{
    const cards=[...document.querySelectorAll(".directory-grid .directory-card")].slice(0,12);
    return cards.map(card=>{
      const name=card.querySelector(".directory-card-name");
      const meta=card.querySelector(".directory-print-id");
      const price=card.querySelector(".directory-price");
      if(!name)return null;
      const cs=getComputedStyle(name);
      const nr=name.getBoundingClientRect();
      const mr=meta?meta.getBoundingClientRect():null;
      const pr=price?price.getBoundingClientRect():null;
      const lh=parseFloat(cs.lineHeight)||22;
      return {
        text:(name.textContent||"").trim(),
        title:name.getAttribute("title")||"",
        whiteSpace:cs.whiteSpace,
        textOverflow:cs.textOverflow,
        nameHeight:nr.height,
        lineHeight:lh,
        gapNameMeta:mr?mr.top-nr.bottom:0,
        gapMetaPrice:(mr&&pr)?pr.top-mr.bottom:0,
      };
    }).filter(Boolean);
  });
  assert(stats.length>0,label+": expected directory grid tiles");
  for(const s of stats){
    assert.equal(s.whiteSpace,"nowrap",label+": name must be single-line nowrap ("+s.text+")");
    assert.equal(s.textOverflow,"ellipsis",label+": name must use ellipsis ("+s.text+")");
    assert(s.title.length>0,label+": name must expose full title attribute ("+s.text+")");
    assert(s.nameHeight<=s.lineHeight*1.55,label+": name height must stay single-line ("+s.text+"="+s.nameHeight.toFixed(1)+" vs lh "+s.lineHeight.toFixed(1)+")");
    assert(s.gapNameMeta<=10,label+": no empty spacer between name and set/number line ("+s.text+" gap="+s.gapNameMeta.toFixed(1)+")");
    assert(s.gapMetaPrice<=10,label+": no empty spacer between set/number line and price ("+s.text+" gap="+s.gapMetaPrice.toFixed(1)+")");
  }
}

(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const server=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const specs=wk
    ?[{name:"iPhone 13",opts:{...devices["iPhone 13"],serviceWorkers:"block"}}]
    :[{name:"Pixel 7",opts:{...devices["Pixel 7"],serviceWorkers:"block"}},{name:"Desktop 1440",opts:{viewport:{width:1440,height:900},serviceWorkers:"block"}}];
  try{
    for(const spec of specs){
      const context=await browser.newContext(spec.opts);
      await useLocalLibrary(context,"Unified card viewer QA");
      // Mock Scryfall printing list & card search so tests are fast and deterministic offline/online
      await context.route("https://api.scryfall.com/**",async route=>{
        const url=route.request().url();
        if(url.includes("/cards/search")){
          const oidMatch=decodeURIComponent(url).match(/oracleid:([0-9a-f-]+)/i);
          const oid=oidMatch?oidMatch[1]:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
          const body=JSON.stringify({
            object:"list",
            has_more:false,
            data:[
              {
                id:"11111111-1111-4111-8111-111111111111",
                oracle_id:oid,games:["paper"],legalities:{commander:"legal"},color_identity:[],
                name:"Sol Ring",
                set:"cmm",
                set_name:"Commander Masters",
                collector_number:"410",
                lang:"en",
                finishes:["nonfoil","foil"],
                prices:{usd:"1.85",usd_foil:"3.20"},
                artist:"Mike Bierek",
                type_line:"Artifact",
                mana_cost:"{1}",
                scryfall_uri:"https://scryfall.com/card/cmm/410",
                image_uris:{
                  small:"https://cards.scryfall.io/small/front/e/c/ec0001.jpg",
                  normal:"https://cards.scryfall.io/normal/front/e/c/ec0001.jpg",
                  large:"https://cards.scryfall.io/large/front/e/c/ec0001.jpg",
                },
              },
              {
                id:"22222222-2222-4222-8222-222222222222",
                oracle_id:oid,games:["paper"],legalities:{commander:"legal"},color_identity:[],
                name:"Sol Ring",
                set:"sld",
                set_name:"Secret Lair Drop",
                collector_number:"999",
                lang:"en",
                finishes:["nonfoil","foil"],
                prices:{usd:"14.50",usd_foil:"22.00"},
                artist:"Rebecca Guay",
                type_line:"Artifact",
                mana_cost:"{1}",
                scryfall_uri:"https://scryfall.com/card/sld/999",
                frame_effects:["showcase"],
                image_uris:{
                  small:"https://cards.scryfall.io/small/front/e/c/ec0002.jpg",
                  normal:"https://cards.scryfall.io/normal/front/e/c/ec0002.jpg",
                  large:"https://cards.scryfall.io/large/front/e/c/ec0002.jpg",
                },
              },
            ],
          });
          return route.fulfill({status:200,contentType:"application/json",body});
        }
        return route.continue();
      });

      const page=await context.newPage();
      const errors=[];
      page.setDefaultTimeout(20000);
      page.on("pageerror",e=>errors.push(e.message));

      // 1. Card Directory: single-line ellipsis tiles + unified viewer + Change printing + compact square + button beside cart
      // Freeze the fixture date so the bundled release window never ages into a different cohort.
      await page.clock.setFixedTime(new Date("2026-12-31T18:00:00Z"));
      await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".directory-grid .directory-card");
      await checkGridTileCaptions(page,spec.name+" Card Directory");

      // The default shelf can legitimately fall back to future cards. Exercise the
      // positive price and quick-add contract on an explicitly released card.
      await page.locator("#cq").fill("Sol Ring");
      const released=page.locator('.directory-grid .directory-card[data-cxpick="sol-ring"]').first();
      await released.waitFor({state:"visible"});
      await released.click();
      await page.waitForSelector(".viewer.decklist-card-viewer.browse-card-viewer #vinfo");
      assert.match(await page.locator(".viewer #vname").textContent(),/Sol Ring/,spec.name+": released fixture identity");
      const dirState=await page.evaluate(()=>{
        const viewer=document.querySelector(".viewer.decklist-card-viewer.browse-card-viewer");
        const oldSheet=document.querySelector(".cdsheet");
        const inlineStrip=document.querySelector("#cdstrip,#cdfins");
        const bigAdd=document.querySelector(".browse-card-quick-add,.synergy-quick-add,.discovery-add");
        const cart=viewer.querySelector("#vtcg");
        const plus=viewer.querySelector(".ec-add-to-deck-icon[data-a='cdtargets']");
        const printBtn=viewer.querySelector("#vprintbtn");
        const qty=viewer.querySelector(".card-panel-quantity");
        const vh=window.innerHeight;
        const pr=plus?plus.getBoundingClientRect():null;
        const cr=cart?cart.getBoundingClientRect():null;
        return {
          hasViewer:!!viewer,
          hasOldSheet:!!oldSheet,
          hasInlineStrip:!!inlineStrip,
          hasBigAdd:!!bigAdd,
          hasPrintBtn:!!printBtn,
          qtyText:(qty?.textContent||"").trim(),
          plusRect:pr?{x:pr.x,y:pr.y,w:pr.width,h:pr.height,bottom:pr.bottom}:null,
          cartRect:cr?{x:cr.x,y:cr.y,w:cr.width,h:cr.height,right:cr.right}:null,
          vh,
        };
      });
      assert.equal(dirState.hasViewer,true,spec.name+": Directory must mount unified .viewer.decklist-card-viewer");
      assert.equal(dirState.hasOldSheet,false,spec.name+": Directory must NOT mount legacy .cdsheet");
      assert.equal(dirState.hasInlineStrip,false,spec.name+": Directory viewer must NOT render inline #cdstrip/#cdfins");
      assert.equal(dirState.hasBigAdd,false,spec.name+": Directory viewer must NOT render legacy big white Add to deck button");
      assert.equal(dirState.hasPrintBtn,true,spec.name+": Directory viewer must have Change printing row");
      assert.equal(dirState.qtyText,"",spec.name+": Browse viewer must NOT claim 'In your deck'");
      assert(dirState.plusRect&&dirState.cartRect,spec.name+": Compact square + button and cart button must exist in price row");
      assert(Math.abs(dirState.plusRect.y-dirState.cartRect.y)<=4,spec.name+": + button must sit beside cart on same row");
      assert(dirState.plusRect.w>=42&&dirState.plusRect.h>=42,spec.name+": + button must meet 44px touch target");
      assert(dirState.plusRect.bottom<=dirState.vh+2,spec.name+": + button must be visible without scrolling ("+dirState.plusRect.bottom+" <= "+dirState.vh+")");

      // Open three-dot action sheet and confirm NO .ec-card-quick-facts footer
      await page.locator(".viewer [data-a='card-quick-open']").click();
      await page.waitForSelector(".deck-card-actions");
      const quickFactsCount=await page.locator(".deck-card-actions .ec-card-quick-facts").count();
      assert.equal(quickFactsCount,0,spec.name+": three-dot action sheet must have NO .ec-card-quick-facts footer");
      await page.locator(".deck-card-actions [data-a='closesheet']").click();
      await page.waitForFunction(()=>!document.querySelector(".deck-card-actions"));

      // Open "Change printing" -> Qi() picker sheet
      await page.locator("#vprintbtn").click();
      await page.waitForSelector(".exact-printing-picker #pkgrid button[data-pid]");
      await page.locator(".exact-printing-picker #pkgrid button[data-pid]").nth(1).click();
      await page.locator("#pkuse").click();
      await page.waitForFunction(()=>!document.querySelector(".exact-printing-picker"));
      const afterPrint=await page.locator("#vprint").textContent();
      assert(afterPrint&&(afterPrint.includes("SLD")||afterPrint.includes("CMM")),spec.name+": picking printing must update Change printing row (got: "+afterPrint+")");

      // Close browse viewer
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer"));

      // Verify the complementary release guard on the actual bundled future tile.
      await page.locator("#cq").fill("");
      await page.locator("[role=tab]",{hasText:"Upcoming"}).first().click();
      const upcoming=page.locator('.directory-grid .directory-card[data-cxpick="the-noble-serpent"]').first();
      await upcoming.waitFor({state:"visible"});
      await upcoming.click();
      await page.waitForSelector(".viewer.decklist-card-viewer.browse-card-viewer #vinfo");
      assert.match(await page.locator(".viewer #vname").textContent(),/The Noble Serpent/,spec.name+": upcoming fixture identity");
      assert.equal(await page.locator(".viewer .ec-add-to-deck-icon[data-a='cdtargets']").count(),0,spec.name+": unreleased card must not offer Add to deck");
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer"));

      // 2. Home Commander Discovery & New Releases: unified viewer without inline printings + single-line grid tiles
      await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".home-commander-grid [data-a='commander-discover-detail']");
      await page.locator(".home-commander-grid [data-a='commander-discover-detail']").first().click();
      await page.waitForSelector(".viewer.decklist-card-viewer.browse-card-viewer #vprintbtn");
      assert.equal(await page.locator("#cdstrip,#cdfins,.cdsheet").count(),0,spec.name+": Home Commander Discovery must have no inline printings or .cdsheet");
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer"));

      await page.goto(server.base+"#/new/previews",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".directory-grid .directory-card");
      await checkGridTileCaptions(page,spec.name+" New Releases");

      // 3. Deck Editor (#/list/<id>): untouched viewer, three-dot menu has no footer, AND test smart swap + Undo
      await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".home-page");
      const deckId=await page.evaluate(()=>{
        const raw=localStorage.getItem("ec_decks_v1")||localStorage.getItem("evercraft_decks_v1");
        if(raw){
          try{const d=JSON.parse(raw);const ids=Object.keys(d.decks||{});if(ids.length)return ids[0];}catch{}
        }
        return null;
      });
      if(deckId){
        await page.goto(server.base+"#/list/"+encodeURIComponent(deckId),{waitUntil:"domcontentloaded"});
        await page.waitForSelector("#decklist-results .gc .open");
        await page.locator("#decklist-results .gc .open").first().click();
        await page.waitForSelector(".viewer.decklist-card-viewer #vinfo");
        await page.locator(".viewer [data-a='card-quick-open']").click();
        await page.waitForSelector(".deck-card-actions");
        assert.equal(await page.locator(".deck-card-actions .ec-card-quick-facts").count(),0,spec.name+": Deck Edit three-dot sheet must have NO footer");
        await page.locator(".deck-card-actions [data-a='closesheet']").click();
        await page.waitForFunction(()=>!document.querySelector(".deck-card-actions"));
        await page.locator(".viewer .v-close").click();
        await page.waitForFunction(()=>!document.querySelector(".viewer"));

        // 4. Synergy viewer: NO "Why It Fits" or interaction explanation blocks, compact + beside cart
        await page.goto(server.base+"#/synergy/"+encodeURIComponent(deckId),{waitUntil:"domcontentloaded"});
        const synCard=page.locator("main.synergy-screen [data-card]").first();
        if(await synCard.count()){
          await synCard.waitFor({state:"visible",timeout:12000}).catch(()=>{});
          if(await synCard.isVisible()){
            await synCard.click();
            await page.waitForSelector(".viewer.decklist-card-viewer #vinfo");
            const synText=await page.locator("#vinfo").textContent();
            assert(!/Why It Fits|Potential interactions/.test(synText||""),spec.name+": Synergy viewer must NOT render Why It Fits or Potential interactions");
            assert.equal(await page.locator(".viewer .synergy-quick-add").count(),0,spec.name+": Synergy viewer must NOT render large white synergy-quick-add button");
            await page.locator(".viewer .v-close").click();
            await page.waitForFunction(()=>!document.querySelector(".viewer"));
          }
        }
      }

      // 5. Smart Swap + Undo: card already in deck with different printing swaps printing without duplicating, and Undo restores previous printing
      await page.evaluate(()=>{
        const raw=JSON.parse(localStorage.getItem("ec5")||'{"decks":{},"cardDB":{}}');
        const id="qa-swap-deck";
        raw.cardDB=raw.cardDB||{};
        raw.cardDB["sol-ring"]={s:"sol-ring",n:"Sol Ring",oid:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",legal:"legal",ci:[],tl:"Artifact",mc:"{1}",set:"CMM",cn:"410",sid:"11111111-1111-4111-8111-111111111111",fin:["nonfoil","foil"]};
        raw.decks=raw.decks||{};
        raw.decks[id]={id,name:"QA Swap Target",status:"draft",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,"sol-ring":1},pr:{"sol-ring":{id:"11111111-1111-4111-8111-111111111111",set:"cmm",set_name:"Commander Masters",cn:"410",finish:"nonfoil"}},protect:{},edited:Date.now()};
        localStorage.setItem("ec5",JSON.stringify(raw));
      });
      await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
      await page.reload({waitUntil:"domcontentloaded"});
      await page.waitForSelector("#cq");
      await page.locator("#cq").fill("Sol Ring");
      const solTile=page.locator('[data-cxpick="sol-ring"]').first();
      await solTile.waitFor({state:"visible"});
      await solTile.click();
      await page.waitForSelector(".viewer.browse-card-viewer #vprintbtn");
      await page.locator("#vprintbtn").click();
      await page.waitForSelector(".exact-printing-picker #pkgrid button[data-pid='22222222-2222-4222-8222-222222222222']");
      await page.locator(".exact-printing-picker #pkgrid button[data-pid='22222222-2222-4222-8222-222222222222']").click();
      await page.locator("#pkuse").click();
      await page.waitForFunction(()=>!document.querySelector(".exact-printing-picker"));
      await page.locator(".viewer.browse-card-viewer .ec-add-to-deck-icon[data-a='cdtargets']").click();
      const picker=page.locator("dialog.discovery-deck-selector");
      await picker.waitFor({state:"visible"});
      const swapRow=picker.getByRole("button",{name:/QA Swap Target/});
      await swapRow.waitFor({state:"visible"});
      assert.match(await swapRow.innerText(),/In deck · Updates to this art/,spec.name+": picker row must indicate art swap");
      await swapRow.click();
      await picker.waitFor({state:"detached",timeout:15000});
      const swapToast=page.locator("body>.ec-notice[data-discovery-add]");
      await swapToast.waitFor({state:"visible"});
      assert.match(await swapToast.innerText(),/Updated to new art/,spec.name+": swap toast must say Updated to new art");
      const afterSwap=await page.evaluate(()=>{
        const d=JSON.parse(localStorage.getItem("ec5")).decks["qa-swap-deck"];
        return {qty:d.cards["sol-ring"],keys:Object.keys(d.cards).length,prId:d.pr["sol-ring"]?.id};
      });
      assert.deepEqual(afterSwap,{qty:1,keys:2,prId:"22222222-2222-4222-8222-222222222222"},spec.name+": swap must update printing with zero duplicates");
      await swapToast.getByRole("button",{name:"Undo"}).click();
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem("ec5")).decks["qa-swap-deck"].pr["sol-ring"]?.id==="11111111-1111-4111-8111-111111111111");
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer"));

      assert.deepEqual(errors,[],spec.name+": zero page errors expected, got: "+errors.join("; "));
      await context.close();
      console.log("PASS:",spec.name);
    }
  }finally{
    await browser.close();
    await server.close();
  }
})();
