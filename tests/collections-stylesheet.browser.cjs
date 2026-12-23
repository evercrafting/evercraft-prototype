/* Read-only phone browser proof of the exact shell link and approved Collections CSS. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

const html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("collections/binder-preview.css");
const link = html.match(/<link rel="stylesheet" href="collections\/binder-preview\.css" integrity="sha256-[A-Za-z0-9+/]+={0,2}">/);
assert(link, "Retain the actual shell stylesheet link and integrity attribute");
const correct = "sha256-" + crypto.createHash("sha256").update(css).digest("base64");
assert(link[0].includes(correct));
const wrong = "sha256-" + crypto.createHash("sha256").update("deliberately incorrect CSS bytes").digest("base64");

(async () => {
  const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";
  const browser = await (engine === "webkit" ? webkit : chromium).launch(engine === "webkit" ? {} : {
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM || undefined, args: ["--no-sandbox"]
  });
  try {
    const context = await browser.newContext({ ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"], serviceWorkers: "block" });
    for (const good of [false, true]) {
      const page = await context.newPage();
      await page.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== "https://evercraft.invalid") return route.abort();
        if (url.pathname === "/collections/binder-preview.css") return route.fulfill({ contentType: "text/css", body: css });
        if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html><meta name=viewport content=\"width=device-width,initial-scale=1\">" +
          (good ? link[0] : link[0].replace(correct, wrong)) + '<main id="collections-preview"><h1>Collections QA fixture</h1><button type="button">Open binder</button></main>' });
        return route.abort();
      });
      await page.goto("https://evercraft.invalid/", { waitUntil: "load" });
      const result = await page.evaluate(() => {
        const link = document.querySelector('link[rel="stylesheet"]');
        const root = document.getElementById("collections-preview");
        const button = root.querySelector("button");
        return { loaded: !!link.sheet, count: link.sheet?.cssRules.length || 0,
          background: getComputedStyle(root).backgroundColor, minHeight: getComputedStyle(button).minBlockSize };
      });
      if (good) {
        assert(result.loaded && result.count > 0, "Browser must apply exact stylesheet bytes");
        assert.equal(result.background, "rgb(16, 16, 16)");
        assert.equal(result.minHeight, "44px");
      } else {
        assert(!result.loaded && result.count === 0, "Browser must reject an incorrect integrity pin");
        assert.notEqual(result.background, "rgb(16, 16, 16)");
      }
      console.log(engine, good ? "correct-pin accepted" : "wrong-pin rejected", result);
      await page.close();
    }
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
