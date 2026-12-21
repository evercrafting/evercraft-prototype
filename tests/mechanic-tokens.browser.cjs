const assert = require("node:assert/strict");
const path = require("node:path");
const pw = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { devices } = pw;
const browserName = process.env.EVERCRAFT_BROWSER || "chromium";
const fixtures = require("./fixtures/mechanic-tokens.json");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const origin = new URL(base).origin;
  const browser = browserName === "webkit"
    ? await pw.webkit.launch()
    : await pw.chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 },
      serviceWorkers: "block", reducedMotion: "reduce" });
    const names = ["Ellivere of the Wild Court", "Chrome Host Seedshark", "Awakening Zone"];
    const [role, incubator, spawn] = names.map(name => fixtures[name].tokens[0]);
    const mapToken = {
      id: "91613970-c25c-4959-b5b0-b6e2a7657634",
      name: "Map",
      type_line: "Token Artifact — Map",
      oracle_text: "{1}, {T}, Sacrifice this artifact: Target creature you control explores. Activate only as a sorcery. (Reveal the top card of your library.)",
      colors: [],
      image_uris: {
        small: "https://cards.scryfall.io/small/front/9/1/91613970-c25c-4959-b5b0-b6e2a7657634.jpg",
        normal: "https://cards.scryfall.io/normal/front/9/1/91613970-c25c-4959-b5b0-b6e2a7657634.jpg"
      },
      scryfall_uri: "https://scryfall.com/card/tfrc/16/map"
    };
    const miteToken = {
      id: "e5679b6f-4d28-4d04-a81c-b0d9c8e1f001",
      name: "Phyrexian Mite",
      type_line: "Token Artifact Creature — Phyrexian Mite",
      power: "1", toughness: "1", colors: [],
      oracle_text: "Toxic 1\nThis creature can't block.",
      image_uris: {
        small: "https://cards.scryfall.io/small/front/e/5/e5679b6f-4d28-4d04-a81c-b0d9c8e1f001.jpg",
        normal: "https://cards.scryfall.io/normal/front/e/5/e5679b6f-4d28-4d04-a81c-b0d9c8e1f001.jpg"
      },
      scryfall_uri: "https://scryfall.com/card/tone/15/phyrexian-mite"
    };
    const extraProducers = [
      { name: "Get Lost", id: "get-lost-oid", oracle: "Destroy target creature, enchantment, or planeswalker. Its controller creates two Map tokens.", tokens: [mapToken] },
      { name: "Sentinel of the Nameless City", id: "sentinel-oid", oracle: "Vigilance\nWhenever Sentinel of the Nameless City enters or attacks, create a Map token.", tokens: [] },
      { name: "Skrelv's Hive", id: "hive-oid", oracle: "At the beginning of your upkeep, you lose 1 life and create a 1/1 colorless Phyrexian Mite artifact creature token with toxic 1 and \"This creature can't block.\"", tokens: [miteToken] }
    ];
    const catalog = new Map([
      ...names.flatMap(name => {
        const { id, tokens } = fixtures[name];
        return [[id, { id: "producer-" + id, oracle_id: id, name,
          all_parts: name === "Awakening Zone" ? [] : tokens.map(token => ({ ...token, component: "token" })) }],
          ...tokens.map(token => [token.id, token])];
      }),
      ...extraProducers.flatMap(({ name, id, tokens }) => [
        [id, { id: "producer-" + id, oracle_id: id, name, all_parts: tokens.map(token => ({ ...token, component: "token" })) }],
        ...tokens.map(token => [token.id, token])
      ])
    ]);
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
    }, [...names.map(name => ({ name, ...fixtures[name] })), ...extraProducers]);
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
    const mapTile = page.locator('#sec-Tokens [data-token-name="Map"]');
    const miteTile = page.locator('#sec-Tokens [data-token-name="Phyrexian Mite"]');
    await mapTile.scrollIntoViewIfNeeded();
    await mapTile.locator("img").waitFor();
    await miteTile.scrollIntoViewIfNeeded();
    await miteTile.locator("img").waitFor();
    assert.equal(await mapTile.count(), 1, "Map token must never duplicate across all_parts + Oracle fallback");
    assert.equal(await miteTile.count(), 1, "Phyrexian Mite token must never duplicate across all_parts + Oracle fallback");
    for (const tile of [virtuous, seedshark, eldrazi, mapTile, miteTile]) assert.equal(await tile.locator(".tk-ph").count(), 0, "Resolved token must never render a blank placeholder box");
    for (const tile of [mapTile, miteTile]) {
      const loaded = await tile.locator("img").evaluate(img => img.complete && img.naturalWidth > 0);
      assert.equal(loaded, true);
    }
    assert.deepEqual(errors, []);
    console.log("390 px " + browserName + ": exact Role/Incubator face art, Eldrazi Spawn recovery, and zero duplicate/blank Map or Phyrexian Mite tokens.");

    if (browserName !== "chromium") return;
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
