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
    const names = ["Ellivere of the Wild Court", "Chrome Host Seedshark", "Awakening Zone"];
    const [role, incubator, spawn] = names.map(name => fixtures[name].tokens[0]);
    const catalog = new Map(names.flatMap(name => {
      const { id, tokens } = fixtures[name];
      return [[id, { id: "producer-" + id, oracle_id: id, name,
        all_parts: name === "Awakening Zone" ? [] : tokens.map(token => ({ ...token, component: "token" })) }],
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
      if (url.pathname === "/cards/search" && url.searchParams.get("q")?.includes('!"Eldrazi Spawn"')) {
        return route.fulfill({ json: { data: [spawn], has_more: false } });
      }
      if (url.href === spawn.image_uris.normal) return route.fulfill({status:404});
      if (url.hostname === "cards.scryfall.io") {
        return route.fulfill({ path: path.join(__dirname, "../icon-192.png") });
      }
      return route.abort();
    });
    await context.addInitScript(() => {
      window.__EC5_LOCAL_DECK_MODE = true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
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
    const eldrazi = page.locator('#sec-Tokens [data-token-name="Eldrazi Spawn"]');
    await eldrazi.scrollIntoViewIfNeeded();
    await page.waitForFunction(source=>[...document.querySelectorAll('#sec-Tokens [data-token-name="Eldrazi Spawn"] img')]
      .some(image=>image.src===source&&image.naturalWidth>0),spawn.image_uris.small);
    assert.equal(await eldrazi.count(), 1);
    await eldrazi.getByRole("button",{name:"Enlarge Eldrazi Spawn token"}).tap();
    await page.locator(".lb img").first().waitFor();
    assert.deepEqual(errors, []);
    console.log("390 px browser: exact Role/Incubator face art and switching, plus Eldrazi Spawn catalog recovery and same-print image fallback.");

    const installed = await browser.newContext();
    const shell = await installed.newPage();
    await shell.goto(base + "#/home");
    await shell.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
    await shell.reload();
    await shell.waitForFunction(() => navigator.serviceWorker.controller && performance.getEntriesByType("resource")
      .some(entry=>new URL(entry.name).pathname.endsWith("/app.js")));
    const cache = await shell.evaluate(async () => {
      const versions = await caches.keys();
      const app = performance.getEntriesByType("resource")
        .map(entry => new URL(entry.name)).find(url => url.pathname.endsWith("/app.js"));
      const combo = [...document.scripts].find(script => new URL(script.src || location.href).pathname.endsWith("/combo-snapshot.js"));
      for (const version of versions) {
        const urls = (await (await caches.open(version)).keys()).map(request => request.url);
        if (urls.includes(app?.href) && urls.includes(combo?.src)) return { version, urls, app: app.href };
      }
      return {};
    });
    assert(cache.version);
    assert(cache.urls.some(url => /\/combo-snapshot\.js\?v=/.test(url)));
    assert(cache.urls.includes(cache.app));
    console.log("Service worker took control and cached matching application and combo snapshot assets.");
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
