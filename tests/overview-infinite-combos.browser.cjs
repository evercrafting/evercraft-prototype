const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

const { useLocalLibrary } = require("./support/local-home-screen.cjs");

async function assertChipLayout(chip) {
  await chip.waitFor();await chip.scrollIntoViewIfNeeded();
  const sizing = await chip.evaluate(button=>{
    const r=button.getBoundingClientRect(),center=r.x+r.width/2;
    return {height:r.height,width:r.width,contained:r.left>=0&&r.right<=innerWidth,
      label:button.textContent.trim(),fits:button.scrollWidth<=button.clientWidth+1,
      hitTop:document.elementFromPoint(center,r.top+4)?.closest("button")===button,
      hitBottom:document.elementFromPoint(center,r.bottom-4)?.closest("button")===button};
  });
  assert(sizing.height>=44&&sizing.width>=44&&sizing.contained&&sizing.fits&&sizing.label,JSON.stringify(sizing));
  assert(sizing.hitTop&&sizing.hitBottom,"the real reviewed-combo button receives touch across its full target");
}

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8276/";
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    for (const width of [320, 390, 412]) {
      const context = await browser.newContext({
        ...devices[width === 412 ? "Pixel 7" : "iPhone 13"], viewport: { width, height: 844 },
        reducedMotion: "reduce", serviceWorkers: "block",
      });
      await context.route("**/*", route =>
        new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
      // Provide fixture card metadata before the application reads the saved deck on reload.
      await context.route("**/data5.js?*", async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()) + `
          window.EC5.cards["sanguine-bond"] ||= {s:"sanguine-bond",n:"Sanguine Bond",tl:"Enchantment",ci:["B"],mv:5};
          window.EC5.cards["exquisite-blood"] ||= {s:"exquisite-blood",n:"Exquisite Blood",tl:"Enchantment",ci:["B"],mv:5};
        ` });
      });
      await useLocalLibrary(context, "Combo chip QA");
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      await page.goto(base + "#/synergy/gandalf");
      await page.locator('.deck-locked[data-readiness-view="synergy"]').waitFor();
      assert.equal(await page.locator(".infinite-combo-chip").count(), 0);
      // The legacy Upgrades readiness route retains the reviewed-combo control.
      await page.goto(base + "#/upgrades/gandalf");
      const badge = page.getByRole("button", { name: "Infinite combos No reviewed matches" });
      await assertChipLayout(badge);
      await badge.tap();
      const sheet = page.getByRole("dialog", { name: "Infinite combos" });
      assert.match(await sheet.innerText(), /No documented infinite combos/);
      await sheet.getByRole("button", { name: "Close", exact: true }).tap();
      assert(await badge.evaluate(element => element === document.activeElement));
      assert.equal(await sheet.count(), 0);
      await page.evaluate(() => {
        const state = JSON.parse(localStorage.ec5);
        const variant = EvercraftComboCheck.snapshot.variants.find(item => item.id === "690-3966");
        for (const part of variant.parts) {
          const slug = part.name.toLowerCase().replace(/[^a-z\d -]/g, "").replaceAll(" ", "-");
          state.decks.gandalf.cards[slug] = 1;
          state.decks.gandalf.pr ||= {};
          const art = slug === "sanguine-bond" ? "gandalf-the-white" : "sol-ring";
          state.decks.gandalf.pr[slug] = { normal: "img/" + art + ".webp", large: "img/" + art + "-lg.webp" };
        }
        localStorage.ec5 = JSON.stringify(state);
      });
      await page.reload();
      const found = page.getByRole("button", { name: "Infinite combos Found" });
      const saved = await page.evaluate(() => localStorage.ec5);
      await assertChipLayout(found);
      await found.tap();
      await sheet.getByRole("heading", { name: "Sanguine Bond + Exquisite Blood" }).waitFor();
      assert.match(await sheet.innerText(), /Infinite lifeloss/);
      assert.match(await sheet.innerText(), /Start by gaining life/);
      await sheet.getByText("How it loops", { exact: true }).tap();
      assert(await sheet.getByText(/That life loss triggers Exquisite Blood/).isVisible());
      assert.equal(await sheet.getByRole("link").count(), 0);
      const originalUrl = page.url();
      for (const name of ["Sanguine Bond", "Exquisite Blood"]) {
        const card = sheet.getByRole("button", { name: "Enlarge " + name });
        const image = card.locator("img");
        const art = name === "Sanguine Bond" ? "gandalf-the-white" : "sol-ring";
        assert.equal(await image.getAttribute("src"), "img/" + art + ".webp");
        await card.tap();
        const enlarged = page.getByRole("dialog", { name: "Enlarged card: " + name });
        await enlarged.waitFor();
        assert.equal(await enlarged.getByRole("img", { name, exact: true }).getAttribute("src"), "img/" + art + "-lg.webp");
        await enlarged.getByRole("button", { name: "Close enlarged card" }).tap();
        await enlarged.waitFor({ state: "detached" });
        assert(await card.evaluate(element => element === document.activeElement));
        assert.equal(page.url(), originalUrl);
        assert(await sheet.getByText(/That life loss triggers Exquisite Blood/).isVisible());
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await sheet.getByRole("button", { name: "Close", exact: true }).tap();
      assert(await found.evaluate(element => element === document.activeElement));
      assert.equal(await page.evaluate(() => localStorage.ec5), saved);
      await context.close();
    }
    console.log("Full-size touch target, and infinite combo empty and matched states, in-app steps, saved artwork, enlargement, focus return and saved deck preservation passed at 320px, 390px and 412px.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
