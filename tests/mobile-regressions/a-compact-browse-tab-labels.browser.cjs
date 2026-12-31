const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const { localDenyProxy, stripNetworkHints } = require("../support/profile-deny-proxy.cjs");

const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const surfaces = [
  { route: "#/new/previews", name: "New Releases", rail: ".magic-tabs",
    entries: [["Upcoming", "Upcoming Sets", "previews"], ["Reveals", "Reveals — Recently Revealed", "revealed"],
      ["Precons", "Commander Precons", "precons"], ["Secret Lair", "Secret Lair", "sl"]] },
  { route: "#/cards", name: "Card Directory", rail: ".directory-tabs",
    entries: [["Recent", "Recently Released", "released"], ["Upcoming", "Upcoming Cards", "upcoming"],
      ["Printings", "New Printings", "printings"], ["Sets", "Sets", "sets"]] }
];
(async () => {
  const host = await serveHomeScreen(() => process.cwd(), {
    transform: (name, bytes) => name === "/index.html" ? stripNetworkHints(bytes.toString()) : bytes
  });
  const deny = await localDenyProxy(host.base);
  const proxy = { ...deny.proxy, bypass: "127.0.0.1,localhost" };
  let browser;
  try {
    browser = await (wk ? webkit.launch({ proxy, executablePath: process.env.WEBKIT_BIN }) :
      chromium.launch({ proxy, executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox", "--disable-dev-shm-usage"] }));
    for (const desktop of [false, true]) {
      const context = await browser.newContext({
        ...(desktop ? {} : devices[wk ? "iPhone 13" : "Pixel 7"]),
        viewport: { width: desktop ? 1024 : 320, height: 844 },
        serviceWorkers: "block"
      });
      try {
        await useLocalLibrary(context, "Compact tabs QA", { prefs: { cxView: "released", cxFits: false } });
        await context.route(url => url.origin !== new URL(host.base).origin, route => route.abort());
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        for (const surface of surfaces) {
          await page.goto(host.base + surface.route, { waitUntil: "domcontentloaded" });
          await page.getByRole("heading", { name: surface.name, exact: true }).waitFor();
          const rail = page.locator(surface.rail);
          const tabs = rail.getByRole("tab");
          await tabs.first().waitFor();
          await page.evaluate(() => document.fonts.ready);
          assert.deepEqual(await tabs.allInnerTexts(), surface.entries.map(e => e[0]));
          for (const [visible, accessible] of surface.entries) {
            const tab = rail.getByRole("tab", { name: accessible, exact: true });
            assert.equal(await tab.count(), 1);
            assert.equal(await tab.innerText(), visible);
            assert.ok(accessible.toLowerCase().includes(visible.toLowerCase()), "visible text is in the accessible name");
          }
          for (const width of desktop ? [1024] : [320, 360, 375, 390, 430, 440]) {
            await page.setViewportSize({ width, height: 844 });
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const metrics = await tabs.evaluateAll(nodes => nodes.map(tab => {
              const box = tab.getBoundingClientRect();
              const track = tab.parentElement.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(tab);
              const rects = [...range.getClientRects()].filter(r => r.width > 0);
              const style = getComputedStyle(tab);
              return { text: tab.textContent, w: box.width, h: box.height, font: parseFloat(style.fontSize),
                lines: new Set(rects.map(r => Math.round(r.top))).size,
                inside: rects.every(r => r.left >= box.left - 1 && r.right <= box.right + 1 &&
                  r.top >= box.top - 1 && r.bottom <= box.bottom + 1),
                whole: box.left >= track.left - 1 && box.right <= track.right + 1 };
            }));
            const label = surface.name + " " + width + "px " + JSON.stringify(metrics);
            assert.equal(metrics.length, 4, label);
            assert(metrics.every(m => m.w >= 44 && m.h >= 44 && m.font >= 13 && m.lines === 1 && m.inside && m.whole), label);
            assert(Math.max(...metrics.map(m => m.h)) - Math.min(...metrics.map(m => m.h)) <= 1, label);
            assert(await rail.evaluate(n => n.scrollWidth <= n.clientWidth + 1), label);
            console.log("PASS", wk ? "WebKit" : "Chromium", surface.name, width, "all labels single-line, visible, readable, touch-safe");
          }
          await page.setViewportSize({ width: desktop ? 1024 : 390, height: 844 });
          for (const [, accessible, key] of surface.entries) {
            const tab = rail.getByRole("tab", { name: accessible, exact: true });
            await (desktop ? tab.click() : tab.tap());
            await tab.and(rail.locator('[aria-selected="true"]')).waitFor();
            assert.equal(await rail.locator('[role="tab"][aria-selected="true"]').count(), 1);
            const panelId = await tab.getAttribute("aria-controls");
            const tabId = await tab.getAttribute("id");
            await page.waitForFunction(({ panelId, tabId }) =>
              document.getElementById(panelId)?.getAttribute("aria-labelledby") === tabId, { panelId, tabId });
            if (surface.name === "New Releases") {
              assert.equal(new URL(page.url()).hash, "#/new/" + key);
              if (key === "revealed") await page.getByRole("heading", { name: /Recently Revealed/ }).waitFor();
            } else if (key === "upcoming" || key === "printings") {
              await page.getByRole("heading", { name: accessible, exact: true }).waitFor();
            }
          }
          const lastTab = rail.getByRole("tab", { name: surface.entries[3][1], exact: true });
          await lastTab.focus();
          await page.keyboard.press("Home");
          const first = rail.getByRole("tab", { name: surface.entries[0][1], exact: true });
          await first.and(rail.locator('[aria-selected="true"]')).waitFor();
          assert(await first.evaluate(n => document.activeElement === n), "keyboard focus returns to the first category");
        }
      } finally { await context.close(); }
    }
  } finally { await browser?.close(); await host.close(); await deny.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
