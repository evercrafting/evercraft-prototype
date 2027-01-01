const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const {visitTestRoute}=require("./same-document-route.cjs");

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

module.exports=async function runUnifiedCardViewerCases(part){
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const server=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const specs=wk
    ?[{name:"iPhone 13",opts:{...devices["iPhone 13"],serviceWorkers:"block"}}]
    :[{name:"Pixel 7",opts:{...devices["Pixel 7"],serviceWorkers:"block"}},{name:"Desktop 1440",opts:{viewport:{width:1440,height:900},serviceWorkers:"block"}}];
  try{
    // Chromium mobile and desktop journeys use independent browser contexts.
    // Keep all checks while reducing the time this journey needs within its shard.
    async function runDevice(spec){
      const context=await browser.newContext(spec.opts);
      await useLocalLibrary(context,"Unified card viewer QA");
      // Mock Scryfall printing list & card search so tests are fast and deterministic offline/online
      const cmdFixture=await commanderBrowserFixture();
      const artPath=path.resolve(__dirname,"../../img/sol-ring-lg.webp");
      await context.route("**/*",route=>{
        const url=route.request().url(),payload=cmdFixture.routes.get(url);
        const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept,content-type,cache-control,pragma"};
        if(route.request().method()==="OPTIONS"&&(url.startsWith("https://api.github.com/")||url.startsWith("https://raw.githubusercontent.com/")||payload))return route.fulfill({status:204,headers});
        if(payload)return route.fulfill({body:payload,contentType:url.endsWith("/index.html")||url.endsWith(".html")?"text/html":"application/json",headers});
        if(url.startsWith("https://api.github.com/"))return route.fulfill({status:404,contentType:"application/json",headers,body:"{}"});
        if(url.startsWith("https://cards.scryfall.io/"))return route.fulfill({path:artPath,contentType:"image/webp",headers});
        return route.fallback();
      });
      // Scryfall is a public credential-free API. Mirror its wildcard CORS
      // contract for the offline fixture, including WebKit preflight/navigation
      // contexts; do not depend on a particular ephemeral loopback origin.
      await context.route("https://api.scryfall.com/**",async route=>{
        const request=route.request(),url=request.url();
        const corsHeaders={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":request.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma","access-control-max-age":"0","cache-control":"no-store"};
        if(request.method()==="OPTIONS")return route.fulfill({status:204,headers:corsHeaders});
        if(url.includes("/cards/collection"))return route.fulfill({status:200,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"list",data:[],not_found:[]})});
        if(url.includes("/cards/search")){
          const decoded=decodeURIComponent(url);
          const oidMatch=decoded.match(/oracleid:([0-9a-f-]+)/i);
          if(!oidMatch&&/noble[+ ]serpent/i.test(decoded)){
            return route.fulfill({status:200,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"list",has_more:false,data:[{id:"a1510c0a-30d8-48b3-857f-6214f5e0efaf",oracle_id:"71112e61-a9af-47a9-9798-5bace5b2886c",games:["paper"],legalities:{commander:"legal"},color_identity:["B","G","U"],name:"The Noble Serpent",set:"nau",set_name:"Nau",collector_number:"1",lang:"en",released_at:"2027-02-05",finishes:["nonfoil"],prices:{usd:null},artist:"QA Artist",type_line:"Legendary Creature — Serpent Noble",mana_cost:"{5}{B}{G}{U}",scryfall_uri:"https://scryfall.com/card/nau/1",image_uris:{small:"https://cards.scryfall.io/small/front/a/1/a1510c0a.jpg",normal:"https://cards.scryfall.io/normal/front/a/1/a1510c0a.jpg",large:"https://cards.scryfall.io/large/front/a/1/a1510c0a.jpg"}}]})});
          }
          if(!oidMatch&&!/sol[+ ]ring/i.test(decoded))return route.fulfill({status:404,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"error",code:"not_found",status:404})});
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
          return route.fulfill({status:200,contentType:"application/json",headers:corsHeaders,body});
        }
        return route.fulfill({status:404,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"error",code:"not_found",status:404})});
      });

      // Observe external lookups, including response-body reads, without changing
      // the app's promises or hiding any page error.
      await context.addInitScript(()=>{
        if(window!==window.top)return;
        // Use a counter because this test fixes the browser clock for release-day checks.
        const state={pending:0,activity:0};
        window.__viewerExternalRequests=state;
        const begin=()=>{state.pending++;state.activity++;};
        const end=()=>{state.pending--;state.activity++;};
        const observe=promise=>{
          begin();
          promise.then(end,end);
          return promise;
        };
        const external=new WeakSet();
        const nativeFetch=window.fetch;
        window.fetch=function(input,...rest){
          const promise=nativeFetch.call(this,input,...rest);
          let cross=false;
          try{cross=new URL(input?.url||input,location.href).origin!==location.origin;}catch{}
          if(!cross)return promise;
          promise.then(response=>external.add(response),()=>{});
          return observe(promise);
        };
        for(const method of ["json","text"]){
          const native=Response.prototype[method];
          Response.prototype[method]=function(...args){
            const promise=native.apply(this,args);
            return external.has(this)?observe(promise):promise;
          };
        }
      });
      const page=await context.newPage();
      // Intentional reloads still verify persistence. Let background lookups,
      // including Scryfall's 500 ms pacing queue, finish before replacing the
      // document: WebKit reports a cross-origin request torn down mid-flight.
      async function reloadSettled(){
        const deadline=Date.now()+15000;
        let quietSince=Date.now(),previous;
        for(;;){
          const state=await page.evaluate(()=>window.__viewerExternalRequests);
          if(state?.pending||state?.activity!==previous){quietSince=Date.now();previous=state?.activity;}
          else if(Date.now()-quietSince>=650)break;
          if(Date.now()>=deadline)throw new Error("External requests did not settle before reload: "+
            JSON.stringify(state));
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        return page.reload({waitUntil:"domcontentloaded"});
      }
      const errors=[];
      page.setDefaultTimeout(20000);
      page.on("pageerror",e=>errors.push(e.message));
      // Serve the optional analysis-contribution endpoint locally so opening Synergy stays deterministic offline.
      await context.route("**/functions/v1/analysis-contributions*",route=>route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"{}"}));

      if(part==="journey"){
      // 1. Card Directory: single-line ellipsis tiles + unified viewer + Change printing + compact square + button beside cart
      await visitTestRoute(page,server.base+"#/cards",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".directory-grid .directory-card");
      await checkGridTileCaptions(page,spec.name+" Card Directory");

      await page.locator("#cq").fill("Sol Ring");
      await page.locator('.directory-grid .directory-card[data-cxpick="sol-ring"]').first().waitFor();
      await page.locator('.directory-grid .directory-card[data-cxpick="sol-ring"]').first().click();
      await page.waitForSelector(".viewer.decklist-card-viewer.browse-card-viewer #vinfo");
      const dirState=await page.evaluate(()=>{
        const viewer=document.querySelector(".viewer.decklist-card-viewer.browse-card-viewer");
        const oldSheet=document.querySelector(".cdsheet");
        const inlineStrip=document.querySelector("#cdstrip,#cdfins");
        const bigAdd=document.querySelector(".browse-card-quick-add,.synergy-quick-add,.discovery-add");
        const cart=viewer.querySelector("#vtcg");
        const plus=viewer.querySelector(".card-panel-identity .v-h .ec-add-to-deck-icon[data-a='cdtargets']")||viewer.querySelector(".ec-add-to-deck-icon[data-a='cdtargets']");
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
          plusInHeader:!!plus?.closest(".card-panel-identity .v-h"),
          marketPlus:viewer.querySelectorAll(".card-panel-market .ec-add-to-deck-icon").length,
          dots:viewer.querySelectorAll("[data-a='card-quick-open']").length,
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
      assert(dirState.plusRect&&dirState.cartRect,spec.name+": Header + button and cart button must exist");
      assert(dirState.plusInHeader,spec.name+": + button must sit in the panel header beside the card name");
      assert.equal(dirState.marketPlus,0,spec.name+": price row must not contain a + button");
      assert.equal(dirState.dots,0,spec.name+": non-deck viewers must not render the … button");
      assert(dirState.plusRect.w>=42&&dirState.plusRect.h>=42,spec.name+": + button must meet 44px touch target");
      assert(dirState.plusRect.bottom<=dirState.vh+2,spec.name+": + button must be visible without scrolling ("+dirState.plusRect.bottom+" <= "+dirState.vh+")");
      assert.equal(await page.locator(".viewer [data-a='card-quick-open']").count(),0,spec.name+": Directory viewer must have no … button");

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

      // 2. Home Commander Discovery & New Releases: unified viewer without inline printings + single-line grid tiles
      await visitTestRoute(page,server.base+"#/home",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".home-commander-grid [data-a='commander-discover-detail']");
      await page.locator(".home-commander-grid [data-a='commander-discover-detail']").first().click();
      await page.waitForSelector(".viewer.decklist-card-viewer.browse-card-viewer #vprintbtn");
      assert.equal(await page.locator("#cdstrip,#cdfins,.cdsheet").count(),0,spec.name+": Home Commander Discovery must have no inline printings or .cdsheet");
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer"));

      await visitTestRoute(page,server.base+"#/new/previews",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".directory-grid .directory-card");
      await checkGridTileCaptions(page,spec.name+" New Releases");

      // 3. Deck Editor (#/list/<id>): untouched viewer, three-dot menu has no footer, AND test smart swap + Undo
      await visitTestRoute(page,server.base+"#/home",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".home-page");
      const deckId=await page.evaluate(()=>{
        const raw=localStorage.getItem("ec_decks_v1")||localStorage.getItem("evercraft_decks_v1");
        if(raw){
          try{const d=JSON.parse(raw);const ids=Object.keys(d.decks||{});if(ids.length)return ids[0];}catch{}
        }
        return null;
      });
      if(deckId){
        await visitTestRoute(page,server.base+"#/list/"+encodeURIComponent(deckId),{waitUntil:"domcontentloaded"});
        await page.waitForSelector("#decklist-results .gc .open");
        await page.waitForFunction(()=>{const b=document.querySelector("#decklist-results .gc .open");return !!b&&b.isConnected&&b.getBoundingClientRect().width>0;});
        await page.evaluate(()=>{const b=document.querySelector("#decklist-results .gc .open");if(b)b.click();});
        await page.waitForSelector(".viewer.decklist-card-viewer #vinfo");
        await page.locator(".viewer [data-a='card-quick-open']").click();
        await page.waitForSelector(".deck-card-actions");
        assert.equal(await page.locator(".deck-card-actions .ec-card-quick-facts").count(),0,spec.name+": Deck Edit three-dot sheet must have NO footer");
        await page.locator(".deck-card-actions [data-a='closesheet']").click();
        await page.waitForFunction(()=>!document.querySelector(".deck-card-actions"));
        await page.locator(".viewer .v-close").click();
        await page.waitForFunction(()=>!document.querySelector(".viewer"));

        // 4. Synergy viewer: NO "Why It Fits" or interaction explanation blocks, compact + beside cart
        await visitTestRoute(page,server.base+"#/synergy/"+encodeURIComponent(deckId),{waitUntil:"domcontentloaded"});
        const synCard=page.locator("main.synergy-screen [data-card]").first();
        if(await synCard.count()){
          await synCard.waitFor({state:"visible",timeout:12000}).catch(()=>{});
          if(await synCard.isVisible()){
            await synCard.click();
            await page.waitForSelector(".viewer.decklist-card-viewer #vinfo");
            const synText=await page.locator("#vinfo").textContent();
            assert(!/Why It Fits|Potential interactions/.test(synText||""),spec.name+": Synergy viewer must NOT render Why It Fits or Potential interactions");
            assert.equal(await page.locator(".viewer .synergy-quick-add:not(.ec-viewer-header-add)").count(),0,spec.name+": Synergy viewer must NOT render large white synergy-quick-add button");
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
      await reloadSettled();
      await page.evaluate(()=>{location.hash="#/cards";});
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

      // 6. Follow-ups: Synergy viewer renders the same Change printing row, and the + button
      // stays above the fold on iPhone 13 and small iPhones (Commander Discovery, Directory, Synergy).
      const deckSnapshot=()=>page.evaluate(()=>{const d=JSON.parse(localStorage.getItem("ec5")).decks.gisa;return JSON.stringify([d.cards,d.pr||{}]);});
      const plusBottom=()=>page.evaluate(()=>{const plus=document.querySelector(".viewer .ec-add-to-deck-icon");return plus?plus.getBoundingClientRect().bottom:null;});
      const openSynergyViewer=async()=>{
        await visitTestRoute(page,server.base+"#/synergy/gisa",{waitUntil:"domcontentloaded"});
        const analyze=page.getByRole("button",{name:"Analyze deck",exact:true});
        if(await analyze.isVisible().catch(()=>false))await analyze.click({timeout:20000});
        else await analyze.waitFor({state:"visible",timeout:4000}).then(()=>analyze.click()).catch(()=>{});
        const tiles=page.locator("main.synergy-screen .synergy-results [data-synergy-name]");
        await tiles.first().waitFor({timeout:60000});
        await tiles.first().click();
        await page.waitForSelector(".viewer.synergy-card-viewer #vinfo");
        await page.waitForFunction(()=>{const v=document.querySelector(".viewer.synergy-card-viewer");return !!v?.querySelector("#vprintbtn")&&!!v.querySelector(".card-panel-name")&&!!v.querySelector("#vtcg");});
      };
      // Synergy has two genuine viewer routes: a standalone same-hash
      // history entry and a card-specific URL. Both close asynchronously.
      // Capture the actual mode and wait for the original route before the
      // next layout journey, without requiring a standalone-only attribute.
      const closeSynergyViewer=async()=>{
        const entry=await page.locator(".viewer.synergy-card-viewer").evaluate(viewer=>({
          token:viewer.dataset.synergyStandalone||null,
          route:location.hash,
          historyToken:history.state?.evercraftSynergyViewer||null
        }));
        assert(entry.token?entry.historyToken===entry.token&&entry.route==="#/synergy/gisa":entry.route.startsWith("#/synergy/gisa/c/"),spec.name+": Synergy viewer owns its history entry or card route: "+JSON.stringify(entry));
        await page.locator(".viewer .v-close").click();
        await page.waitForFunction(({token})=>!document.querySelector(".viewer")&&location.hash==="#/synergy/gisa"&&(!token||history.state?.evercraftSynergyViewer!==token),entry);
      };
      await openSynergyViewer();
      const synPrint=await page.evaluate(()=>{
        const v=document.querySelector(".viewer.synergy-card-viewer");
        const btn=v.querySelector("#vprintbtn");
        return {hasBtn:!!btn,label:(btn?.querySelector("b")?.textContent||"").trim(),selectedText:/Selected printing:/.test(v.querySelector(".card-panel-printing")?.textContent||"")};
      });
      assert.equal(synPrint.hasBtn,true,spec.name+": Synergy viewer must render the Change printing row (#vprintbtn)");
      assert.equal(synPrint.label,"Change printing",spec.name+": Synergy printing row must be the shared Change printing row");
      assert.equal(synPrint.selectedText,false,spec.name+": Synergy viewer must not show the old Selected printing text");
      const deckBefore=await deckSnapshot();
      const synPrintBefore=(await page.locator("#vprint").textContent()).trim();
      await page.locator(".viewer.synergy-card-viewer #vprintbtn").click();
      await page.waitForSelector(".exact-printing-picker #pkgrid button[data-pid]",{timeout:20000});
      assert.equal((await page.locator("#pkuse").textContent()).trim(),"Use this printing",spec.name+": Synergy printing picker must preview, not add");
      const options=page.locator(".exact-printing-picker #pkgrid button[data-pid]");
      const optionCount=await options.count();
      let picked=false;
      for(let i=0;i<optionCount&&!picked;i++){
        const cls=(await options.nth(i).getAttribute("class"))||"";
        if(!cls.split(/\s+/).includes("on")){await options.nth(i).click();picked=true;}
      }
      assert(picked,spec.name+": Synergy printing picker must offer another printing");
      await page.locator("#pkuse").click();
      await page.waitForFunction(()=>!document.querySelector(".exact-printing-picker"));
      await page.waitForFunction(before=>(document.querySelector("#vprint")?.textContent||"").trim()!==before,synPrintBefore);
      const synPrintAfter=(await page.locator("#vprint").textContent()).trim();
      assert.notEqual(synPrintAfter,synPrintBefore,spec.name+": choosing a printing must update the Synergy Change printing row");
      assert.equal(await deckSnapshot(),deckBefore,spec.name+": previewing a Synergy printing must not change the deck");
      await closeSynergyViewer();

      const foldSizes=wk?[[390,664],[320,568]]:[[360,640]];
      const originalViewport=page.viewportSize();
      for(const [w,h] of foldSizes){
        await page.setViewportSize({width:w,height:h});
        const tag=spec.name+" "+w+"x"+h;
        await visitTestRoute(page,server.base+"#/home",{waitUntil:"domcontentloaded"});
        await page.waitForSelector(".home-commander-grid [data-a='commander-discover-detail']");
        const commanders=page.locator(".home-commander-grid [data-a='commander-discover-detail']");
        const commanderCount=Math.min(await commanders.count(),3);
        for(let i=0;i<commanderCount;i++){
          await commanders.nth(i).click();
          await page.waitForSelector(".viewer.browse-card-viewer #vinfo");
          await page.waitForFunction(()=>{const p=document.querySelector(".viewer .ec-add-to-deck-icon");return !!p&&p.getBoundingClientRect().height>0;});
          const bottom=await plusBottom();
          const vh=await page.evaluate(()=>innerHeight);
          assert(bottom!==null&&bottom<=vh+0.5,tag+": Commander Discovery + button must be visible without scrolling ("+bottom+" <= "+vh+")");
          const single=await page.evaluate(()=>{const n=document.querySelector(".viewer .card-panel-name");return n?getComputedStyle(n).whiteSpace:"";});
          assert.equal(single,"nowrap",tag+": viewer card name outside Deck Edit stays on one line");
          await page.locator(".viewer .v-close").click();
          await page.waitForFunction(()=>!document.querySelector(".viewer"));
        }
        await visitTestRoute(page,server.base+"#/cards",{waitUntil:"domcontentloaded"});
        await page.waitForSelector(".directory-grid .directory-card");
        await page.locator(".directory-grid .directory-card").first().click();
        await page.waitForSelector(".viewer.browse-card-viewer #vinfo");
        await page.waitForFunction(()=>{const p=document.querySelector(".viewer .ec-add-to-deck-icon");return !!p&&p.getBoundingClientRect().height>0;});
        const dirBottom=await plusBottom();
        const dirVh=await page.evaluate(()=>innerHeight);
        assert(dirBottom!==null&&dirBottom<=dirVh+0.5,tag+": Directory + button must be visible without scrolling ("+dirBottom+" <= "+dirVh+")");
        await page.locator(".viewer .v-close").click();
        await page.waitForFunction(()=>!document.querySelector(".viewer"));

        await openSynergyViewer();
        const synBottom=await plusBottom();
        const synVh=await page.evaluate(()=>innerHeight);
        assert(synBottom!==null&&synBottom<=synVh+0.5,tag+": Synergy + button must be visible without scrolling ("+synBottom+" <= "+synVh+")");
        await closeSynergyViewer();

        // Deck Edit uses the same shared single-line header layout with … aligned to name first line and cart right edge.
        await visitTestRoute(page,server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
        // The first generic deck tile may be inside a collapsed/hidden group
        // while the named seeded card is actionable. Use the same deterministic
        // Gisa fixture exercised by the follow-up drag/singleton cases.
        await page.waitForFunction(()=>location.hash.startsWith("#/list/gisa"));
        const foldDeckCard=page.locator("#decklist-results #g-champion-of-the-perished > .open");
        try{
          await foldDeckCard.click({timeout:20000});
        }catch(error){
          const detail=await page.evaluate(()=>{
            const row=document.querySelector("#g-champion-of-the-perished"),b=row?.querySelector(".open");
            const rect=b?.getBoundingClientRect(),first=document.querySelector("#decklist-results .gc .open");
            return {hash:location.hash,layout:document.querySelector("#listmain")?.dataset.decklistLayout,
              row:!!row,button:!!b,rect:rect?{w:rect.width,h:rect.height}:null,
              firstRect:first?{w:first.getBoundingClientRect().width,h:first.getBoundingClientRect().height}:null,
              visibility:b?getComputedStyle(b).visibility:null};
          });
          console.log("FOLD_DECK_FIXTURE",JSON.stringify(detail));
          throw error;
        }
        await page.waitForSelector(".viewer.decklist-card-viewer #vinfo");
        assert.equal((await page.locator(".viewer .card-panel-name").textContent()).trim(),"Champion of the Perished",tag+": named fold fixture must open the exact card");
        const deckHdr=await page.evaluate(()=>{
          const v=document.querySelector(".viewer:not(.browse-card-viewer):not(.synergy-card-viewer)");
          const n=v?.querySelector(".card-panel-name");
          const ctrl=v?.querySelector(".v-h > button");
          const cart=v?.querySelector("#vtcg");
          if(!n||!ctrl||!cart)return null;
          const range=document.createRange();range.selectNodeContents(n.firstChild||n);
          const l1=range.getClientRects()[0]||n.getBoundingClientRect();
          const cr=ctrl.getBoundingClientRect(),tr=cart.getBoundingClientRect();
          return {
            ws:getComputedStyle(n).whiteSpace,
            dy:Math.abs((cr.top+cr.height/2)-(l1.top+l1.height/2)),
            dr:Math.abs(cr.right-tr.right),
          };
        });
        assert(deckHdr,tag+": Deck Edit header elements must exist");
        assert.equal(deckHdr.ws,"nowrap",tag+": Deck Edit viewer name uses shared single-line ellipsis header");
        assert(deckHdr.dy<=1.2,tag+": Deck Edit … center-y must match name first-line center within 1px (dy="+deckHdr.dy.toFixed(2)+")");
        assert(deckHdr.dr<=1.0,tag+": Deck Edit … right edge must align with cart right edge within 1px (dr="+deckHdr.dr.toFixed(2)+")");
        await page.locator(".viewer .v-close").click();
        // Closing a deck viewer removes it before asynchronous history returns to the deck.
        await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");
      }
      if(originalViewport)await page.setViewportSize(originalViewport);


      }
      if(part==="followups"){
      // Sections 1-6 leave the Directory search on "Sol Ring"; start this half from that same state.
      await visitTestRoute(page,server.base+"#/cards",{waitUntil:"domcontentloaded"});
      await page.waitForSelector("#cq");
      await page.locator("#cq").fill("Sol Ring");
      await page.locator('.directory-grid .directory-card[data-cxpick="sol-ring"]').first().waitFor();
      // 7. Plain prices, header + placement, and unreleased cards before/after the local release date.
      const plainPrice=/^\$\d[\d,]*\.\d{2}$/;
      const bannedPriceText=/≈|\best\.|No price|Price unavailable|No USD price|No EUR price|other printing|Cardmarket|Official source|Upcoming release/i;
      const tilePrices=async(label)=>{
        // Prices are settled once no tile still says "Checking".
        await page.waitForFunction(()=>{const p=[...document.querySelectorAll(".directory-grid .directory-card .directory-price")];return !!document.querySelector(".directory-grid .directory-card")&&p.every(e=>!/Checking/.test(e.textContent||""));});
        const texts=await page.evaluate(()=>[...document.querySelectorAll(".directory-grid .directory-card .directory-price")].map(e=>(e.innerText||"").trim()).filter(Boolean));
        for(const t of texts)assert.match(t,plainPrice,label+": tile price must be a plain dollar amount, got "+JSON.stringify(t));
        return texts.length;
      };
      const viewerAudit=()=>page.evaluate(()=>{
        const v=document.querySelector(".viewer");
        const panel=v.querySelector(".card-detail-panel");
        const visible=e=>{const r=e.getBoundingClientRect();return !e.hidden&&r.height>0&&getComputedStyle(e).display!=="none"&&getComputedStyle(e).visibility!=="hidden";};
        const market=v.querySelector(".card-panel-market");
        const priceNode=market?[...market.querySelectorAll("[data-card-price],#vprice,#cdprice,b")].find(e=>visible(e)):null;
        const upcoming=v.querySelector(".card-panel-upcoming");
        const bell=v.querySelector(".ec-viewer-remind");
        const label=v.querySelector(".card-panel-upcoming-label");
        const name=v.querySelector(".card-panel-name");
        const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,cy:r.y+r.height/2,right:r.right};};
        const emptySections=[...panel.children].filter(e=>visible(e)&&!(e.innerText||"").trim()&&!e.querySelector("img,svg,button")).map(e=>e.className);
        return {
          text:panel.innerText,
          dots:v.querySelectorAll("[data-a='card-quick-open']").length,
          headerPlus:v.querySelectorAll(".card-panel-identity .v-h .ec-add-to-deck-icon").length,
          nameRowButtons:v.querySelectorAll(".card-panel-identity .v-h button").length,
          marketPlus:v.querySelectorAll(".card-panel-market .ec-add-to-deck-icon").length,
          marketVisible:!!market&&visible(market),
          price:priceNode?(priceNode.innerText||"").trim():"",
          printing:!!v.querySelector("#vprintbtn"),
          oldRelease:v.querySelectorAll("#card-release-info,.directory-preview-notice,.card-release-toggle").length,
          firstPart:(()=>{const f=[...panel.children].find(visible);return f?f.className.split(" ")[0]:"";})(),
          upcoming:upcoming&&visible(upcoming)?(label?.innerText||"").trim():"",
          upcomingFont:label?parseFloat(getComputedStyle(label).fontSize):0,
          bell:bell?{pressed:bell.getAttribute("aria-pressed"),label:bell.getAttribute("aria-label"),rect:rect(bell)}:null,
          labelRect:rect(label),nameRect:rect(name),
          emptySections,
        };
      });
      await visitTestRoute(page,server.base+"#/cards",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".directory-grid .directory-card");
      if(part==="followups"&&(await page.locator("#cq").inputValue())!=="Sol Ring"){
        await page.locator("#cq").fill("Sol Ring");
        await page.locator('.directory-grid .directory-card[data-cxpick="sol-ring"]').first().waitFor();
      }
      await tilePrices(spec.name+" Card Directory");
      await page.locator("#cq").fill("Sol Ring");
      await page.locator('.directory-grid .directory-card[data-cxpick="sol-ring"]').first().waitFor();
      await tilePrices(spec.name+" Sol Ring search");
      await page.locator('.directory-grid .directory-card[data-cxpick="sol-ring"]').first().click();
      await page.waitForSelector(".viewer.browse-card-viewer #vinfo");
      await page.waitForFunction(()=>{const v=document.querySelector(".viewer.browse-card-viewer");return !!v?.querySelector(".card-panel-name")&&!!v.querySelector("#vtcg")&&!/Checking/.test(v.querySelector(".card-panel-market")?.textContent||"");});
      let audit=await viewerAudit();
      assert.equal(audit.dots,0,spec.name+": Directory viewer has no … button");
      assert.equal(audit.headerPlus,1,spec.name+": Directory viewer + sits beside the card name");
      assert.equal(audit.marketPlus,0,spec.name+": Directory price row has no +");
      assert.equal(audit.printing,true,spec.name+": Directory viewer shows Change printing");
      assert.deepEqual(audit.emptySections,[],spec.name+": Directory viewer has no empty divider section");
      if(audit.price&&audit.price!=="Checking…")assert.match(audit.price,plainPrice,spec.name+": viewer price must be plain, got "+JSON.stringify(audit.price));
      assert.doesNotMatch(audit.text,bannedPriceText,spec.name+": viewer must not show price qualifiers");
      assert.equal(audit.upcoming,"",spec.name+": released cards have no Upcoming row");
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer"));

      // Unreleased card, before release (Dec 31, 2026 local).
      await page.clock.setFixedTime(new Date("2026-12-31T18:00:00Z"));
      await reloadSettled();
      await page.waitForSelector(".directory-grid .directory-card");
      await page.locator("[role=tab]",{hasText:"Upcoming"}).first().click();
      const upcomingTile=page.locator('.directory-card[data-cxpick="the-noble-serpent"]').first();
      await upcomingTile.waitFor();
      await upcomingTile.click();
      await page.waitForSelector(".viewer.browse-card-viewer #vinfo");
      await page.waitForSelector(".viewer .ec-viewer-remind");
      await page.waitForFunction(()=>!!document.querySelector(".viewer .card-panel-upcoming-label")?.textContent?.trim());
      audit=await viewerAudit();
      assert.equal(audit.firstPart,"card-panel-upcoming-slot",spec.name+": unreleased panel starts with the Upcoming row");
      assert.match(audit.upcoming,/^Upcoming · Feb\s5,\s2027$/,spec.name+": Upcoming row shows the release date, got "+JSON.stringify(audit.upcoming));
      assert(audit.upcomingFont>=13&&audit.upcomingFont<=15,spec.name+": Upcoming label uses 13–15pt tokens, got "+audit.upcomingFont);
      assert(audit.bell,spec.name+": unreleased card shows the bell Remind Me button");
      assert.equal(audit.bell.label,"Remind me when released",spec.name+": bell accessible label");
      assert.equal(audit.bell.pressed,"false",spec.name+": bell starts off");
      assert(audit.bell.rect.w>=43.5&&audit.bell.rect.h>=43.5,spec.name+": bell has a 44pt target");
      assert(Math.abs(audit.bell.rect.cy-audit.labelRect.cy)<=2,spec.name+": bell and Upcoming text are vertically centered");
      assert(audit.bell.rect.x>audit.labelRect.right,spec.name+": bell sits on the right of the Upcoming row");
      assert(audit.labelRect.cy<audit.nameRect.y+1,spec.name+": Upcoming row sits above the card name");
      assert.equal(audit.nameRowButtons,0,spec.name+": unreleased name row has no right-side button");
      assert.equal(audit.dots,0,spec.name+": unreleased card has no … button");
      assert.equal(audit.headerPlus,0,spec.name+": unreleased card has no + button");
      assert.equal(audit.oldRelease,0,spec.name+": no separate release block lower in the panel");
      assert.doesNotMatch(audit.text,/Official source|Upcoming release|No price|Remind Me/,spec.name+": old release block text is gone");
      assert.equal(audit.printing,true,spec.name+": unreleased card still shows Change printing");
      assert.deepEqual(audit.emptySections,[],spec.name+": unreleased viewer has no empty divider section");
      if(!audit.price)assert.equal(audit.marketVisible,false,spec.name+": unavailable price row collapses");
      else if(audit.price!=="Checking…")assert.match(audit.price,plainPrice,spec.name+": unreleased price must be plain");
      await page.locator(".viewer .ec-viewer-remind").click();
      await page.waitForFunction(()=>document.querySelector(".viewer .ec-viewer-remind")?.getAttribute("aria-pressed")==="true");
      const bellColor=await page.locator(".viewer .ec-viewer-remind").evaluate(b=>getComputedStyle(b).color);
      assert.equal(bellColor,"rgb(244, 91, 36)",spec.name+": active bell is filled orange");
      const reminderId=await page.locator(".viewer .ec-viewer-remind").getAttribute("data-v");
      assert.equal(await page.evaluate(id=>!!JSON.parse(localStorage.ec5).feed?.alerts?.[id],reminderId),true,spec.name+": reminder is saved");
      await reloadSettled();
      await page.waitForSelector(".viewer .ec-viewer-remind, .directory-grid .directory-card, [role=tab]");
      if(!(await page.locator(".viewer .ec-viewer-remind").count())){
        await page.locator("[role=tab]",{hasText:"Upcoming"}).first().click();
        await upcomingTile.waitFor();
        await upcomingTile.click();
      }
      await page.waitForSelector(".viewer .ec-viewer-remind");
      assert.equal(await page.locator(".viewer .ec-viewer-remind").getAttribute("aria-pressed"),"true",spec.name+": reminder persists after reload");
      if(await page.locator(".viewer").count()){await page.locator(".viewer .v-close").click();await page.waitForFunction(()=>!document.querySelector(".viewer"));}

      // Release day (Feb 5, 2027 local): the Upcoming row disappears and + takes the header slot.
      await page.clock.setFixedTime(new Date("2027-02-05T18:00:00Z"));
      await page.evaluate(()=>{location.hash="#/cards";window.dispatchEvent(new Event("pageshow"));});
      await page.waitForSelector("#cq");
      await page.locator("#cq").fill("The Noble Serpent");
      // The Upcoming grid still contains this exact slug while the debounced
      // search is pending. Only open the settled search result; a click on the
      // outgoing preview can lose its viewer during replacement.
      const releasedTile=page.locator('#cres[aria-busy="false"] [data-release-group="directory-search"] .directory-card[data-cxpick="the-noble-serpent"]').first();
      await releasedTile.waitFor();
      await releasedTile.click();
      await page.waitForSelector(".viewer.browse-card-viewer #vinfo");
      assert.equal((await page.locator(".viewer .card-panel-name").innerText()).trim(),"The Noble Serpent",spec.name+": release-day search opens the exact card");
      await page.waitForFunction(()=>{const v=document.querySelector(".viewer.browse-card-viewer");return !!v?.querySelector(".card-panel-name")&&!!v.querySelector(".v-h > button");});
      audit=await viewerAudit();
      assert.equal(audit.upcoming,"",spec.name+": on release day the Upcoming row disappears");
      assert.equal(audit.bell,null,spec.name+": on release day the bell is gone");
      assert.equal(audit.headerPlus,1,spec.name+": on release day + takes the top-right slot beside the name");
      assert.equal(audit.dots,0,spec.name+": released non-deck viewer has no … button");
      assert.doesNotMatch(audit.text,/Upcoming|Official source|No price/,spec.name+": released card shows no release text");
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer"));
      await page.clock.setFixedTime(new Date());

      // 9. Single-screen non-scrolling viewer + no type/mana row + Game Changer pill across 320x568, 375x667, 390x844, 430x932, and Desktop 1440x900
      const checkNoScrollViewport=async(vpLabel,width,height)=>{
        await page.setViewportSize({width,height});
        // Let the resize-driven card sizing settle for two frames.
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
        await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
        const m=await page.evaluate(()=>{
          const viewer=document.querySelector(".viewer");
          const body=viewer?.querySelector(".v-body");
          const slide=viewer?.querySelector(".slot:not(.side) .slide");
          const panel=viewer?.querySelector(".v-info.card-detail-panel");
          const rows=[...viewer.querySelectorAll(".card-panel-upcoming,.card-panel-identity,.card-panel-market,.card-panel-printing,.card-panel-attribution")].filter(el=>el.getBoundingClientRect().height>0);
          const sr=slide?slide.getBoundingClientRect():null;
          const pr=panel?panel.getBoundingClientRect():null;
          const vleg=viewer.querySelector(".v-leg");
          const gc=viewer.querySelector(".card-panel-market .gcword");
          const cmd=viewer.querySelector(".v-leg .cmdleg");
          return {
            vh:window.innerHeight,
            overflowY:body?getComputedStyle(body).overflowY:"",
            scrollH:body?body.scrollHeight:0,
            clientH:body?body.clientHeight:0,
            hasTl2:viewer.querySelectorAll(".tl2,.card-panel-type,.card-panel-mana").length,
            slide:sr?{top:sr.top,bottom:sr.bottom,w:sr.width,h:sr.height,ratio:sr.height/Math.max(1,sr.width)}:null,
            panelBottom:pr?pr.bottom:0,
            maxRowBottom:rows.length?Math.max(...rows.map(r=>r.getBoundingClientRect().bottom)):0,
            gc:gc&&cmd?{
              borderTop:getComputedStyle(gc).borderTopWidth,
              fontSize:getComputedStyle(gc).fontSize,
              bg:getComputedStyle(gc).backgroundColor,
              inPriceRow:(()=>{const m=viewer.querySelector('.card-panel-market').getBoundingClientRect(),g=gc.getBoundingClientRect();return g.top>=m.top-1&&g.bottom<=m.bottom+1&&Math.abs((g.top+g.bottom)/2-(m.top+m.bottom)/2)<3;})(),
              leftOfPrice:(()=>{const pr=viewer.querySelector('#vprice');return !pr||gc.getBoundingClientRect().right<=pr.getBoundingClientRect().left+1;})(),
              legPill:!!viewer.querySelector('.v-leg .gcword'),
            }:null,
            vlegText:(vleg?.textContent||'').trim(),
            legVisible:(()=>{
              if(!cmd)return null;
              const c=cmd.getBoundingClientRect(),l=vleg.getBoundingClientRect(),n=viewer.querySelector('#vname').getBoundingClientRect();
              const range=document.createRange();range.selectNodeContents(cmd);
              const text=[...range.getClientRects()];
              const inside=c.top>=l.top-0.5&&c.bottom<=l.bottom+0.5&&c.left>=l.left-0.5&&c.right<=l.right+0.5;
              const textInside=text.every(t=>t.top>=l.top-0.5&&t.bottom<=l.bottom+0.5);
              const hit=document.elementFromPoint((c.left+c.right)/2,(c.top+c.bottom)/2);
              return {inside,textInside,belowName:l.top>=n.bottom-1,pad:getComputedStyle(cmd).padding,font:getComputedStyle(cmd).fontSize,hit:!!hit&&(hit===cmd||cmd.contains(hit))};
            })(),
            dividers:[...panel.querySelectorAll('*')].filter(el=>{
              if(el.tagName==='HR')return true;
              if(el.closest('.stepper,.printbtn,.card-panel-mini,.tcgi,.gcword,.ec-viewer-remind,button,a'))return false;
              const cs=getComputedStyle(el);
              const line=(w,st)=>parseFloat(w)>0&&st!=='none';
              return line(cs.borderTopWidth,cs.borderTopStyle)||line(cs.borderBottomWidth,cs.borderBottomStyle);
            }).map(el=>el.className||el.tagName),
            hdr:(()=>{
              const n=viewer.querySelector("#vname"),ctrl=viewer.querySelector(".v-h > button"),cart=viewer.querySelector("#vtcg");
              if(!n||!ctrl||!cart)return null;
              const tr=cart.getBoundingClientRect();
              if(tr.width<=0)return null;
              const range=document.createRange();range.selectNodeContents(n.firstChild||n);
              const l1=range.getClientRects()[0]||n.getBoundingClientRect();
              const cr=ctrl.getBoundingClientRect();
              return {dy:Math.abs((cr.top+cr.height/2)-(l1.top+l1.height/2)),dr:Math.abs(cr.right-tr.right),w:cr.width,h:cr.height};
            })(),
          };
        });
        assert.equal(m.hasTl2,0,vpLabel+": visible type/mana row must be absent");
        assert.equal(m.overflowY,"hidden",vpLabel+": viewer .v-body must not scroll vertically");
        assert(m.scrollH<=m.clientH+1,vpLabel+": viewer scrollHeight ("+m.scrollH+") must be <= clientHeight ("+m.clientH+")");
        assert(m.slide&&m.slide.top>=0&&m.slide.bottom<=m.vh+1,vpLabel+": card art must not be clipped ("+JSON.stringify(m.slide)+" vs vh="+m.vh+")");
        assert(Math.abs(m.slide.ratio-1.393)<0.05,vpLabel+": card art must keep exact aspect ratio ("+m.slide.ratio.toFixed(3)+")");
        assert(m.maxRowBottom<=m.vh+1,vpLabel+": all panel rows must fit inside viewport ("+m.maxRowBottom.toFixed(1)+" <= "+m.vh+")");
        if(m.hdr){
          assert(m.hdr.w>=44&&m.hdr.h>=44,vpLabel+": header control must be 44px target");
          assert(m.hdr.dy<=1.2,vpLabel+": header control center-y must match name first-line center within 1px (dy="+m.hdr.dy.toFixed(2)+")");
          assert(m.hdr.dr<=1.0,vpLabel+": header control right edge must match cart right edge within 1px (dr="+m.hdr.dr.toFixed(2)+")");
        }
        return m;
      };

      // Check on Deck Edit viewer (including Game Changer card Necropotence if present, or Sol Ring)
      await visitTestRoute(page,server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
      await page.waitForSelector("#decklist-results .gc .open");
      const gcCard=page.locator('#g-necropotence .open, #g-demonic-tutor .open, #g-rhystic-study .open').first();
      if(await gcCard.count())await gcCard.evaluate(el=>el.click());
      else await page.evaluate(()=>{const b=document.querySelector("#decklist-results .gc .open");if(b)b.click();});
      await page.waitForSelector(".viewer #vinfo");
      const viewports=spec.name==="Desktop 1440"
        ?[{label:"Desktop 1440x900",w:1440,h:900}]
        :[{label:spec.name+" 320x568",w:320,h:568},{label:spec.name+" 375x667",w:375,h:667},{label:spec.name+" 390x844",w:390,h:844},{label:spec.name+" 430x932",w:430,h:932}];
      for(const vp of viewports){
        const m=await checkNoScrollViewport(vp.label+" Deck Edit",vp.w,vp.h);
        if(m.gc){
          assert.equal(m.gc.borderTop,"0px",vp.label+": Game Changer pill must have zero border");
          assert.equal(m.gc.fontSize,"13px",vp.label+": Game Changer pill must use 13px caption token");
          assert.equal(m.gc.inPriceRow,true,vp.label+": Game Changer pill must sit inside the price row, vertically centered");
          assert.equal(m.gc.leftOfPrice,true,vp.label+": Game Changer pill must sit left of the price");
          assert.equal(m.gc.legPill,false,vp.label+": Game Changer pill must not sit on the legality line");
        }
        if(m.legVisible){
          const lv=m.legVisible;
          assert(lv.inside&&lv.textInside&&lv.hit,vp.label+": Commander legality line must be fully visible ("+JSON.stringify(lv)+")");
          assert.equal(lv.pad,"0px",vp.label+": legality text must not inherit page-footer padding");
          assert.equal(lv.font,"15px",vp.label+": legality line uses the 15pt secondary token");
          assert(lv.belowName,vp.label+": legality line sits directly under the card name");
        }
        assert.deepEqual(m.dividers,[],vp.label+": card viewer panel has no divider lines");
      }
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");

      // Check on Card Directory (Necropotence -> verifies Game Changer pill on browse viewer too!)
      await page.setViewportSize(spec.name==="Desktop 1440"?{width:1440,height:900}:{width:390,height:844});
      await visitTestRoute(page,server.base+"#/cards",{waitUntil:"domcontentloaded"});
      await page.waitForSelector(".directory-grid .directory-card");
      await page.locator("#cq").fill("Necropotence");
      const necroTile=page.locator('.directory-card[data-cxpick="necropotence"]').first();
      if(await necroTile.waitFor({timeout:5000}).then(()=>true).catch(()=>false)){
        await necroTile.click();
        await page.waitForSelector(".viewer.browse-card-viewer #vinfo");
        for(const vp of viewports){
          const m=await checkNoScrollViewport(vp.label+" Directory Necropotence",vp.w,vp.h);
          if(m.gc){
            assert.equal(m.gc.borderTop,"0px",vp.label+": Game Changer pill must have zero border");
            assert.equal(m.gc.fontSize,"13px",vp.label+": Game Changer pill must use 13px caption token");
            assert.equal(m.gc.inPriceRow,true,vp.label+": Game Changer pill must sit inside the price row, vertically centered");
          assert.equal(m.gc.leftOfPrice,true,vp.label+": Game Changer pill must sit left of the price");
          assert.equal(m.gc.legPill,false,vp.label+": Game Changer pill must not sit on the legality line");
          }
        if(m.legVisible){
          const lv=m.legVisible;
          assert(lv.inside&&lv.textInside&&lv.hit,vp.label+": Commander legality line must be fully visible ("+JSON.stringify(lv)+")");
          assert.equal(lv.pad,"0px",vp.label+": legality text must not inherit page-footer padding");
          assert.equal(lv.font,"15px",vp.label+": legality line uses the 15pt secondary token");
          assert(lv.belowName,vp.label+": legality line sits directly under the card name");
        }
        assert.deepEqual(m.dividers,[],vp.label+": card viewer panel has no divider lines");
        }
        await page.locator(".viewer .v-close").click();
        await page.waitForFunction(()=>!document.querySelector(".viewer"));
      }

      }

      // 10. Drag-to-dismiss fades side cards, panel and controls with the finger and restores them in sync on cancel.
      if(spec.name!=="Desktop 1440"){
        await page.setViewportSize({width:390,height:844});
        await visitTestRoute(page,server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
        await page.waitForSelector("#decklist-results .gc .open");
        await page.evaluate(()=>document.querySelector("#g-champion-of-the-perished .open").click());
        await page.waitForSelector(".viewer.decklist-card-viewer #vinfo .v-leg");
        await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition"));
        await page.waitForFunction(()=>{const v=document.querySelector(".viewer");return !!v&&Number(getComputedStyle(v).opacity)>=0.999&&!v.getAnimations().some(a=>a.playState==="running");});
        await page.waitForFunction(()=>[...document.querySelectorAll(".viewer #vinfo,.viewer .v-top,.viewer .v-close,.viewer .v-arrow,.viewer .slot.side .slide")].filter(el=>el.getBoundingClientRect().width>0).every(el=>Number(getComputedStyle(el).opacity)>=0.999));
        const drag=await page.evaluate(async()=>{
          const v=document.querySelector(".viewer");
          const card=v.querySelector(".slot:not(.side) .slide");
          const b=card.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2;
          const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const tracked=[...v.querySelectorAll("#vinfo,.v-top,.v-close,.v-arrow,.slot.side .slide")].filter(el=>el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
          let added=0,removed=0;
          const mo=new MutationObserver(records=>{for(const r of records){added+=r.addedNodes.length;removed+=r.removedNodes.length;}});
          mo.observe(v,{childList:true,subtree:true});
          const eff=el=>{let o=1,e=el;while(e&&e!==document.documentElement){const cs=getComputedStyle(e);o*=Number(cs.opacity);if(cs.visibility==="hidden"||cs.display==="none")o=0;e=e.parentElement}return +o.toFixed(3);};
          const sample=()=>tracked.map(eff);
          const touch=(type,y)=>{
            const t={identifier:7,target:card,clientX:cx,clientY:y,pageX:cx,pageY:cy};
            const end=type==="touchend";
            const ev=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(ev,{touches:{value:end?[]:[t]},targetTouches:{value:end?[]:[t]},changedTouches:{value:[t]}});card.dispatchEvent(ev);
          };
          const rest=sample();
          touch("touchstart",cy);
          const steps=[];
          for(let i=1;i<=6;i++){touch("touchmove",cy+10+i*8);await frame();steps.push(sample());}
          touch("touchend",cy+58);
          let restored=null;
          for(let i=0;i<120;i++){await frame();if(!v.classList.contains("is-card-pulling")){restored=sample();break;}}
          await frame();
          mo.disconnect();
          return {probe:[document.getAnimations().length, tracked.map(el=>getComputedStyle(el).opacity+':'+getComputedStyle(el).visibility+':'+getComputedStyle(el).display).join(','), typeof document.documentElement],names:tracked.map(el=>{let chain=[],e=el;while(e&&e!==document.body){const cs=getComputedStyle(e);if(Number(cs.opacity)<0.999||cs.visibility!=='visible')chain.push((e.id||e.className)+':'+cs.opacity+'/'+cs.visibility);e=e.parentElement}return (el.id||el.className)+' <'+chain.join(' <')}),rest,steps,restored:restored||sample(),added,removed,count:tracked.length,open:!!document.querySelector(".viewer #vinfo")};
        });
        const label=spec.name+" drag";
        assert.equal(drag.open,true,label+": cancelled drag keeps the viewer open");
        assert(drag.count>=5,label+": tracked panel, top chrome, close, arrows and side cards ("+drag.count+")");
        for(let k=0;k<drag.count;k++){
          const series=drag.steps.map(st=>st[k]);
          const show=JSON.stringify([drag.rest[k],...series]);
          for(let i=1;i<series.length;i++)assert(series[i]<=series[i-1]+0.02,label+": element "+k+" opacity never jumps up mid-drag "+show);
          assert(series[1]<drag.rest[k]-0.05,label+": element "+k+" starts fading early in the drag "+show);
          assert(series[1]>0.3,label+": element "+k+" does not vanish instantly "+show);
          assert(series[3]>0.05,label+": element "+k+" is still partially visible midway "+show);
          assert(drag.restored[k]>=0.99,label+": element "+k+" restored after cancel ("+drag.restored[k]+")");
        }
        assert.equal(drag.added+drag.removed,0,label+": no element added to or removed from the viewer during drag");
        await page.locator(".viewer .v-close").click();
        await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");
      }

      // 11. Commander singleton: plain "1 copy" removed, basic lands keep the stepper and can add copies.
      await visitTestRoute(page,server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
      await page.waitForSelector("#decklist-results .gc .open");
      await page.evaluate(()=>document.querySelector("#g-champion-of-the-perished .open").click());
      await page.waitForSelector(".viewer.decklist-card-viewer #vinfo .v-leg");
      await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition"));
      const single=await page.evaluate(()=>({qty:(document.querySelector(".viewer .card-panel-quantity")?.textContent||"").trim(),stepper:!!document.querySelector(".viewer .card-panel-market .stepper")}));
      assert.equal(single.qty,"",spec.name+": singleton card shows no '1 copy' label in the deck-edit viewer");
      assert.equal(single.stepper,false,spec.name+": singleton card has no copies stepper");
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");
      await page.evaluate(()=>document.querySelector("#g-swamp .open").click());
      await page.waitForSelector(".viewer.decklist-card-viewer #vinfo .v-leg");
      await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition"));
      const basic=await page.evaluate(()=>({stepper:!!document.querySelector(".viewer .card-panel-market .stepper"),qty:document.querySelector(".viewer #vqty")?.textContent}));
      assert.equal(basic.stepper,true,spec.name+": basic land keeps its copies stepper");
      const before=Number(basic.qty);
      await page.locator(".viewer .card-panel-market .stepper [data-inc]").click();
      await page.waitForFunction(n=>Number(document.querySelector(".viewer #vqty")?.textContent)===n+1,before);
      await page.locator(".viewer .card-panel-market .stepper [data-dec]").click();
      await page.waitForFunction(n=>Number(document.querySelector(".viewer #vqty")?.textContent)===n,before);
      await page.locator(".viewer .v-close").click();
      await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");

      // 12. Deck Edit panel rows keep identical positions while swiping, and panel text stays inside the panel and unclipped.
      if(spec.name!=="Desktop 1440"){
        const panelGeometry=()=>page.evaluate(()=>{
          const panel=document.querySelector(".viewer #vinfo .card-detail-panel");
          const pr=panel.getBoundingClientRect();
          const rows=[...panel.children].filter(e=>!e.hidden||getComputedStyle(e).display!=="none").map(e=>{const r=e.getBoundingClientRect();return (e.className.split(" ")[0])+":"+(r.top-pr.top).toFixed(1)+"/"+r.height.toFixed(1);});
          return {name:(document.querySelector("#vname")?.textContent||"").trim(),print:(document.querySelector("#vprint")?.textContent||"").trim(),panelTop:pr.top,rows:rows.join(" ")};
        });
        const panelTextIssues=()=>page.evaluate(()=>{
          const panel=document.querySelector(".viewer #vinfo .card-detail-panel");
          const pr=panel.getBoundingClientRect(),pb=parseFloat(getComputedStyle(panel).paddingBottom);
          const issues=[];
          const walker=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT);
          while(walker.nextNode()){
            const t=walker.currentNode;if(!t.textContent.trim())continue;
            const el=t.parentElement;if(el.closest(".vh,[hidden]"))continue;
            const cs=getComputedStyle(el);if(cs.display==="none"||cs.visibility==="hidden")continue;
            const range=document.createRange();range.selectNodeContents(t);
            for(const r of range.getClientRects()){
              if(!r.width||!r.height)continue;
              if(r.bottom>pr.bottom-pb+0.5||r.top<pr.top-0.5)issues.push(t.textContent.trim().slice(0,40)+" outside panel vertically");
              const ellipsis=getComputedStyle(el).textOverflow==="ellipsis"||[...function*(){let e=el;while(e&&e!==panel){yield e;e=e.parentElement}}()].some(e=>getComputedStyle(e).textOverflow==="ellipsis");
              if(!ellipsis&&(r.right>pr.right+0.5||r.left<pr.left-0.5))issues.push(t.textContent.trim().slice(0,40)+" outside panel horizontally");
            }
            for(let e=el;e&&e!==panel.parentElement;e=e.parentElement){
              const c=getComputedStyle(e);
              if(c.overflowY!=="visible"&&e.scrollHeight>e.clientHeight+1)issues.push(t.textContent.trim().slice(0,40)+" clipped vertically in "+(e.className||e.tagName));
              if(c.overflowX!=="visible"&&e.scrollWidth>e.clientWidth+1&&c.textOverflow!=="ellipsis")issues.push(t.textContent.trim().slice(0,40)+" clipped horizontally in "+(e.className||e.tagName));
              if(e.matches(".card-panel-print-meta,.v-leg,.why h3")&&e.scrollWidth>e.clientWidth+1)issues.push(t.textContent.trim().slice(0,40)+" truncated in "+e.className);
            }
          }
          const print=panel.querySelector("#vprint");
          if(print&&print.getBoundingClientRect().height>24)issues.push("Change printing subtitle wraps");
          return issues;
        });
        for(const [w,h] of [[320,568],[375,667],[390,844],[430,932]]){
          await page.setViewportSize({width:w,height:h});
          await visitTestRoute(page,server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
          await page.waitForSelector("#decklist-results .gc .open");
          await page.evaluate(()=>document.querySelector("#g-ghoulish-procession .open").click());
          await page.waitForSelector(".viewer.decklist-card-viewer #vinfo .v-leg");
          await page.waitForFunction(()=>{const v=document.querySelector(".viewer");return !!v&&Number(getComputedStyle(v).opacity)>=0.999&&!v.getAnimations().some(a=>a.playState==="running");});
          const label=spec.name+" "+w+"x"+h;
          const first=await panelGeometry();
          const prints=new Set([first.print]);
          for(let i=0;i<12;i++){
            const issues=await panelTextIssues();
            assert.deepEqual(issues,[],label+" deck edit: panel text clipped or outside the panel on "+(await panelGeometry()).name+": "+JSON.stringify(issues));
            const beforeName=(await panelGeometry()).name;
            await page.evaluate(()=>document.querySelector(".viewer .v-arrow.r").click());
            await page.waitForFunction(n=>(document.querySelector("#vname")?.textContent||"").trim()!==n,beforeName);
            await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
            const g=await panelGeometry();
            prints.add(g.print);
            assert.equal(g.rows,first.rows,label+": panel rows moved or resized on "+g.name+" vs "+first.name+"\n"+g.rows+"\n"+first.rows);
            assert(Math.abs(g.panelTop-first.panelTop)<=0.5,label+": panel top moved on "+g.name);
          }
          assert(prints.size>=3,label+": swiped across several different printings "+JSON.stringify([...prints]));
          await page.locator(".viewer .v-close").click();
          await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");
          // Released deck-edit cards have no reserved Upcoming band above the name.
          await page.evaluate(()=>document.querySelector("#g-grave-pact .open").click());
          await page.waitForSelector(".viewer.decklist-card-viewer #vinfo .v-leg");
          const released=await page.evaluate(()=>{
            const panel=document.querySelector(".viewer #vinfo .card-detail-panel");
            const slot=panel.querySelector(".card-panel-upcoming-slot");
            const first=panel.querySelector(".card-panel-identity").getBoundingClientRect();
            return {slot:slot?slot.getBoundingClientRect().height:0,gap:first.top-panel.getBoundingClientRect().top,leg:panel.querySelector(".v-leg").textContent.trim()};
          });
          assert.equal(released.slot,0,label+": released deck-edit card has no Upcoming band");
          assert(released.gap<=16,label+": name row starts at the top of the panel (gap "+released.gap.toFixed(1)+")");
          assert.match(released.leg,/^Commander · /,label+": released card shows Commander legality under the name");
          await page.locator(".viewer .v-close").click();
          await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");
          // Unreleased deck-edit cards: "Upcoming · date" sits in the legality slot, bell is the header control.
          await page.evaluate(()=>document.querySelector("#g-swamp .open").click());
          await page.waitForSelector(".viewer.decklist-card-viewer #vinfo .v-leg");
          const unreleased=await page.evaluate(()=>{
            const panel=document.querySelector(".viewer #vinfo .card-detail-panel");
            const slot=panel.querySelector(".card-panel-upcoming-slot");
            const bell=panel.querySelector(".card-panel-identity .v-h > .ec-viewer-remind");
            const name=panel.querySelector("#vname").getBoundingClientRect();
            const leg=panel.querySelector(".v-leg").getBoundingClientRect();
            const br=bell&&bell.getBoundingClientRect();
            return {slot:slot?slot.getBoundingClientRect().height:0,leg:panel.querySelector(".v-leg").textContent.trim(),
              bell:!!bell,bellRight:!!br&&br.left>name.right,bellCy:br?Math.abs((br.top+br.height/2)-(name.top+name.height/2)):99,
              legBelow:leg.top>=name.bottom-1,legLines:leg.height<=26,upcomingRows:panel.querySelectorAll(".card-panel-upcoming").length};
          });
          assert.equal(unreleased.slot,0,label+": unreleased deck-edit card has no separate Upcoming row");
          assert.equal(unreleased.upcomingRows,0,label+": no Upcoming row element in deck edit");
          assert.match(unreleased.leg,/^Upcoming · \S/,label+": unreleased legality slot reads Upcoming · date, got "+JSON.stringify(unreleased.leg));
          assert(unreleased.legBelow&&unreleased.legLines,label+": Upcoming line sits directly under the name on one line");
          assert(unreleased.bell&&unreleased.bellRight&&unreleased.bellCy<=2,label+": bell is the top-right header control beside the name "+JSON.stringify(unreleased));
          await page.locator(".viewer .v-close").click();
          await page.waitForFunction(()=>!document.querySelector(".viewer")&&location.hash==="#/list/gisa");
        }
      }

      assert.deepEqual(errors,[],spec.name+": zero page errors expected, got: "+errors.join("; "));
      await context.close();
      console.log("PASS:",spec.name);
    }
    if(!wk&&part==="journey"){
      const results=await Promise.allSettled(specs.map(runDevice));
      const failures=results.filter(result=>result.status==="rejected").map(result=>result.reason);
      if(failures.length===1)throw failures[0];
      if(failures.length>1)throw new AggregateError(failures,"Unified viewer journeys failed");
    }else{
      for(const spec of specs)await runDevice(spec);
    }
  }finally{
    await browser.close();
    await server.close();
  }
};
