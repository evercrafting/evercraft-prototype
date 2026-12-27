const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8176/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const [device, width, standalone, inset] of [
      ["iPhone 13", 320, false, 0], ["iPhone 13", 390, true, 0],
      ["iPhone 13", 430, true, 62], ["Pixel 7", 412, false, 0],
    ]) {
      const context = await browser.newContext({ ...devices[device], viewport: { width, height: 844 },
        serviceWorkers: "block", reducedMotion: "reduce" });
      try {
        await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
        await context.addInitScript(({ standalone, inset }) => {
          Object.defineProperty(navigator, "standalone", { value: standalone });
          document.addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("--sat", inset + "px"));
          if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({
            session: { name: "QA" }, profile: { name: "QA", avatar: "brand/evercraft-icon-small-red.svg" },
          });
        }, { standalone, inset });
        const page = await context.newPage();
        await page.goto(base + "#/home");
        const bar = page.locator("#app > .bar");
        await bar.locator(".brand .w").waitFor();
        for (const route of ["home", "decks", "cards"]) {
          await page.goto(base + "#/" + route);
          await bar.locator(".brand .w").waitFor();
          const layout = await bar.evaluate(header => {
            const app = header.parentElement;
            const frost = getComputedStyle(app, "::before");
            const row = header.querySelector(".bar-row");
            const controls = Array.from(row.querySelectorAll(".ib svg, .brand img, .avbtn img, .notify-dot"))
              .filter(node => !node.hidden);
            const clear = controls.every(node => {
              for (let element = node; element; element = element.parentElement) {
                const style = getComputedStyle(element);
                if (style.filter !== "none" || style.backdropFilter !== "none" || Number(style.opacity) !== 1) return false;
              }
              return true;
            });
            return { clear, count: controls.length, first: Math.min(...controls.map(control => control.getBoundingClientRect().top)),
              backdrop: frost.backdropFilter, clickable: frost.pointerEvents === "none",
              frostHeight: parseFloat(frost.height), headerHeight: header.offsetHeight,
              foregroundAboveFrost: Number(getComputedStyle(header).zIndex) > Number(frost.zIndex),
            };
          });
          assert(layout.clear && layout.count >= 5, route);
          assert.match(layout.backdrop, /blur\(10px\)/);
          assert(layout.clickable && layout.foregroundAboveFrost);
          assert.equal(layout.frostHeight, layout.headerHeight);
          if (standalone) {
            assert(layout.first >= inset + 48, "controls clear the native blur at either safe-area inset");
          } else {
            assert(layout.first < 48, "browser tabs retain the usual header height");
          }
          const oldRect = await bar.boundingBox();
          await page.locator("#app > main.screen").evaluate(screen => { screen.scrollTop = 240; });
          assert.deepEqual(await bar.boundingBox(), oldRect);
        }
        assert.equal(await page.locator(".system-status-fill").evaluate(el => getComputedStyle(el).display),
          standalone ? "block" : "none");
        await bar.getByRole("link", { name: "Evercraft home" }).click();
        await page.waitForURL("**/#/home");
        await bar.getByRole("link", { name: /^Profile:/ }).click();
        await page.waitForURL("**/#/profile");
        await page.goto(base + "#/home");
        await bar.getByRole("button", { name: "Open menu" }).click();
        await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Close menu" }).click();
        await bar.getByRole("button", { name: /^Notifications/ }).click();
        await page.getByRole("dialog", { name: "Notifications" }).waitFor();
        await page.goto(base + "#/deck/gisa");
        await bar.getByRole("link", { name: "Decks", exact: true }).waitFor();
        assert.equal(await bar.locator('[data-a="cover"]').count(), 0, "no manual background picture button");
        const buttons = await bar.locator(".ib").evaluateAll(nodes => nodes.map(node => ({
          top: node.querySelector("svg").getBoundingClientRect().top,
          filter: getComputedStyle(node).filter,
        })));
        assert.equal(buttons.length, 1);
        for (const button of buttons) {
          assert.equal(button.filter, "none");
          if (standalone) assert(button.top >= inset + 48, "deck header controls clear the native blur");
        }
        console.log(device + " " + width + "px: sharp foreground, frosted backdrop, scroll, menu and bell passed.");
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
