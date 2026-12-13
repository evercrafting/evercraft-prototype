const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

(async () => {
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch() : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"]
  }));
  const server = await serveHomeScreen(() => process.cwd());
  try {
    const width = Number(process.env.EVERCRAFT_OVERVIEW_WIDTH || 320);
    const context = await browser.newContext({
      ...devices[useWebKit ? "iPhone 13" : "Pixel 7"], viewport: { width, height: 820 },
      reducedMotion: "reduce", serviceWorkers: "block"
    });
    await useLocalLibrary(context, "Deck Overview QA");
    await context.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { value: true }));
    await context.route(url => url.origin !== new URL(server.base).origin, route => route.abort());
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
    const artwork = page.getByRole("button", { name: "Choose deck artwork" });
    await artwork.tap();
    const picker = page.getByRole("dialog").filter({ hasText: "Deck cover" });
    await picker.getByRole("button", { name: /Use commander art/ }).waitFor();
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
    await curve.tap();
    await layout.getByText(/Spell-front MDFCs are included/).waitFor();
    await curve.tap();
    await layout.getByRole("button", { name: "Analyze deck", exact: true }).tap();
    await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();
    await overview();
    await layout.getByRole("link", { name: "View analysis", exact: true }).waitFor();
    const roles = layout.getByText("Card roles", { exact: true });
    await roles.tap();
    const draw = layout.locator(".overview-role-metric").filter({ hasText: "Card flow" });
    const saved = await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1));
    assert.equal(Number(await draw.locator("summary b").innerText()), saved.engine.roleCounts.draw);
    await draw.locator("summary").tap();
    const rows=draw.locator("button[data-card]");
    await rows.first().waitFor();
    assert.equal(await rows.count(), saved.engine.roleCardNames.draw.length);
    assert.equal(await rows.first().evaluate(row=>row.getBoundingClientRect().height<=76),true,
      "Blocked exact art must not grow the Overview evidence row");
    if (process.env.EVERCRAFT_OVERVIEW_SHOTS) await page.screenshot({
      path: path.join(process.env.EVERCRAFT_OVERVIEW_SHOTS, (useWebKit ? "webkit" : "chromium") + "-" + width + "-overview.png")
    });
    assert.deepEqual(errors, []);
    console.log((useWebKit ? "webkit" : "chromium") + " " + width +
      ": Overview actions, cover accessibility, long inline rename persistence, staged analysis and traced role counts passed.");
  } finally { await browser.close(); await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1 });
