const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

function card(name, overrides = {}) {
  return {
    id: name, oracle_id: name, name, type_line: "Artifact", set: "lci", set_name: "Lost Caverns of Ixalan",
    collector_number: "1", finishes: ["nonfoil"], legalities: { commander: "legal" },
    mana_cost: "", cmc: 0, oracle_text: "", color_identity: [], prices: {}, ...overrides,
  };
}

const isWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const giada = card("Giada, Font of Hope", { type_line: "Legendary Creature — Angel", color_identity: ["W"] });
const tokenArt = "https://cards.scryfall.io/normal/import-token.png";
const token = card("Imported Test Token", { id: "import-token", type_line: "Token Artifact", image_uris: { normal: tokenArt } });
const signet = card("Arcane Signet", { set: "eld", collector_number: "331", finishes: ["nonfoil", "foil"],
  all_parts: [{ id: token.id, name: token.name, type_line: token.type_line, component: "token" }] });

const nonfoilSignet = { ...signet, id: "signet-nonfoil", collector_number: "332", finishes: ["nonfoil"] };

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await (isWebKit ? webkit.launch({ executablePath: process.env.EC_WEBKIT }) : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({ ...devices[isWebKit ? "iPhone 13" : "Pixel 7"], viewport: { width, height: 844 }, serviceWorkers: "block" });
      await context.addInitScript(() => {
        window.EvercraftAccount = { localAccess: () => true };
        if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } }));
      });
      await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { configurable: true, value: true }));
      let offline = true;
      let hold;
      let tokenArtRequests = 0;
      await context.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin){const req=route.request(),u=new URL(req.url()),root=process.cwd(),rootUrl=new URL(base),p=require("node:path"),fs=require("node:fs");if(req.method()!=="GET"||u.origin!==rootUrl.origin||!u.pathname.startsWith(rootUrl.pathname))return route.abort();let name=u.pathname.slice(rootUrl.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";const file=p.resolve(root,name);return file.startsWith(root+p.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?route.continue():route.abort();}
        if (url.pathname === "/cards/collection") {
          const ids = route.request().postDataJSON().identifiers;
          if (hold && ids.some(id => id.set === "snc")) return hold(route);
          if (offline) return route.abort();
          const data = [];
          if (ids.some(entry => entry.id === token.id)) data.push(token);
          if (ids.some(entry => entry.name === giada.name)) data.push(giada);
          if (ids.some(entry => entry.set === "eld" && entry.collector_number === "331")) data.push(signet);
          if (ids.some(entry => entry.set === "eld" && entry.collector_number === "332")) data.push(nonfoilSignet);
          return route.fulfill({ json: { data } });
        }
        if (url.href === tokenArt) {
          tokenArtRequests++;
          return route.fulfill({ path: require("node:path").join(__dirname, "../icon-192.png") });
        }
        if (url.pathname === "/cards/named") return route.fulfill({ status: 404, json: { object: "error" } });
        return route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await page.goto(base + "#/decks");
      await page.getByRole("button", { name: "New Deck", exact: true }).tap();
      await page.getByRole("button", { name: /^Import Deck\b/i }).tap();
      const input = page.getByLabel("Paste your decklist", { exact: true });
      assert.equal(await input.evaluate(element => getComputedStyle(element).fontSize), "16px");
      const check = page.getByRole("button", { name: "Import Deck", exact: true });
      const list = "1 Giada, Font of Hope (Commander)\n101x Plains\n1 Arcane Signet (ELD) 331 *F*\nSideboard (1)\n1 Invented Sideboard Card";
      await input.fill(list);
      await check.tap();
      await page.getByText("Card lookup interrupted", { exact: true }).waitFor();
      const retry = page.getByRole("button", { name: "Retry lookup" });
      assert.deepEqual(await retry.evaluate(el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.borderTopColor,el.getBoundingClientRect().height]}),["rgb(41, 42, 44)","rgba(0, 0, 0, 0)",44]);
      assert.equal(await input.inputValue(), list);

      offline = false;
      await page.getByRole("button", { name: "Retry lookup" }).tap();
      await page.waitForURL(/#\/list\/i/);
      await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
      await page.locator('[data-token-name="Imported Test Token"] img').waitFor({ state: "attached" });
      await page.waitForFunction(() => performance.getEntriesByName("https://cards.scryfall.io/normal/import-token.png").length);
      assert.ok(tokenArtRequests > 0, "start token art loading without opening or scrolling to Tokens");
      const draftId = await page.evaluate(() => location.hash.split("/")[2]);
      await page.goto(base + "#/import");
      await input.fill(list.replace("101x", "98x"));
      assert.equal(await page.getByRole("button", { name: "Import as draft" }).count(), 0);
      await check.tap();
      await page.waitForURL(/#\/list\/i/);
      const stored = await page.evaluate(() => {
        const state = JSON.parse(localStorage.getItem("ec5"));
        return state.decks[location.hash.split("/")[2]];
      });
      const draft = await page.evaluate(id => JSON.parse(localStorage.getItem("ec5")).decks[id], draftId);
      assert.equal(draft.status, "draft");
      assert.equal(Object.values(draft.cards).reduce((total, count) => total + count), 103);
      assert.equal(stored.status, "complete");
      assert.equal(Object.values(stored.cards).reduce((total, count) => total + count), 100);
      assert.deepEqual(stored.cmd, ["giada-font-of-hope"]);
      assert.equal(stored.pr["arcane-signet"].finish, "foil");
      assert.equal(stored.pr["arcane-signet"].cn, "331");
      assert.deepEqual(stored.runs, []);
      await page.getByRole("button",{name:"Scan cards",exact:true}).tap();
      const scanner=page.getByRole("dialog",{name:"Scan a card"});
      await scanner.getByText("100 / 100 cards saved",{exact:true}).waitFor();
      await scanner.getByRole("button",{name:"Review deck"}).tap();
      await scanner.waitFor({state:"detached"});

      await page.goto(base + "#/import");
      const warnedList = list.replace("101x", "98x").replace("331 *F*", "332 *F*");
      const beforeReview = await page.evaluate(() => JSON.parse(localStorage.ec5).decks);
      await input.fill(warnedList);
      await check.tap();
      await page.getByText("1 printing or finish note", { exact: true }).tap();
      await page.getByText("Arcane Signet · Requested finish unavailable", { exact: true }).waitFor();
      const confirm = page.locator('button[data-a="psave"]');
      await confirm.scrollIntoViewIfNeeded();
      const panel=page.locator(".import-review");
      assert.deepEqual(await panel.evaluate(el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.borderTopColor]}),["rgb(28, 30, 33)","rgba(0, 0, 0, 0)"]);
      const summaries=await panel.locator("details>summary").evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().height));
      assert(summaries.length>=2&&summaries.every(h=>h>=44),JSON.stringify(summaries));
      if(process.env.EVERCRAFT_ENTRY_SHOTS)await page.screenshot({path:process.env.EVERCRAFT_ENTRY_SHOTS+"/import-"+width+".png"});
      const edit=panel.getByRole("button",{name:"Edit list",exact:true});
      assert.deepEqual(await edit.evaluate(el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.borderTopColor,el.getBoundingClientRect().height]}),["rgb(41, 42, 44)","rgba(0, 0, 0, 0)",44]);
      assert.equal(await input.inputValue(), warnedList);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.ec5).decks), beforeReview, "review must not write");
      const appearance = await confirm.evaluate(el => {
        const box = el.getBoundingClientRect(), cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, edge: cs.borderTopColor, h: box.height, w: box.width,
          hit: el.contains(document.elementFromPoint(box.x + box.width/2, box.y + box.height/2)) };
      });
      assert.equal(appearance.bg, "rgb(52, 65, 60)", JSON.stringify(appearance));
      assert(appearance.hit && appearance.w >= 44 && appearance.h >= 44, JSON.stringify(appearance));
      await confirm.tap();
      await page.waitForURL(/#\/list\/i/);
      const reviewed = await page.evaluate(() => {
        const id = location.hash.split("/")[2], decks = JSON.parse(localStorage.ec5).decks;
        const deck = decks[id];
        delete decks[id];
        return { deck, decks };
      });
      assert.deepEqual(reviewed.decks, beforeReview, "only the new deck may be written");
      assert.equal(reviewed.deck.status, "complete");
      assert.equal(reviewed.deck.pr["arcane-signet"].cn, "332");
      assert.equal(reviewed.deck.pr["arcane-signet"].finish, "nonfoil");

      await page.goto(base + "#/import");
      await input.fill("1 Giada, Font of Hope\n249 Plains");
      await check.tap();
      await page.getByRole("button", { name: "Giada, Font of Hope", exact: true }).tap();
      await page.waitForURL(/#\/list\/i/);
      await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
      const large = await page.evaluate(() => JSON.parse(localStorage.getItem("ec5")).decks[location.hash.split("/")[2]]);
      assert.equal(large.status, "draft");
      assert.equal(Object.values(large.cards).reduce((total, count) => total + count), 250);

      await page.goto(base + "#/import");
      await input.fill("1 Giada, Font of Hope [Commander] (SNC) 14\n99 Plains");
      let release;
      let requestStarted;
      const observed = new Promise(resolve => { requestStarted = resolve; });
      hold = route => {
        requestStarted();
        return new Promise(resolve => {
          release = () => route.fulfill({ json: { data: [giada] } }).then(resolve);
        });
      };
      await check.tap();
      await observed;
      await input.fill("1 Sol Ring");
      await release();
      assert.equal(await page.locator("#pprev").innerText(), "");
      assert.equal(await input.inputValue(), "1 Sol Ring");
      console.log(width + "px: New Deck entry, direct editor import, 103 and 250 card drafts, exact foil, lookup retry, and stale-result protection verified");
      await context.close();
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
