const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width, height: 844 }, serviceWorkers: "block" });
      await context.route("https://api.scryfall.com/**", route => route.abort());
      await context.addInitScript(() => {
        if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } }));
      });
      const page = await context.newPage();
      await page.goto(base + "#/decks");
      for (const name of ["", "My Zombie Deck"]) {
        await page.getByRole("button", { name: "New Deck", exact: true }).tap();
        await page.getByRole("button", { name: /Build from scratch/ }).tap();
        const sheet = page.getByRole("dialog", { name: "Build from scratch" });
        const create = sheet.getByRole("button", { name: "Create deck" });
        assert.equal(await create.isEnabled(), false);
        const search = sheet.getByRole("searchbox");
        assert.equal(await search.evaluate(el => getComputedStyle(el).fontSize), "16px");
        if (name) await sheet.locator("#ndname").fill(name);
        const area=await search.boundingBox();
        await search.fill("doom");
        await search.fill("Ghoulcaller");
        assert.deepEqual(await search.boundingBox(),area);
        assert.equal(await search.evaluate(el=>document.activeElement===el),true);
        await sheet.getByRole("button", { name: /Ghoulcaller Gisa/ }).tap();
        await sheet.getByRole("button", { name: /Remove Ghoulcaller Gisa/ }).tap();
        assert.equal(await create.isEnabled(), false);
        await sheet.getByRole("button", { name: /Ghoulcaller Gisa/ }).tap();
        await create.tap();
        await page.waitForURL(/#\/list\/d/);
        await page.getByRole("button", { name: "Add Cards", exact: true }).waitFor();
        const deck = await page.evaluate(() => JSON.parse(localStorage.getItem("ec5")).decks[location.hash.split("/")[2]]);
        assert.equal(deck.name, name || "Ghoulcaller Gisa Deck");
        assert.deepEqual(deck.cards, { "ghoulcaller-gisa": 1 });
        await page.getByRole("button", { name: "Scan cards", exact: true }).tap();
        const scanner=page.getByRole("dialog",{name:"Scan a card"});
        await scanner.getByText("1 / 100 cards saved",{exact:true}).waitFor();
        await scanner.getByRole("button",{name:"Close scanner"}).tap();
        await scanner.waitFor({state:"detached"});
        await page.getByRole("button", { name:"Add Cards", exact:true }).tap();
        const adder=page.getByRole("dialog",{name:"Add cards"});
        const addSearch=adder.getByRole("searchbox");
        const done=adder.getByRole("button",{name:"Back to decklist"});
        await page.setViewportSize({width,height:460});
        await addSearch.focus();
        assert.equal(await addSearch.evaluate(el=>getComputedStyle(el).fontSize),"16px");
        const [searchTop,doneTop]=await Promise.all([addSearch.boundingBox(),done.boundingBox()]);
        assert.ok(doneTop.y+doneTop.height<=460);
        await addSearch.fill("Sol Ring");
        await adder.locator('[data-addpick="sol-ring"] .sr-t').tap();
        await adder.getByText("2 / 100").waitFor();
        assert.deepEqual(await addSearch.boundingBox(),searchTop);
        assert.deepEqual(await done.boundingBox(),doneTop);
        await done.tap();
        await adder.waitFor({state:"detached"});
        await page.setViewportSize({width,height:844});
        await page.goto(base + "#/decks");
      }
      await context.close();
      console.log(width + "px: offline commander lookup, remove and reselect, direct editor entry, optional title and repeat creation");
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
