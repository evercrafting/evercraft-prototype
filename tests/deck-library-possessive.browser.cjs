const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

async function main() {
  const server = await serveHomeScreen(() => process.cwd());
  const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
  const browser = await (useWebKit ? webkit.launch() :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    for (const [device, width, name] of [
      ["iPhone 13", 320, "Example Long Display Name with fifteen distinct syllables and a long surname"],
      ["iPhone 13", 390, "Renée & D'Angelo"],
      ["Pixel 7", 412, "<b>Chris</b>"],
    ]) {
      const context = await browser.newContext({ ...devices[device], viewport: { width, height: 844 },
        serviceWorkers: "block", reducedMotion: "reduce" });
      await context.route(url => url.origin !== new URL(server.base).origin, route => route.abort());
      await useLocalLibrary(context, "Fixture", { profile: { name } });
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      await page.goto(server.base + "#/decks");
      const heading = page.locator("#deck-library-title");
      await heading.waitFor();
      const display = heading.locator(".deck-library-display-name");
      assert.equal(await display.textContent(), name + "’s");
      assert.equal(await display.locator("*").count(), 0, "Display name is text, never markup");
      assert.equal(await heading.locator(".deck-library-label").textContent(), "Library");
      assert.equal(await heading.evaluate(el=>el.classList.contains("deck-library-name")),true);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      for (const scale of ["100%","200%"]){
        const geometry=await heading.evaluate((node,scale)=>{
          document.documentElement.style.fontSize=scale;
          const art=node.closest(".library-original-art"),image=art?.querySelector("img");
          const A=art?.getBoundingClientRect(),B=node.getBoundingClientRect();
          return art&&{contained:B.top>=A.top&&B.bottom<=A.bottom, ratio:A.width/A.height,
            distance:A.bottom-B.bottom,objectFit:getComputedStyle(image).objectFit,hidden:!!node.closest('[aria-hidden="true"]'),
            titleSize:parseFloat(getComputedStyle(node.querySelector(".deck-library-label")).fontSize),
            nameSize:parseFloat(getComputedStyle(node.querySelector(".deck-library-display-name")).fontSize)};
        },scale);
        assert(geometry?.contained&&Math.abs(geometry.ratio-1.5)<.01&&geometry.distance===0&&geometry.objectFit==="contain"&&!geometry.hidden&&geometry.titleSize>geometry.nameSize,JSON.stringify(geometry));
      }
      await page.reload();
      await heading.waitFor();
      assert.equal(await display.textContent(), name + "’s");
      await context.close();
    }
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await context.route(url => url.origin !== new URL(server.base).origin, route => route.abort());
    await useLocalLibrary(context, "Fixture");
    const page = await context.newPage();
    await page.goto(server.base + "#/decks");
    const display = page.locator(".deck-library-display-name");
    await display.waitFor();
    assert.equal(await display.textContent(), "Your");
    await page.evaluate(() => {
      window.EvercraftAccount = { ...window.EvercraftAccount, localAccess: () => true,
        snapshot: () => ({ state: "signed-in", name: "Chris" }) };
      dispatchEvent(new Event("evercraft:account-changed"));
    });
    assert.equal(await display.textContent(), "Chris’s");
    await context.close();
    console.log("Deck Library possessive, guest fallback, escaping, reload and account refresh passed");
  } finally {
    await browser.close();
    await server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
