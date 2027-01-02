const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";

(async () => {
  const server = await serveHomeScreen(() => process.cwd(), {
    transform: (name, bytes) => name === "/index.html" ? bytes.toString()
      .replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi, "") : bytes,
  });
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"],
  }));
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({
        ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
        viewport: { width, height: 844 }, serviceWorkers: "block", reducedMotion: "reduce",
      });
      try {
        await useLocalLibrary(context, "Overview layout QA");
        await context.route("**/*", route => {
          const origin = new URL(server.base).origin;
          const url=new URL(route.request().url());
          if (url.origin === origin) return route.continue();
          if(url.hostname==="cards.scryfall.io")return route.fulfill({
            path:process.cwd()+"/img/ghoulcaller-gisa-"+(url.pathname.includes("art_crop")?"art":"lg")+".webp",contentType:"image/webp"
          });
          const headers = { "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,OPTIONS",
            "access-control-allow-headers": route.request().headers()["access-control-request-headers"] || "accept, content-type, cache-control, pragma" };
          return route.fulfill({ status: route.request().method() === "OPTIONS" ? 204 : 404, headers,
            contentType: "application/json", body: route.request().method() === "OPTIONS" ? undefined : "{}" });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(25000);
        await page.goto(server.base + "#/deck/gisa", { waitUntil: "domcontentloaded" });
        const deck = page.locator("#listmain");
        await deck.waitFor();
        assert.equal(await page.locator("main.deck-overview").count(),0);
        assert.equal(await deck.locator(".analysis-dial,#anbracket").count(),0,"Deck must not duplicate Analysis");
        assert.deepEqual(await deck.locator("#decklist-stats dt").allTextContents(),["Cards","Effective lands","Est. deck value"]);
        assert.equal(await deck.locator("#subtotal").innerText(),"100");
        assert.equal(await deck.locator(".deck-workspace-legality,.deck-workspace-identity,.deck-workspace-strategy,.deck-workspace-actions").count(),0);
        assert.equal(await deck.locator("#decklist-stats dd").count(),3);
        assert.equal(await deck.locator("#decklist-cover-rights").count(),1);
        assert.equal(await deck.getByRole("link",{name:"Edit deck",exact:true}).count(),0);
        assert.equal(await deck.getByRole("link",{name:"Playtest",exact:true}).count(),0);
        assert.equal(await deck.locator(".decklist-art-information").isVisible(),false);
        const dock=page.locator("#capin");
        assert.deepEqual(await dock.locator("a").evaluateAll(links=>links.map(e=>e.textContent.trim()).filter(Boolean)),["Deck","Analysis","Synergy"]);
        await dock.getByRole("link",{name:"Synergy",exact:true}).tap();
        await page.locator('.deck-locked[data-readiness-view="synergy"]').waitFor();
        assert.equal(await page.locator(".infinite-combo-chip,.analysis-live-snapshot").count(),0);
        await dock.getByRole("link",{name:"Analysis",exact:true}).tap();
        assert.equal(await page.locator(".analysis-dial").count(),0,"Unassessed deck has no fabricated score");
        const play=page.locator("main.analysis-screen").getByRole("link",{name:"Playtest",exact:true});
        assert.equal(await play.count(),0);
        await page.getByRole("button",{name:"Open menu",exact:true}).tap();
        await page.locator(".drawer").getByRole("link",{name:"Playtest",exact:true}).tap();await page.waitForURL("**/#/play/gisa");await page.locator("main.pt-workspace").waitFor();
        await page.locator(".bar").getByRole("link",{name:"Analysis",exact:true}).tap();await page.waitForURL("**/#/analysis/gisa");
        await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
        await page.locator("#analysis-completion").getByText("Analysis ready").waitFor({timeout:45000});
        const analysis=page.locator("main.analysis-compact");
        const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run=>run.manual).at(-1));
        assert.equal(await analysis.locator("#anrating").getAttribute("data-score"),String(saved.score));
        assert.equal(await analysis.locator(".analysis-dial").count(),1);
        assert.equal(await play.count(),1);
        assert.equal(await play.getAttribute("href"),"#/play/gisa");
        assert.equal(await analysis.locator("#anbracket").count(),1);
        assert.equal(await analysis.locator(".analysis-curve-column").count(),7);
        assert.equal(await analysis.locator(".analysis-compact-role").count(),10);
        assert.deepEqual((await analysis.locator(".analysis-compact-role b").allTextContents()).slice(0,6),["ramp","draw","removal","wipe","stax","protection"].map(key=>String(saved.engine.roleCounts[key])));
        assert.equal(await analysis.locator(".deck-workspace-game-changers").count(),1);
        assert.equal(await analysis.locator(".deck-workspace-score-total strong").innerText(),saved.score.toFixed(1));
        assert(await analysis.locator(".analysis-curve-fill").first().evaluate(el=>getComputedStyle(el).backgroundImage.includes("rgb(244, 91, 36)")),"mana curve retains EverCraft orange");
        const layout=await analysis.evaluate(el=>{
          const rows=[...el.querySelectorAll(":scope>.sec")].map(n=>n.getBoundingClientRect());
          return {contained:el.scrollWidth<=el.clientWidth+1,aligned:rows.every(r=>Math.abs(r.left-rows[0].left)<=1&&Math.abs(r.right-rows[0].right)<=1),spacing:rows.slice(1).every((r,i)=>r.top-rows[i].bottom>=8)};
        });
        assert(Object.values(layout).every(Boolean),JSON.stringify(layout));
        await analysis.locator(".analysis-compact-role").filter({hasText:"Card draw"}).tap();
        const draw=page.getByRole("dialog",{name:"Card draw",exact:true});
        await draw.waitFor();
        await draw.locator(".analysis-artwork-group").first().waitFor();
        assert.equal(await draw.locator(".analysis-card-gallery button[data-card]").count(),saved.engine.roleCardNames.draw.length);
        await draw.getByRole("button",{name:"Close breakdown",exact:true}).tap();
        await draw.waitFor({state:"detached"});
        await dock.getByRole("link",{name:"Synergy",exact:true}).tap();
        const combo=page.getByRole("button",{name:"Deck combos & engines",exact:true});
        await combo.waitFor();
        await combo.tap();
        const sheet=page.getByRole("dialog",{name:"Deck combos & engines",exact:true});
        await sheet.getByText(/Reviewed setups only/).waitFor();
        await sheet.getByRole("button",{name:"Close",exact:true}).tap();
        await sheet.waitFor({state:"detached"});
        await page.waitForFunction(()=>document.activeElement?.matches(".deck-workspace-combos"));
        assert.equal(await combo.evaluate(el=>el===document.activeElement),true);
        await dock.getByRole("link",{name:"Deck",exact:true}).tap();
        await deck.waitFor();
        assert.equal(await deck.locator(".deck-workspace-strategy,.deck-workspace-identity").count(),0,"analysis never expands the compact editor header");
        assert.equal(await deck.locator("#anrating").count(),0);
        await dock.getByRole("link",{name:"Analysis",exact:true}).tap();
        await analysis.waitFor();
        assert.equal(await analysis.locator("#anrating").getAttribute("data-score"),String(saved.score));
        assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run=>run.manual).at(-1)),saved,"reading and switching tabs never changes analysis");
        await page.goto("about:blank");
        console.log(engine, width, "Overview facts, real saved ratings, role counts, responsive geometry and navigation PASS");
      } finally {
        await context.unrouteAll({behavior:"wait"});
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
