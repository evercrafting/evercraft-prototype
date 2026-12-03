const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const fixtures = require("./fixtures/mechanic-tokens.json");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const origin = new URL(base).origin;
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 },
      serviceWorkers: "block", reducedMotion: "reduce" });
    const names = ["Ellivere of the Wild Court", "Chrome Host Seedshark"];
    const [role, incubator] = names.map(name => fixtures[name].tokens[0]);
    const catalog = new Map(names.flatMap(name => {
      const { id, tokens } = fixtures[name];
      return [[id, { id: "producer-" + id, oracle_id: id, name,
        all_parts: tokens.map(token => ({ ...token, component: "token" })) }],
        ...tokens.map(token => [token.id, token])];
    }));
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.pathname === "/cards/collection" && url.hostname === "api.scryfall.com") {
        const { identifiers } = route.request().postDataJSON();
        const data = identifiers.map(id => catalog.get(id.id || id.oracle_id)).filter(Boolean);
        return route.fulfill({ json: { data, not_found: [] } });
      }
      if (url.hostname === "cards.scryfall.io") {
        return route.fulfill({ path: path.join(__dirname, "../icon-192.png") });
      }
      return route.abort();
    });
    await context.addInitScript(() => {
      if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } }));
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "#/list/gandalf");
    await page.locator("#sec-Tokens").waitFor();
    await page.evaluate(entries => {
      const state = JSON.parse(localStorage.getItem("ec5"));
      state.cardDB ||= {};
      for (const { name, id, oracle } of entries) {
        const slug = name.toLowerCase().replace(/[^a-z]+/g, "-");
        state.cardDB[slug] = { s: slug, n: name, oid: id, ot: oracle, tl: "Creature", mv: 4, ci: ["W"], legal: "legal" };
        state.decks.gandalf.cards[slug] = 1;
      }
      localStorage.setItem("ec5", JSON.stringify(state));
    }, names.map(name => ({ name, ...fixtures[name] })));
    await page.reload();
    const virtuous = page.locator('#sec-Tokens [data-token-name="Virtuous"]');
    const seedshark = page.locator('#sec-Tokens [data-token-name="Incubator // Phyrexian"]');
    const front = incubator.card_faces[0].image_uris.normal;
    const back = incubator.card_faces[1].image_uris.normal;
    await virtuous.locator("img").waitFor();
    await seedshark.getByRole("button", { name: "Other face" }).waitFor();
    assert.equal(await virtuous.locator("img").getAttribute("src"), role.image_uris.normal);
    assert.equal(await page.locator('#sec-Tokens [data-token-name*="Monster"]').count(), 0);
    assert.equal(await seedshark.count(), 1);
    assert.equal(await seedshark.locator("img").getAttribute("src"), front);
    await seedshark.getByRole("button", { name: "Other face" }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await seedshark.locator("img").getAttribute("src"), back);
    assert.equal(await seedshark.getByRole("button", { name: "Front face" }).getAttribute("aria-pressed"), "true");
    await seedshark.getByRole("button", { name: "Front face" }).tap();
    assert.equal(await seedshark.locator("img").getAttribute("src"), front);
    assert.deepEqual(errors, []);
    console.log("390 px browser: mocked Scryfall hydration, exact Role/Incubator art URLs, no duplicate or unrelated Role, keyboard and tap face toggling.");

    const installed = await browser.newContext();
    const shell = await installed.newPage();
    await shell.goto(base + "#/home");
    await shell.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
    await shell.reload();
    await shell.waitForFunction(() => navigator.serviceWorker.controller);
    const cache = await shell.evaluate(async () => {
      const appURL = Array.from(document.scripts).map(script => script.src)
        .find(url => url.includes("/app.js?v="));
      const comboURL = Array.from(document.scripts).map(script => script.src)
        .find(url => url.includes("/combo-snapshot.js?v="));
      const versions = (await caches.keys()).filter(name => name.startsWith("ec5.0.mobilepolish"));
      for (const version of versions) {
        const entries = await (await caches.open(version)).keys();
        const urls = entries.map(request => request.url);
        if (appURL && comboURL && urls.includes(appURL) && urls.includes(comboURL)) return version;
      }
      return null;
    });
    assert(cache);
    console.log("Service worker took control and cached matching application and combo snapshot assets.");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
