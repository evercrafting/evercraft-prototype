const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8404/";

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const name of ["iPhone 13", "Pixel 7"]) {
      const context = await browser.newContext({ ...devices[name], serviceWorkers: "block", reducedMotion: name === "iPhone 13" ? "reduce" : "no-preference" });
      await context.route(url => url.origin !== new URL(base).origin, route =>
        new URL(route.request().url()).hostname==="cards.scryfall.io"?
          route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"}):route.abort());
      await context.addInitScript(() => {
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
        window.playtestMotion=[];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (frames, options) {
          if (this.matches(".pt-console,.pt-hand,.pt-hand .pt-c img"))
            window.playtestMotion.push({ frames, options, imageWidth: this instanceof HTMLImageElement ? this.naturalWidth : null });
          return animate.call(this,frames,options);
        };
        const decode = HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode = function () {
          if (window.holdHand && this.closest('.pt-dealing[data-i="6"]'))
            return new Promise(resolve => {
              (window.waitingHand ||= []).push(() => resolve(decode.call(this)));
            });
          return decode.call(this);
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      const tap = label => page.getByRole("button", { name: label, exact: true }).tap();
      const count = zone => page.locator('.pt-c[data-z="'+zone+'"]');
      const readDeck = () => page.evaluate(() => JSON.parse(localStorage.ec5).decks.gandalf.cards);

      await page.goto(base + "#/play/gandalf");
      await page.getByRole("heading", { name: "Opening hand" }).waitFor();
      const saved = await readDeck();
      assert.equal(await count("h").count(), 0);
      await page.evaluate(() => { window.holdHand = true; });
      await tap("Draw seven");
      await page.waitForFunction(() => window.waitingHand?.length === 1);
      await page.waitForTimeout(550); // Exceed the previous partial-deal timeout.
      assert.equal(await page.locator(".pt-dealing").count(), 7);
      assert.equal(await page.evaluate(()=>window.playtestMotion.filter(step=>step.imageWidth!==null).length),0);
      assert.equal(await page.locator(".pt-dealing img").first().evaluate(image => getComputedStyle(image).visibility), "hidden");
      const cardSizes = await count("h").evaluateAll(cards => cards.map(card => card.getBoundingClientRect().width));
      await page.evaluate(() => { window.holdHand = false; window.waitingHand.forEach(release => release()); });
      await page.waitForFunction(() => !document.querySelector(".pt-dealing"));
      const motion=await page.evaluate(()=>window.playtestMotion);
      if(name==="iPhone 13")assert.equal(motion.length,0,"reduced motion skips the panel and card animations");
      else{
        assert.ok(motion.some(step=>step.frames[0].height&&step.frames[1].height),"opening hand animates its height");
        const deals=motion.filter(step=>step.frames[0].transform);
        assert.deepEqual(deals.map(step=>step.options.delay),[72,120,168,216,264,312,360]);
        assert.ok(deals.every(step=>step.frames.length===2&&step.imageWidth>0&&step.frames[1].transform==="translate3d(0,0,0) rotate(0deg) scale(1)"));
      }
      assert.deepEqual(await count("h").evaluateAll(cards => cards.map(card => card.getBoundingClientRect().width)), cardSizes);
      const illustratedCard = count("h").filter({ has: page.locator("img.cardimg") }).first();
      await illustratedCard.tap();
      await page.locator(".lb").waitFor();
      await tap("Close enlarged card");
      await tap("Redraw seven");
      assert.equal(await count("h").count(), 7);
      await page.waitForFunction(() => !document.querySelector(".pt-dealing"));
      await tap("Free mulligan");
      await page.waitForFunction(() => !document.querySelector(".pt-dealing"));
      await tap("Mulligan");
      await page.waitForFunction(() => !document.querySelector(".pt-dealing"));
      await tap("Keep & play");
      await count("h").first().tap();
      await tap("Bottom 1 of 1");
      await page.getByRole("heading", { name: "Goldfish table" }).waitFor();
      assert.equal(await count("h").count(), 7, "bottom one, then draw on turn 1");
      await page.waitForFunction(() => !document.querySelector(".pt-dealing"));

      await count("h").first().tap();
      await tap("Play to battlefield");
      assert.equal(await count("b").count(), 1);
      await count("b").first().tap();
      await tap("Tap selected");
      assert.equal(await page.locator(".pt-tapped").count(), 1);
      await tap("Lose 1 life");
      assert.equal(await page.locator(".pt-stats dd").last().innerText(), "39");
      await tap("Next turn · draw");
      assert.equal(await page.locator(".pt-tapped").count(), 0);
      await tap("Cast commander");
      assert.equal(await count("b").count(), 2);
      await count("b").last().tap();
      await tap("To graveyard");
      await page.getByText("Graveyard · 1", { exact: true }).waitFor();
      await tap("Return to command zone");
      await page.getByText("Commander tax +2", { exact: true }).waitFor();
      await tap("Restart");
      assert.equal(await count("h").count(), 0);
      assert.equal(await count("b").count(), 0);
      assert.equal(await page.locator(".pt-stats dd").last().innerText(), "40");
      await tap("Draw seven");
      await page.waitForFunction(() => !document.querySelector(".pt-dealing"));
      assert.equal(await count("h").count(),7);
      assert.deepEqual(await readDeck(), saved);
      assert.deepEqual(errors, []);
      console.log(name + ": opening hand, image gate, redraw, London mulligan, goldfish turns, commander, restart, and saved deck integrity passed.");
      await context.close();
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
