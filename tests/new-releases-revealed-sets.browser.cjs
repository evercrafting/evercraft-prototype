const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const width = Number(process.env.EVERCRAFT_QA_WIDTH || (wk ? 390 : 412));
const shotDir = process.env.EVERCRAFT_REVEALED_SETS_SHOTS;
const products = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/official-products.json"), "utf8"));

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const browser = await (wk ? webkit.launch() : chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.EVERCRAFT_QA_CHROMIUM }));
  try {
    const desktop = width >= 1024;
    const ctx = await browser.newContext({
      ...(desktop ? {} : devices[wk ? "iPhone 13" : "Pixel 7"]),
      viewport: { width, height: desktop ? 900 : 844 },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      timezoneId: "America/Chicago",
      reducedMotion: "reduce"
    });
    await useLocalLibrary(ctx, "Revealed sets QA");
    await ctx.addInitScript(value => {
      localStorage.setItem("ec5-official-products-v1", JSON.stringify(value));
    }, products);
    await ctx.route(url => url.origin !== new URL(host.base).origin, route => {
      const href = route.request().url();
      if (/^https:\/\/images\.ctfassets\.net\/s5n2t79q9icq\//.test(href)) return route.continue();
      const id = /([a-f0-9-]{36})\.[a-z]+(?:$|\?)/i.exec(href)?.[1];
      const file = id && path.join(process.cwd(), "img/upcoming", id + ".webp");
      if (file && fs.existsSync(file)) return route.fulfill({ path: file, contentType: "image/webp" });
      if (/^https:\/\/cards\.scryfall\.io\//.test(href)) return route.continue();
      return route.abort();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", error => {
      if (/access control checks|Failed to load resource/i.test(error.message)) return;
      errors.push(error.message);
    });

    await page.clock.setFixedTime(new Date("2026-12-22T18:00:00Z"));
    await page.goto(host.base + "#/new", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "New Releases", exact: true }).waitFor();
    await page.locator(".magic-expansion-row").waitFor();
    await page.getByRole("heading", { name: /Recently Revealed/ }).waitFor();
    assert.equal(await page.getByRole("heading", { name: "New Printings", exact: true }).count(), 0);
    assert.equal(await page.locator(".magic-printings").count(), 0);

    const tabs = page.locator(".magic-preview-set-tab");
    await tabs.first().waitFor();
    const labels = await tabs.locator("b").allInnerTexts();
    assert.equal(labels[0], "All");
    assert.ok(labels.includes("Nauctis"), JSON.stringify(labels));
    assert.ok(labels.includes("Marvel"), JSON.stringify(labels));
    assert.equal(await page.locator(".magic-preview-set-tab-all").getAttribute("aria-selected"), "true");

    const banners = page.locator(".magic-preview-set-banner");
    assert.ok(await banners.count() >= 2);
    assert.match(await banners.nth(0).innerText(), /NEW CARDS/);
    assert.match(await banners.nth(0).innerText(), /Nauctis: The Sunken Realm/);
    assert.match(await banners.nth(0).innerText(), /Releases/);
    assert.equal(await page.locator(".magic-preview-group-heading h3").count(), await banners.count());

    const names = page.locator(".magic-preview-results.directory-grid .directory-card-name");
    await names.first().waitFor();
    await page.locator(".magic-preview-set-tab img").first().waitFor();
    const marvelArt = await page.evaluate(() => {
      const tab = [...document.querySelectorAll(".magic-preview-set-tab")].find(node => node.textContent.trim() === "Marvel");
      const banner = [...document.querySelectorAll(".magic-preview-set-banner")].find(node => /Marvel/.test(node.textContent));
      const tabImg = tab?.querySelector("img");
      const bannerImg = banner?.querySelector("img");
      const nauTab = [...document.querySelectorAll(".magic-preview-set-tab")].find(node => node.textContent.trim() === "Nauctis")?.querySelector("img");
      const nauBanner = [...document.querySelectorAll(".magic-preview-set-banner")].find(node => /Nauctis/.test(node.textContent))?.querySelector("img");
      return {
        tab: tabImg?.currentSrc || "",
        banner: bannerImg?.currentSrc || "",
        tabW: tabImg?.naturalWidth || 0,
        bannerW: bannerImg?.naturalWidth || 0,
        tabCss: tabImg?.getBoundingClientRect().width || 0,
        bannerCss: bannerImg?.getBoundingClientRect().width || 0,
        nauTab: nauTab?.currentSrc || "",
        nauBanner: nauBanner?.currentSrc || "",
        nauTabW: nauTab?.naturalWidth || 0,
        nauBannerW: nauBanner?.naturalWidth || 0
      };
    });
    assert.match(marvelArt.tab, /img\/releases\/mdd-gargantos\.webp/, JSON.stringify(marvelArt));
    assert.match(marvelArt.banner, /img\/releases\/mdd-gargantos\.webp/, JSON.stringify(marvelArt));
    assert.doesNotMatch(marvelArt.tab, /img\/upcoming\/|hvueoaernjqlb338|mdd-darkhold/);
    assert.doesNotMatch(marvelArt.banner, /img\/upcoming\/|hvueoaernjqlb338|mdd-darkhold/);
    assert.ok(marvelArt.tabW >= 626 && marvelArt.bannerW >= 626, "Marvel tab and banner must use high-resolution art " + JSON.stringify(marvelArt));
    assert.ok(marvelArt.tabW >= marvelArt.tabCss, "Marvel tab art must stay at least as wide as the tab " + JSON.stringify(marvelArt));
    assert.ok(marvelArt.bannerW >= Math.min(marvelArt.bannerCss, 626), "Marvel banner art must not fall back to a thumbnail " + JSON.stringify(marvelArt));
    assert.match(marvelArt.nauTab, /nau-salinae/, JSON.stringify(marvelArt));
    assert.match(marvelArt.nauBanner, /nau-salinae/, JSON.stringify(marvelArt));
    assert.ok(marvelArt.nauTabW >= 1920 && marvelArt.nauBannerW >= 1920, "Nauctis tab and banner must use the 1920px Salinae art " + JSON.stringify(marvelArt));
    const nameFit = await names.evaluateAll(nodes => nodes.slice(0, 6).map(node => {
      const style = getComputedStyle(node);
      const bold = node.querySelector("b");
      return {
        nowrap: style.whiteSpace === "nowrap" && getComputedStyle(bold).whiteSpace === "nowrap",
        overflow: style.overflow === "hidden" && style.textOverflow === "ellipsis",
        height: bold.getBoundingClientRect().height,
        line: parseFloat(getComputedStyle(bold).lineHeight) || 16
      };
    }));
    assert.ok(nameFit.every(row => row.nowrap && row.overflow && row.height <= row.line + 4), JSON.stringify(nameFit));

    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      await page.locator(".magic-preview-set-banner img").first().waitFor({ state: "visible" }).catch(() => {});
      await page.evaluate(() => {
        const screen = document.querySelector(".magic-screen");
        const heading = document.querySelector(".magic-preview-heading");
        screen.scrollTop += heading.getBoundingClientRect().top - 72;
      });
      await page.screenshot({ path: path.join(shotDir, (wk ? "webkit" : "chromium") + "-" + width + "-top.png"), scale: "css" });
    }

    const marvel = page.getByRole("tab", { name: "Marvel", exact: true });
    if (desktop) await marvel.click();
    else await marvel.tap();
    await page.waitForFunction(() => document.querySelector('.magic-preview-set-tab[aria-selected="true"] b')?.textContent === "Marvel");
    assert.equal(await page.locator(".magic-preview-set-tab-all").evaluate(node => getComputedStyle(node).backgroundColor !== "rgb(243, 239, 231)"), true);
    const scrolled = await page.evaluate(() => {
      const screen = document.querySelector(".magic-screen");
      const tabs = document.querySelector(".magic-preview-set-tabs");
      const banner = [...document.querySelectorAll(".magic-preview-set-banner")].find(node => /Marvel/.test(node.textContent));
      const header = document.querySelector(".bar") || document.querySelector("header");
      return {
        tabTop: tabs.getBoundingClientRect().top,
        tabBottom: tabs.getBoundingClientRect().bottom,
        headerBottom: header.getBoundingClientRect().bottom,
        bannerTop: banner.getBoundingClientRect().top,
        sticky: getComputedStyle(tabs).position,
        scroll: screen.scrollTop
      };
    });
    assert.equal(scrolled.sticky, "sticky");
    assert.ok(scrolled.scroll > 40, JSON.stringify(scrolled));
    assert.ok(Math.abs(scrolled.tabTop - scrolled.headerBottom) < 18, JSON.stringify(scrolled));
    assert.ok(scrolled.bannerTop >= scrolled.tabBottom - 2, JSON.stringify(scrolled));
    assert.ok(scrolled.bannerTop - scrolled.tabBottom < 12, "set banner should land just below the pinned tabs " + JSON.stringify(scrolled));
    const landedCards = await page.evaluate(() => {
      const tabs = document.querySelector(".magic-preview-set-tabs");
      const banner = [...document.querySelectorAll(".magic-preview-set-banner")].find(node => /Marvel/.test(node.textContent));
      const cards = [...banner.parentElement.querySelectorAll(".directory-card")].slice(0, 3).map(card => card.getBoundingClientRect().top);
      return { tabBottom: tabs.getBoundingClientRect().bottom, cards };
    });
    assert.ok(landedCards.cards.every(top => top >= landedCards.tabBottom - 1), "Marvel cards must sit fully below the pinned tabs " + JSON.stringify(landedCards));

    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, (wk ? "webkit" : "chromium") + "-" + width + "-scrolled.png"), scale: "css" });
    }

    await page.evaluate(() => { document.querySelector(".magic-screen").scrollTop += 180; });
    const pinned = await page.evaluate(() => {
      const tabs = document.querySelector(".magic-preview-set-tabs");
      const header = document.querySelector(".bar") || document.querySelector("header");
      const frost = document.querySelector("#app>.primary-header-frost");
      return {
        tabTop: tabs.getBoundingClientRect().top,
        headerBottom: header.getBoundingClientRect().bottom,
        frostBg: frost ? getComputedStyle(frost).backgroundColor : "",
        tabBg: getComputedStyle(tabs).backgroundColor
      };
    });
    assert.ok(Math.abs(pinned.tabTop - pinned.headerBottom) < 18, JSON.stringify(pinned));
    assert.match(pinned.frostBg, /rgba?\(16,\s*16,\s*16(?:,\s*1)?\)/, JSON.stringify(pinned));
    assert.equal(pinned.tabBg, "rgb(16, 16, 16)");

    const activate = async locator => desktop ? locator.click() : locator.tap();
    await activate(page.getByRole("tab", { name: "All", exact: true }));
    await activate(page.getByRole("button", { name: "Preview list view" }));
    assert.ok(await page.locator(".magic-preview-results.directory-list").count());
    await activate(page.getByRole("button", { name: "Preview grid view" }));
    assert.equal(await page.getByRole("link", { name: "See all revealed cards" }).count(), 0);
    assert.ok(await page.locator(".magic-expansion-schedule").count());
    assert.match(page.url(), /#\/new(?:\/previews)?$/);
    await page.locator(".magic-preview-set-banner").first().waitFor();
    assert.equal(await page.locator(".magic-printings").count(), 0);

    await page.locator(".magic-preview-results .directory-card").last().waitFor();
    const clearance = await page.evaluate(() => {
      const screen = document.querySelector(".magic-screen");
      screen.scrollTop = screen.scrollHeight;
      const card = [...document.querySelectorAll(".magic-preview-results .directory-card")].at(-1);
      const dock = document.querySelector("#dock .cap") || document.querySelector("#dock");
      return {
        ok: card.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top + 1,
        cardBottom: card.getBoundingClientRect().bottom,
        dockTop: dock.getBoundingClientRect().top
      };
    });
    assert.ok(clearance.ok, "last revealed card must clear the bottom dock " + JSON.stringify(clearance));

    const card = page.locator(".magic-preview-results [data-cxpick]").first();
    await activate(card);
    await page.locator("body>.cdsheet").waitFor();
    await activate(page.getByRole("button", { name: "Close card detail" }));
    await page.locator("body>.cdsheet").waitFor({ state: "detached" });

    await page.goto(host.base + "#/cards", { waitUntil: "domcontentloaded" });
    await activate(page.getByRole("tab", { name: "New Printings", exact: true }));
    await page.getByRole("tab", { name: "New Printings", exact: true, selected: true }).waitFor();
    assert.ok(await page.locator(".directory-card").count() > 0);

    await page.goto(host.base + "#/new/printings", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "New Printings", exact: true }).waitFor();

    const dock = await page.locator("#dock .cap a, #dock .cap button").allInnerTexts();
    assert.deepEqual(dock.map(text => text.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 5), ["Home", "Decks", "Explore", "Forge", "Cards"]);

    assert.deepEqual(errors, []);

    const motion = await browser.newContext({
      ...(desktop ? {} : devices[wk ? "iPhone 13" : "Pixel 7"]),
      viewport: { width, height: desktop ? 900 : 844 },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      timezoneId: "America/Chicago",
      reducedMotion: "no-preference"
    });
    await useLocalLibrary(motion, "Revealed sets motion QA");
    await motion.addInitScript(value => {
      localStorage.setItem("ec5-official-products-v1", JSON.stringify(value));
    }, products);
    await motion.route(url => url.origin !== new URL(host.base).origin, route => {
      const href = route.request().url();
      if (/^https:\/\/images\.ctfassets\.net\/s5n2t79q9icq\//.test(href)) return route.continue();
      const id = /([a-f0-9-]{36})\.[a-z]+(?:$|\?)/i.exec(href)?.[1];
      const file = id && path.join(process.cwd(), "img/upcoming", id + ".webp");
      if (file && fs.existsSync(file)) return route.fulfill({ path: file, contentType: "image/webp" });
      if (/^https:\/\/cards\.scryfall\.io\//.test(href)) return route.continue();
      return route.abort();
    });
    const motionPage = await motion.newPage();
    await motionPage.goto(host.base + "#/new", { waitUntil: "domcontentloaded" });
    await motionPage.locator(".magic-preview-set-tab").first().waitFor();
    await motionPage.evaluate(() => {
      const screen = document.querySelector(".magic-screen");
      const heading = document.querySelector(".magic-preview-heading");
      screen.scrollTop += heading.getBoundingClientRect().top - 72;
    });
    const startScroll = await motionPage.evaluate(() => document.querySelector(".magic-screen").scrollTop);
    if (desktop) await motionPage.getByRole("tab", { name: "Marvel", exact: true }).click();
    else await motionPage.getByRole("tab", { name: "Marvel", exact: true }).tap();
    await motionPage.waitForTimeout(90);
    const midScroll = await motionPage.evaluate(() => document.querySelector(".magic-screen").scrollTop);
    await motionPage.waitForFunction(start => {
      const screen = document.querySelector(".magic-screen");
      const tabs = document.querySelector(".magic-preview-set-tabs");
      const banner = [...document.querySelectorAll(".magic-preview-set-banner")].find(node => /Marvel/.test(node.textContent));
      return screen.scrollTop > start + 40 && Math.abs(banner.getBoundingClientRect().top - tabs.getBoundingClientRect().bottom) < 12;
    }, startScroll, { timeout: 2000 });
    const endScroll = await motionPage.evaluate(() => document.querySelector(".magic-screen").scrollTop);
    assert.ok(midScroll > startScroll + 8 && midScroll < endScroll - 8, "set tab scroll should glide instead of snapping " + JSON.stringify({ startScroll, midScroll, endScroll }));
    const tabMotion = await motionPage.locator(".magic-preview-set-tab-all").evaluate(node => getComputedStyle(node).transitionDuration);
    assert.notEqual(tabMotion, "0s");

    async function sampleSwitch(tabName) {
      return motionPage.evaluate(async name => {
        const screen = document.querySelector(".magic-screen");
        const tab = [...document.querySelectorAll(".magic-preview-set-tab")].find(node => node.textContent.trim() === name);
        const samples = [];
        const start = performance.now();
        tab.click();
        await new Promise(resolve => {
          const tick = now => {
            samples.push(screen.scrollTop);
            if (now - start < 700) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        return samples;
      }, tabName);
    }
    function assertContinuous(label, samples) {
      const deltas = samples.slice(1).map((y, i) => y - samples[i]);
      const moving = deltas.map((dy, i) => ({ dy, i })).filter(row => Math.abs(row.dy) >= 1);
      assert.ok(moving.length >= 4, label + " should move across several frames " + JSON.stringify(deltas));
      const direction = Math.sign(moving[0].dy);
      for (let i = moving[0].i + 1; i < moving.at(-1).i; i++) {
        const dy = deltas[i];
        if (Math.abs(dy) >= 1) assert.equal(Math.sign(dy), direction, label + " reversed mid-glide " + JSON.stringify({ i, deltas }));
        const jumped = Math.abs(deltas[i + 1] || 0) >= 8;
        assert.ok(!(Math.abs(dy) < 1 && Math.abs(deltas[i - 1]) >= 4 && jumped), label + " stalled and then jumped " + JSON.stringify({ i, deltas }));
      }
    }
    await sampleSwitch("Nauctis");
    await motionPage.waitForTimeout(200);
    assertContinuous("down to Marvel", await sampleSwitch("Marvel"));
    assertContinuous("up to Nauctis", await sampleSwitch("Nauctis"));
    assertContinuous("down to Marvel again", await sampleSwitch("Marvel"));
    assertContinuous("up to All", await sampleSwitch("All"));
    await motion.close();

    console.log((wk ? "WebKit" : "Chromium"), width, "revealed-set tabs, banners, printings removal, captions, dock clearance PASS");
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
