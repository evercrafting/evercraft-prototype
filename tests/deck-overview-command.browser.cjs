const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

// This QA journey needs no speculative connections to third-party services.
const noExternalHints = (name, bytes) => name === "/index.html"
  ? bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi, "")
  : bytes;

(async () => {
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EC_WEBKIT }) : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"]
  }));
  const server = await serveHomeScreen(() => process.cwd(), {transform:noExternalHints});
  try {
    const width = Number(process.env.EVERCRAFT_OVERVIEW_WIDTH || 320);
    const context = await browser.newContext({
      ...devices[useWebKit ? "iPhone 13" : "Pixel 7"], viewport: { width, height: 820 },
      reducedMotion: "reduce", serviceWorkers: "block"
    });
    await useLocalLibrary(context, "Deck Overview QA");
    await context.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
    if (process.env.EVERCRAFT_OVERVIEW_INSTALLED === "1") {
      await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { configurable: true, value: true }));
    }
    await context.route(url => url.origin !== new URL(server.base).origin, route => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const overview = () => page.goto(server.base + "#/deck/gisa", { waitUntil: "domcontentloaded" });
    const layout = page.locator("#listmain");
    await overview();
    await layout.waitFor();
    assert.equal(await layout.getByRole("link",{name:"Edit deck",exact:true}).count(),0);
    assert.match(await layout.getByRole("link", { name: "Playtest", exact: true }).getAttribute("href"), /#\/play\/gisa$/);
    assert.equal(await layout.locator(".overview-ratings").count(), 0, "No score before a current manual analysis");
    assert.equal(await layout.getByText("Card roles", { exact: true }).count(), 0);
    assert.equal(await layout.locator(".lay-art~.lay-in .cover-btn").count(), 0);
    assert.equal(await page.locator('header.bar [data-a="cover"], header.bar [aria-label="Commander artwork"]').count(), 0,
      "the manual background picture button is removed; deck art follows the commander printing");
    assert.equal(await layout.locator("[data-ec-context-back]").getAttribute("href"),"#/decks");
    const title = layout.locator(".decklist-title-text");
    const rename = async name => {
      await title.tap();
      const textbox = page.getByRole("textbox", { name: "Deck name" });
      await textbox.fill(name);
      await textbox.press("Enter");
      await page.waitForFunction(value => document.querySelector("#listmain .decklist-title-text")?.textContent === value, name);
    };
    const name = "The Restless Horde and its Long Commander Title";
    await rename(name);
    await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal(await title.innerText(), name);
    assert.equal(await layout.evaluate(node => node.scrollWidth <= node.clientWidth + 1), true);
    await page.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();
    await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
    await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();
    const analysis=page.locator("main.analysis-compact");
    const rowsByRole=analysis.locator(".analysis-compact-role");
    assert.equal(await rowsByRole.count(),6);
    const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run=>run.manual).at(-1));
    assert.deepEqual(await rowsByRole.locator("b").allTextContents(),["ramp","draw","removal","wipe","stax","protection"].map(key=>String(saved.engine.roleCounts[key])));
    assert.equal(await analysis.locator(".analysis-curve-column").count(),7);
    await page.getByRole("button",{name:"All roles",exact:true}).tap();
    const allRoles=page.locator("#analysis-roles");
    await allRoles.locator(":scope > summary").tap();
    const resources=allRoles.locator(".analysis-role-group").filter({hasText:"Resources"});
    await resources.locator(":scope > summary").tap();
    const draw=resources.locator("details.analysis-role").filter({hasText:/Card draw/i});
    await draw.locator(":scope > summary").tap();
    const rows=draw.locator("button[data-card]");
    await rows.first().waitFor();
    assert.equal(await rows.count(), saved.engine.roleCardNames.draw.length);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1)), saved,
      "reading card roles must never change the saved analysis");
    const group=draw.locator(".analysis-artwork-group");
    assert.ok(await group.locator(".directory-grid").count());
    await group.getByRole("button",{name:"List view",exact:true}).tap();
    assert.ok(await group.locator(".directory-list").count());
    await overview();
    await layout.waitFor();
    assert.equal(await layout.locator("#anrating").count(),0);
    await layout.locator('[data-card="ghoulcaller-gisa"]').first().tap();
    await page.locator(".viewer").waitFor();
    await page.keyboard.press("Escape");
    if (process.env.EVERCRAFT_OVERVIEW_SHOTS) await page.screenshot({
      path: path.join(process.env.EVERCRAFT_OVERVIEW_SHOTS, (useWebKit ? "webkit" : "chromium") + "-" + width + "-overview.png")
    });
    await page.locator(".viewer").waitFor({state:"detached"});
    await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5), deck=state.decks.gisa;
      state.decks.overviewNew={...deck,id:"overviewNew",name:"New synthetic draft",cards:{"ghoulcaller-gisa":1},runs:[],pr:{},notes:[],status:"draft"};
      deck.cards.swamp=(deck.cards.swamp||0)+6;
      localStorage.setItem("ec5",JSON.stringify(state));
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await layout.locator("#subtotal").getByText("106",{exact:true}).waitFor();
    assert.equal(await layout.locator(".overview-ratings").count(),0,"Historical scores must not be displayed as current");
    await page.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();
    await page.getByText("Previous analysis preserved",{exact:true}).waitFor();
    assert.equal(await page.locator("#anrating").count(),0);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run=>run.manual).at(-1).score),saved.score);
    await page.goto(server.base+"#/deck/overviewNew");
    await layout.getByText("New synthetic draft",{exact:true}).waitFor();
    assert.equal(await layout.locator("#subtotal").innerText(),"1");
    assert.equal(await layout.locator(".overview-ratings").count(),0);
    assert.deepEqual(errors, []);
    console.log((useWebKit ? "webkit" : "chromium") + " " + width +
      ": Overview actions, cover accessibility, long inline rename persistence, staged analysis and traced role counts passed.");
  } finally { await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1 });
