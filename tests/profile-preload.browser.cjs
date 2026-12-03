const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const context = await browser.newContext({ ...devices["iPhone 13"], reducedMotion, serviceWorkers: "block" });
      const requested = new Set();
      const ids = new Map();
      let stallAvatar = false;
      await context.addInitScript(() => {
        if (!localStorage.getItem("ec5")) {
          localStorage.setItem("ec5", JSON.stringify({
            session: { name: "QA" }, profile: { name: "QA", avatarGiphyId: "qa-avatar", bannerGiphyId: "qa-banner" },
          }));
        }
      });
      await context.route("https://api.giphy.com/v1/gifs/**", route => {
        const id = new URL(route.request().url()).pathname.split("/").pop();
        ids.set(id, (ids.get(id) || 0) + 1);
        if (stallAvatar && id === "qa-avatar") return route.abort();
        const source = "https://media.giphy.com/qa/" + id;
        return route.fulfill({ json: { data: { images: {
          original: { url: source + "-original.gif" },
          fixed_width: { url: source + "-small.gif" },
          original_still: { url: source + "-still.png" },
        } } } });
      });
      await context.route("https://media.giphy.com/qa/**", async route => {
        const url = route.request().url();
        requested.add(url.split("/").pop());
        await route.fulfill({ path: path.join(__dirname, url.endsWith(".png") ? "../icon-192.png" : "../img/profile/ember.gif"),
          headers: { "Access-Control-Allow-Origin": "*" } });
      });
      const page = await context.newPage();
      await page.goto(base + "#/home");
      await page.waitForFunction(() => {
        const entries = performance.getEntriesByType("resource");
        const api = entries.find(entry => entry.name.includes("/v1/gifs/qa-avatar"));
        const app = entries.find(entry => new URL(entry.name).pathname.endsWith("/app.js"));
        return api && app && api.startTime < app.responseEnd;
      });
      const suffixes = reducedMotion === "reduce" ? ["qa-avatar-still.png", "qa-banner-still.png"] :
        ["qa-avatar-small.gif", "qa-avatar-still.png", "qa-banner-original.gif"];
      await page.waitForFunction(files => files.every(file =>
        performance.getEntriesByName("https://media.giphy.com/qa/" + file).length), suffixes);
      assert.deepEqual([...requested].sort(), suffixes.sort());
      for (let visit = 0; visit < 2; visit++) {
        await page.getByRole("link", { name: "Profile: QA" }).tap();
        await page.waitForFunction(() => Array.from(document.querySelectorAll(".profile-header img"))
          .filter(img => img.complete && img.naturalWidth > 0).length === 2);
        assert.equal(ids.get("qa-avatar"), 1);
        assert.equal(ids.get("qa-banner"), 1);
        await page.getByRole("link", { name: "Home", exact: true }).first().tap();
      }
      if(reducedMotion==="no-preference"){
        await page.evaluate(()=>{
          const state=JSON.parse(localStorage.getItem("ec5"));
          delete state.session;
          localStorage.setItem("ec5",JSON.stringify(state));
        });
        await page.goto(base + "?qa=signin#/signin");
        await page.waitForFunction(()=>performance.getEntriesByType("resource").some(entry=>entry.name.includes("/qa-avatar-small.gif")));
        await page.getByRole("button",{name:"Continue with Google"}).tap();
        await page.waitForFunction(()=>{
          const img=document.querySelector(".nav-avatar img");
          return img?.complete&&img.naturalWidth;
        });
        assert.equal(ids.get("qa-avatar"),2);
      }
      const poster = await page.waitForFunction(() => {
        const cached=JSON.parse(localStorage.getItem("evercraft.avatar-first-frame.v1")||"null");
        return cached?.id==="qa-avatar" && cached.data;
      }).then(handle=>handle.jsonValue());
      stallAvatar=true;
      await page.goto(base + "?qa=offline-avatar#/home");
      const avatar=page.locator(".nav-avatar img");
      await avatar.waitFor();
      assert.equal(await avatar.getAttribute("src"),poster);
      assert(await avatar.evaluate(img=>img.complete&&img.naturalWidth>0));
      await page.getByRole("link",{name:"Decks",exact:true}).tap();
      assert.equal(await avatar.getAttribute("src"),poster);
      console.log(reducedMotion + ": saved first frame survived a reload with GIPHY blocked");
      await context.close();
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
