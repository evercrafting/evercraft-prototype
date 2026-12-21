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
  const server={base:process.env.EVERCRAFT_TEST_URL,close:async()=>{}};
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
    await context.route("**/*",r=>{const req=r.request(),u=new URL(req.url()),root=process.cwd(),rootUrl=new URL(server.base),p=require("node:path"),fs=require("node:fs");if(req.method()!=="GET"||u.origin!==rootUrl.origin||!u.pathname.startsWith(rootUrl.pathname))return r.abort();let name=u.pathname.slice(rootUrl.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";const file=p.resolve(root,name);return file.startsWith(root+p.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.continue():r.abort();});
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const overview = () => page.goto(server.base + "#/deck/gisa", { waitUntil: "domcontentloaded" });
    const layout = page.locator(".deck-overview");
    await overview();
    await layout.getByRole("link", { name: "Edit deck", exact: true }).waitFor();
    assert.match(await layout.getByRole("link", { name: "Edit deck", exact: true }).getAttribute("href"), /#\/list\/gisa$/);
    assert.match(await layout.getByRole("link", { name: "Playtest", exact: true }).getAttribute("href"), /#\/play\/gisa$/);
    assert.equal(await layout.locator(".overview-ratings").count(), 0, "No score before a current manual analysis");
    assert.equal(await layout.getByText("Card roles", { exact: true }).count(), 0);
    assert.equal(await layout.locator(".lay-art~.lay-in .cover-btn").count(), 0);
    const artwork = page.getByRole("button", { name: "Commander artwork" });
    await artwork.tap();
    const picker = page.getByRole("dialog").filter({ hasText: "Commander artwork" });
    await picker.getByText("Follows your selected commander printing", { exact: true }).waitFor();
    await picker.getByRole("button", { name: "Close" }).tap();
    const title = layout.locator(".decklist-title-text");
    const rename = async name => {
      await title.tap();
      const textbox = page.getByRole("textbox", { name: "Deck name" });
      await textbox.fill(name);
      await textbox.press("Enter");
      await page.waitForFunction(value => document.querySelector(".deck-overview .decklist-title-text")?.textContent === value, name);
    };
    const name = "The Restless Horde and its Long Commander Title";
    await rename(name);
    await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal(await title.innerText(), name);
    assert.equal(await layout.evaluate(node => node.scrollWidth <= node.clientWidth + 1), true);
    const curve = layout.getByRole("button", { name: "Mana curve" });
    assert.equal(await curve.getAttribute("aria-expanded"),"true");
    await layout.getByText(/Spell-front MDFCs are included/).waitFor();
    await curve.tap();
    await layout.getByRole("button", { name: "Analyze deck", exact: true }).tap();
    await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();
    await overview();
    await layout.getByRole("link", { name: "View analysis", exact: true }).waitFor();
    const roles = layout.locator(".overview-role-disclosure");
    const rowsByRole = roles.locator(".overview-role-metric>summary");
    const draw = roles.locator(".overview-role-metric").filter({ hasText: "Card flow" });
    assert.equal(await roles.evaluate(node => node.open), true, "role counts must be available without opening a second disclosure");
    assert.equal(await rowsByRole.count(), 6);
    assert.equal(await rowsByRole.filter({ visible: true }).count(), 6);
    const paints=await roles.locator(".overview-role-metric").evaluateAll(nodes=>nodes.map(el=>[getComputedStyle(el).borderTopColor,el.querySelector("summary").getBoundingClientRect().height]));
    assert(paints.length===6&&paints.every(([edge,height])=>edge==="rgba(0, 0, 0, 0)"&&height>=44),JSON.stringify(paints));
    assert.equal(await draw.evaluate(node => node.open), false, "only role counts are visible until the member wants card evidence");
    const saved = await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1));
    assert.equal(Number(await draw.locator("summary b").innerText()), saved.engine.roleCounts.draw);
    await draw.locator("summary").tap();
    const rows=draw.locator("button[data-card]");
    await rows.first().waitFor();
    assert.equal(await rows.count(), saved.engine.roleCardNames.draw.length);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1)), saved,
      "reading card roles must never change the saved analysis");
    // The public move invitation is a real fixed overlay on the branded host.
    // Use an ordinary centered scroll (rather than a forced tap or hiding the notice).
    const rolesSummary=roles.locator(":scope>summary");
    const moveNotice=page.getByRole("region",{name:"EverCraft address"});
    async function hitRoleSummary(){
      if(await moveNotice.isVisible()){
        await rolesSummary.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
        await page.evaluate(()=>new Promise(requestAnimationFrame));
        const state=await rolesSummary.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {hit:el.contains(hit),y:r.y,h:r.height,interceptor:hit?.closest("#ec-move-notice")?.id||null}});
        console.log("Role summary with real move notice after centered scroll:",JSON.stringify(state));
        if(!state.hit){
          assert.equal(state.interceptor,"ec-move-notice","Only the real existing migration invitation may intercept");
          const later=moveNotice.getByRole("button",{name:"Not now",exact:true});
          await later.tap();
          await moveNotice.waitFor({state:"detached"});
          assert(await page.evaluate(()=>Date.now()-Number(localStorage.getItem("evercraft:move:v1:notice-dismissed"))<60000),"Actual dismissal persists");
          await rolesSummary.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
          await page.evaluate(()=>new Promise(requestAnimationFrame));
          assert(await rolesSummary.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),"Real dismissal must expose summary");
        }
      }
      await rolesSummary.tap();
    }
    await hitRoleSummary();
    assert.equal(await roles.evaluate(node => node.open), false, "overview can still be condensed");
    await hitRoleSummary();
    assert.equal(await draw.evaluate(node => node.open), true, "condensing the overview retains individually open evidence");
    const group=draw.locator(".analysis-artwork-group");
    assert.ok(await group.locator(".directory-grid").count());
    await group.getByRole("button",{name:"List view",exact:true}).tap();
    assert.ok(await group.locator(".directory-list").count());
    assert.equal(await layout.locator(".lay-card").count(),1);
    await layout.getByRole("button",{name:"Open Ghoulcaller Gisa",exact:true}).tap();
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
    await layout.locator("#ov-total").getByText("106",{exact:true}).waitFor();
    assert.equal(await layout.locator(".overview-ratings").count(),0,"Historical scores must not be displayed as current");
    assert.match(await layout.locator("#anfix").innerText(),/Previous analysis.*is kept/);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run=>run.manual).at(-1).score),saved.score);
    await page.goto(server.base+"#/deck/overviewNew");
    await layout.getByText("New synthetic draft",{exact:true}).waitFor();
    assert.equal(await layout.getByRole("button",{name:"Mana curve",exact:true}).getAttribute("aria-expanded"),"true");
    assert.equal(await layout.locator(".overview-ratings").count(),0);
    assert.deepEqual(errors, []);
    console.log((useWebKit ? "webkit" : "chromium") + " " + width +
      ": Overview actions, cover accessibility, long inline rename persistence, staged analysis and traced role counts passed.");
  } finally { await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1 });
