const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8350/";
const smithy = "thousand-moons-smithy-barracks-of-the-thousand";

async function main() {
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  const profiles = useWebKit ? ["iPhone 13"] : ["iPhone 13", "Pixel 7"];
  try {
    for (const profile of profiles) {
      const context = await browser.newContext({ ...devices[profile], serviceWorkers: "block" });
      await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
      await context.addInitScript(() => {
        window.__EC5_LOCAL_DECK_MODE=true;
        localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      const tap = name => page.getByRole("button", { name, exact: true }).tap();
      await page.goto(base + "#/home");
      const bell = page.getByRole("button", { name: /^Notifications/ });
      await bell.waitFor();
      for (const target of [bell, page.getByRole("button", { name: "Open menu" }), page.getByRole("link", { name: /^Profile:/ })]) {
        const box = await target.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44);
      }
      await bell.tap();
      await tap("Close notifications");
      await page.locator(".notification-sheet").waitFor({ state: "detached" });
      assert.equal(await bell.evaluate(el => el === document.activeElement), true);
      await tap("Open menu");
      // The installed drawer has gated Social. Keep testing the legacy demo
      // via its own entry point without giving the local guest a fake session.
      const drawer=page.locator(".drawer");
      assert.equal(await drawer.getByRole("link", { name: "Friends", exact: true }).count(), 0);
      assert.equal(await drawer.getByRole("link", { name: "Pods", exact: true }).count(), 0);
      await tap("Close menu");
      await drawer.waitFor({state:"detached"});
      await page.goto(new URL("social-preview.html?view=friends",base).href);
      await tap("Send friend request");
      await tap("Demo B · Sage");
      await tap("Accept request");
      await page.getByText("You’re friends.").waitFor();
      await page.getByRole("link", { name: "Pods", exact: true }).tap();
      await page.getByLabel("Pod name").fill("QA pod");
      await tap("Create Pod");
      await tap("Invite Demo A · Rowan");
      await tap("Demo A · Rowan");
      await tap("Join Pod");
      await page.getByText("Demo A · Rowan · Member").waitFor();
      await page.getByRole("link", { name: "Back to Evercraft" }).tap();
      await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
      await page.locator("#dock").getByRole("link", { name: "Cards", exact: true }).tap();
      await page.getByRole("heading", { name: "Card Directory" }).waitFor();
      for (const name of ["Upcoming Cards", "New Printings", "Recently Released"]) {
        const tab = page.getByRole("tab", { name, exact: true });
        await tab.tap();
        assert.equal(await tab.getAttribute("aria-selected"), "true");
      }

      await page.goto(base + "#/deck/gandalf");
      await page.locator("#dock").getByRole("link",{name:"Decklist",exact:true}).tap();
      await page.waitForURL(/#\/list\/gandalf$/);
      await tap("Add Cards");
      const adder = page.getByRole("dialog", { name: "Add cards" });
      const addSearch = adder.getByRole("searchbox");
      const done = adder.getByRole("button", { name: "Back to decklist" });
      const scan = adder.getByRole("button", { name: "Scan into this deck" });
      const layout = await Promise.all([done.boundingBox(), addSearch.boundingBox(), scan.boundingBox()]);
      const [doneBox, searchBox, scanBox] = layout;
      assert.ok(doneBox.height >= 44 && scanBox.height >= 44);
      assert.ok(doneBox.y < searchBox.y && searchBox.x + searchBox.width < scanBox.x);
      assert.equal(await scan.innerText(),"");
      await addSearch.tap();
      assert.equal(await page.locator("#app").evaluate(el=>getComputedStyle(el).visibility),"hidden");
      const solRing=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
      await context.route(url=>url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"&&
        /^Sol Ring? game:paper$/i.test(url.searchParams.get("q")||""),route=>
        route.fulfill({json:{data:[solRing]}}));
      await addSearch.fill("Sol Rin");
      const ring=adder.locator('[data-addpick="sol-ring"]');
      await ring.waitFor();
      await ring.evaluate(element=>{element.dataset.retained="yes"});
      const narrowed=page.waitForRequest(request=>{
        const url=new URL(request.url());
        return url.pathname==="/cards/search"&&url.searchParams.get("q")==="Sol Ring game:paper";
      });
      await addSearch.fill("Sol Ring");
      await narrowed;
      assert.equal(await ring.getAttribute("data-retained"),"yes");
      const catalogCard={...require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring"),
        id:"qa-steady-card",name:"QA Steady Card"};
      let finishLookup;
      const heldLookup=new Promise(resolve=>{finishLookup=resolve});
      await context.route(url=>url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"&&
        url.searchParams.get("q")?.startsWith("QA Steady"),async route=>{
        if(new URL(route.request().url()).searchParams.get("q")==="QA Steady Card game:paper")await heldLookup;
        await route.fulfill({json:{data:[catalogCard]}});
      });
      await addSearch.fill("QA Steady");
      const catalogRow=adder.locator('[data-addpick="qa-steady-card"]');
      await catalogRow.waitFor();
      await catalogRow.evaluate(element=>{element.dataset.retained="catalog"});
      const catalogNarrowed=page.waitForRequest(request=>
        new URL(request.url()).searchParams.get("q")==="QA Steady Card game:paper");
      await addSearch.fill("QA Steady Card");
      await catalogNarrowed;
      try{assert.equal(await catalogRow.getAttribute("data-retained"),"catalog")}
      finally{finishLookup()}
      await done.tap();
      await adder.waitFor({ state: "detached" });
      assert.equal(await page.locator("#app").evaluate(el=>getComputedStyle(el).visibility),"visible");

      if (!useWebKit) {
        const list = page.locator("#app > main.screen");
        const scroll = await list.evaluate(element=>{element.scrollTop=625;return element.scrollTop});
        assert.ok(scroll>200);
        await page.locator('[data-a="adder"]').evaluate(button=>button.click());
        await adder.waitFor();
        const results = await adder.locator("#ares").boundingBox();
        const cdp = await context.newCDPSession(page);
        const swipe = async (dx,dy) => {
          const x=Math.round(results.x+122),y=Math.round(results.y+90);
          await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
          for(let index=1;index<=5;index++){
            await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",
              touchPoints:[{x:x+dx*index/5,y:y+dy*index/5}]});
          }
          await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        };
        await swipe(-85,4);
        assert.equal(await adder.count(),1,"leftward drags stay inside Add Cards");
        await swipe(13,114);
        assert.equal(await adder.count(),1,"vertical scrolling never closes Add Cards");
        await swipe(30,2);
        assert.equal(await adder.count(),1,"small drags do not close Add Cards");
        await swipe(118,7);
        await adder.waitFor({state:"detached"});
        assert.ok(Math.abs((await list.evaluate(element=>element.scrollTop))-scroll)<2,
          "swiping back restores the original decklist position");
        assert.equal(await page.locator("#app").evaluate(element=>element.inert),false);
        assert.equal(new URL(page.url()).hash,"#/list/gandalf");

        // Simulate the two history steps a competing edge swipe and app close can produce.
        await page.locator('[data-a="adder"]').evaluate(button=>button.click());
        await adder.waitFor();
        assert.equal(await adder.locator("..").evaluate(host=>getComputedStyle(host).overflowX),"hidden");
        await page.evaluate(()=>history.go(-2));
        await adder.waitFor({state:"detached"});
        assert.equal(new URL(page.url()).hash,"#/list/gandalf");
        assert.ok(Math.abs((await list.evaluate(element=>element.scrollTop))-scroll)<2);
        assert.equal(await page.locator(".adder-viewport").count(),0);

        // A native edge-back follows the browser stack, independent of touch handlers.
        await page.locator('[data-a="adder"]').evaluate(button=>button.click());
        await adder.waitFor();
        await page.evaluate(()=>history.back());
        await adder.waitFor({state:"detached"});
        assert.equal(new URL(page.url()).hash,"#/list/gandalf");
        assert.ok(Math.abs((await list.evaluate(element=>element.scrollTop))-scroll)<2);
        await page.evaluate(()=>history.back());
        await page.waitForURL(/#\/deck\/gandalf$/);
      }

      await page.goto(base + "#/list/gandalf/c/" + smithy);
      const viewer = page.getByRole("dialog", { name: "Card viewer" });
      await viewer.waitFor();
      const counter = viewer.locator("#vcount");
      const starting = await counter.innerText();
      await tap("Next card");
      assert.notEqual(await counter.innerText(), starting);
      await tap("Previous card");
      assert.equal(await counter.innerText(), starting);
      await page.waitForFunction(() => document.querySelector(".viewer .slot:not(.side) .hi.on")?.naturalWidth > 0);
      await tap("Flip card to back face");
      await page.getByRole("button", { name: "Flip card to front face" }).waitFor();
      await page.waitForFunction(() => !document.querySelector(".v-face[aria-busy]"));
      await viewer.locator(".slot:not(.side) .slide").tap();
      const lightbox = page.locator(".lb");
      await lightbox.waitFor();

      if (!useWebKit) {
        const cdp = await context.newCDPSession(page);
        async function drag(dx, dy, steps) {
          const box=await lightbox.locator(".lb-img:not([aria-hidden])").boundingBox();
          const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
          await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
          for(let i=1;i<=steps;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+dx*i/steps,y:y+dy*i/steps}]});
          await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        }
        await drag(0,20,1);
        await lightbox.waitFor();
        assert.match(await lightbox.getAttribute("aria-label"),/Thousand Moons/);
        await drag(74,76,5);
        await lightbox.waitFor();
        assert.match(await lightbox.getAttribute("aria-label"),/Thousand Moons/);
        await drag(0,120,6);
      } else {
        await tap("Close enlarged card");
      }
      await lightbox.waitFor({ state: "detached" });
      await tap("Close and return");
      await page.locator(".viewer").waitFor({ state: "detached" });
      assert.deepEqual(errors, []);
      console.log(profile + " / " + (useWebKit ? "WebKit" : "Chromium") + ": toolbar, inbox, Friends and Pods demo, directory tabs, viewer navigation, flip, and return passed.");
      await context.close();
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
