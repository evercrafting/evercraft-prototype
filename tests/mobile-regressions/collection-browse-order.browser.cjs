// Browser regression for large collection browse ordering.
// Loads the shipped module in Chromium and WebKit and compares name and
// quantity order, including the 512-row optimized path, with the prior comparator.
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

const root = process.cwd();
const mime = { ".mjs": "text/javascript", ".js": "text/javascript", ".html": "text/html" };

(async () => {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<!doctype html><title>collection browse</title>");
      return;
    }
    const file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { "content-type": mime[path.extname(file)] || "application/octet-stream" });
    res.end(fs.readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  // Each release shard installs only its own engine, so run the engine the
  // shard assigns (EVERCRAFT_QA_ENGINE); run both when invoked locally.
  const shardEngine = process.env.EVERCRAFT_QA_ENGINE;
  const engines = [
    ["chromium", () => chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox", "--disable-background-networking"] })],
    ["webkit", () => webkit.launch()],
  ].filter(([name]) => !shardEngine || name === shardEngine);
  if (!engines.length) throw Error("Unknown EVERCRAFT_QA_ENGINE: " + shardEngine);
  try {
    for (const [name, launch] of engines) {
      const browser = await launch();
      try {
        const page = await browser.newPage();
        await page.goto(origin + "/");
        const result = await page.evaluate(async () => {
          const { collectionBrowseRows } = await import("/collections/binder-preview.mjs");
          const uuid = (n) => "60000000-0000-4000-8000-" + n.toString(16).padStart(12, "0");
          const finishes = ["nonfoil", "foil", "etched"];
          const cards = [], metas = new Map();
          for (let i = 0; i < 640; i++) {
            const printing = uuid((i % 160) + 1);
            const row = Object.freeze({
              printing, oracle: uuid((i % 40) + 10001), set: "tst", collector: String((i % 160) + 1),
              language: "en", finish: finishes[i % 3], binder: "b" + (i % 8), group: uuid(i + 20000),
              quantity: (i % 5) + 1, condition: null,
            });
            cards.push(row);
            if (i % 17) metas.set(printing, {
              id: printing, oracle_id: row.oracle, set: row.set, collector_number: row.collector,
              lang: "en", games: ["paper"], finishes, image: "https://example.invalid/" + i + ".png",
              name: ["Æther", "Aether", "Card " + String(i % 40).padStart(3, "0")][i % 3],
            });
          }
          const identity = (card) => JSON.stringify([card.printing, card.finish, card.binder, card.group ?? null]);
          const label = (card, meta) => typeof meta?.name === "string" && meta.name ? meta.name : card.printing;
          const reference = (rows, order) => rows.slice().sort(([a, m], [b, n]) =>
            (order === "quantity" ? b.quantity - a.quantity : 0) ||
            label(a, m).localeCompare(label(b, n)) ||
            identity(a).localeCompare(identity(b)));
          const describe = (id) => metas.get(id);
          const failures = [];
          for (const count of [511, 512, 513, 640]) {
            const selected = Object.freeze(cards.slice(0, count));
            for (const order of ["name", "quantity"]) {
              const actual = collectionBrowseRows(selected, describe, { all: true, order });
              const resolved = selected.map((card) => [card, describe(card.printing)]);
              const want = reference(resolved, order);
              const same = actual.length === want.length && actual.every((row, i) => row[0] === want[i][0]);
              if (!same) failures.push(count + " " + order);
              if (new Set(actual.map(([card]) => card)).size !== count) failures.push(count + " " + order + " duplicates");
            }
          }
          return { failures, sample: collectionBrowseRows(Object.freeze(cards), describe, { all: true }).length };
        });
        assert.deepEqual(result.failures, [], name + " order mismatch");
        assert.equal(result.sample, 640);
        console.log(name, "large collection browse order matches prior comparator");
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
