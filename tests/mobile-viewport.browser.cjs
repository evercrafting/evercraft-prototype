const assert = require("node:assert/strict");
const { chromium, devices, webkit } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const useWebKit = process.env.EVERCRAFT_MOBILE_ENGINE === "webkit";
const only = process.env.EVERCRAFT_MOBILE_CASE;

async function main() {
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"],
  }));
  try {
    const profiles = ["iPhone SE", "iPhone 13", "iPhone 13 landscape"];
    if (!useWebKit) profiles.push("Pixel 7");
    for (const profile of profiles) {
      const context = await browser.newContext({ ...devices[profile], reducedMotion: "reduce", serviceWorkers: "block" });
      await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
      await context.addInitScript(() => {
        window.__EC5_LOCAL_DECK_MODE = true;
        localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "Mobile QA" } });

        // Emulate the viewport changes that a keyboard sends to the page.
        // This does not open a physical keyboard or assert iOS window routing.
        const viewport = new EventTarget();
        viewport.height = window.visualViewport?.height || window.innerHeight;
        viewport.offsetTop = 0;
        viewport.scale = 1;
        Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
        window.setKeyboardViewport = (height, top, scale = 1) => {
          viewport.height = height ?? document.documentElement.clientHeight;
          viewport.offsetTop = top;
          viewport.scale = scale;
          viewport.dispatchEvent(new Event("resize"));
          viewport.dispatchEvent(new Event("scroll"));
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(base + "#/home");
      await page.locator("#home-title").waitFor();
      await page.evaluate(() => window.setKeyboardViewport(null, 0));
      const observations = {};

      if ((!only || only === "safe-area") && !useWebKit && profile.endsWith("landscape")) {
        const cdp = await context.newCDPSession(page);
        await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { left: 44, right: 44, top: 0, bottom: 21 } });
        await page.getByRole("button", { name: "Open menu" }).tap();
        const drawer = page.getByRole("dialog", { name: "Menu" });
        const safe = await drawer.evaluate(el => {
          const probe = document.createElement("span");
          probe.style.paddingLeft = "env(safe-area-inset-left)";
          el.append(probe);
          const result = {
            inset: parseFloat(getComputedStyle(probe).paddingLeft),
            logoLeft: el.querySelector(".dr-top img").getBoundingClientRect().left,
          };
          probe.remove();
          return result;
        });
        assert.equal(safe.inset, 44, "Chromium applied the synthetic landscape safe area");
        assert(safe.logoLeft >= safe.inset, "drawer starts in the safe area: " + JSON.stringify(safe));
        observations.drawer = safe;
        await drawer.getByRole("button", { name: "Close menu" }).tap();
        await drawer.waitFor({ state: "detached" });
      }

      if (!only || only === "fonts") {
        await page.goto(base + "#/tools/stack");
        assert.equal(await page.locator("#stkap").evaluate(el => getComputedStyle(el).fontSize), "16px");
        await page.goto(base + "#/play/gisa");
        await page.getByText("Trial swaps & notes", { exact: true }).tap();
        assert.equal(await page.locator("#ptnote").evaluate(el => getComputedStyle(el).fontSize), "16px");
        await page.goto(base + "#/settings");
        // Deck Preferences replaced the old native select with a radio group.
        await page.getByRole("link", { name: /^Deck analysis & recommendations/ }).tap();
        const budget = page.getByRole("group", { name: "Upgrade budget" });
        const radio = budget.getByRole("radio", { name: "$20", exact: true });
        await radio.waitFor();
        const hitArea = await radio.boundingBox();
        assert(hitArea.width >= 44 && hitArea.height >= 44, "upgrade budget uses a reachable 44px control");
      }

      if (!only || only === "keyboard") {
        await page.goto(base + "#/profile/edit");
        await page.locator(".banner-mark").tap();
        await page.getByRole("button", { name: "Add from GIPHY" }).tap();
        const sheet = page.locator(".sheet.profile-menu");
        const input = sheet.getByRole("searchbox", { name: "Search GIPHY" });
        await input.focus();
        await page.evaluate(() => window.setKeyboardViewport(document.documentElement.clientHeight - 36, 0));
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await sheet.evaluate(el=>el.classList.contains("sheet-keyboard")),false,"A small browser toolbar change is not a keyboard");
        await page.evaluate(() => window.setKeyboardViewport(230, 32));
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const geometry = await sheet.evaluate(el => ({
          top: el.getBoundingClientRect().top,
          bottom: el.getBoundingClientRect().bottom,
          submitBottom: el.querySelector('button[type="submit"]').getBoundingClientRect().bottom,
          focusKept: el.querySelector("input") === document.activeElement,
          visibleTop: visualViewport.offsetTop,
          visibleBottom: visualViewport.offsetTop + visualViewport.height,
        }));
        assert(geometry.top >= geometry.visibleTop && geometry.bottom <= geometry.visibleBottom + 1 &&
          geometry.submitBottom <= geometry.visibleBottom && geometry.focusKept,
          "focused sheet and Search must fit the keyboard viewport: " + JSON.stringify(geometry));

        observations.keyboard = geometry;
        await page.evaluate(() => window.setKeyboardViewport(230, 55));
        await page.waitForFunction(() => Math.abs(document.querySelector(".sheet.profile-menu").getBoundingClientRect().bottom - 285) < 1);
        // A zoomed visual viewport should keep the browser's normal layout mapping.
        await page.evaluate(() => window.setKeyboardViewport(230, 55, 2));
        await page.waitForFunction(() => !document.querySelector(".sheet.profile-menu").classList.contains("sheet-keyboard"));
        await page.evaluate(() => window.setKeyboardViewport(230, 32));
        await page.waitForFunction(() => document.querySelector(".sheet.profile-menu").classList.contains("sheet-keyboard"));
        await input.blur();
        await page.evaluate(() => window.setKeyboardViewport(null, 0));
        await page.waitForFunction(() => {
          const panel = document.querySelector(".sheet.profile-menu");
          return Math.abs(panel.getBoundingClientRect().bottom - document.documentElement.clientHeight) < 1;
        });
        await sheet.getByRole("button", { name: "Close" }).tap();
        await sheet.waitFor({ state: "detached" });
      }

      if (!only) {
        for (const [route, content] of [["home", "#home-title"], ["cards", "#cq"], ["tools", ".tools-hub"],
          ["tools/ask", "#rqq"], ["import", "#ptext"], ["list/gisa", "#listmain"], ["settings", ".settings-hub"]]) {
          await page.goto(base + "#/" + route);
          await page.locator(content).waitFor();
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route + " must fit the screen");
        }
      }
      assert.deepEqual(errors, []);
      console.log(`${profile} (${useWebKit ? "WebKit" : "Chromium"}): mobile viewport checks passed.`, JSON.stringify(observations));
      await context.close();
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
