const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const worker = process.env.EVERCRAFT_TEST_SW || join(__dirname, "../sw.js");
const source = readFileSync(worker, "utf8");
const scope = "https://fixture.invalid/evercraft/";
const exactArtwork = "https://cards.scryfall.io/large/front/a/b/ab.jpg";
const exactPrinting = "https://api.scryfall.com/cards/qa/12?format=image&version=large";
const flush = () => new Promise(resolve => setImmediate(resolve));

function artworkWorker({ rejectWrite = false, launchArtwork } = {}) {
  const handlers = new Map();
  const cached = new Map();
  let stream;
  let networkCalls = 0;
  let now = 0;
  let finishWrite;
  const writeGate = new Promise(resolve => { finishWrite = resolve; });

  runInNewContext(source, {
    self: { registration: { scope }, addEventListener: (type, fn) => handlers.set(type, fn) },
    location: new URL(scope),
    URL, Response,
    caches: { async open(name) {
      return {
        async match(key) {
          if (name === "ec5-launch-art-v1" && launchArtwork && key.url === exactArtwork) {
            return new Response(launchArtwork, { headers: { "Content-Type": "image/jpeg" } });
          }
          const hit = cached.get(key.url ?? key);
          return name === "ec5-card-art-v1" && hit ? hit.clone() : undefined;
        },
        async put(key, response) {
          const body = await response.arrayBuffer();
          await writeGate;
          if (rejectWrite) throw new Error("fixture cache quota");
          cached.set(key, new Response(body, { headers: response.headers }));
        },
        async keys() { return []; },
      };
    } },
    async fetch() {
      networkCalls++;
      return new Response(new ReadableStream({ start(controller) { stream = controller; } }), {
        headers: { "Content-Type": "image/jpeg" },
      });
    },
  }, { filename: worker });

  return {
    get networkCalls() { return networkCalls; },
    request(url) {
      const result = {};
      handlers.get("fetch")({
        request: { method: "GET", destination: "image", url },
        respondWith(promise) {
          result.response = Promise.resolve(promise).then(response => {
            result.headersAt = now;
            return response;
          });
        },
        waitUntil(promise) { result.persisted = Promise.resolve(promise); },
      });
      return result;
    },
    async advance(time, action) {
      now = time;
      action?.();
      await flush();
    },
    send(text) { stream.enqueue(new TextEncoder().encode(text)); },
    end() { stream.close(); },
    finishWrite,
  };
}

for (const url of [exactArtwork, exactPrinting]) {
  test(`exact artwork streams and stays deduplicated during cache writes: ${new URL(url).host}`, async t => {
    const worker = artworkWorker();
    const first = worker.request(url);
    await worker.advance(0);
    const simultaneous = worker.request(url);
    await worker.advance(100, () => worker.send("first "));
    const headersAtFirstChunk = first.headersAt;
    let firstChunk;
    if (headersAtFirstChunk !== undefined) {
      const reader = (await first.response).body.getReader();
      firstChunk = new TextDecoder().decode((await reader.read()).value);
      reader.releaseLock();
    }
    await worker.advance(400, () => { worker.send("last"); worker.end(); });
    const duringWrite = worker.request(url);
    await worker.advance(600, worker.finishWrite);
    await Promise.all([first.persisted, simultaneous.persisted, duringWrite.persisted]);
    const warm = worker.request(url);
    const warmResponse = await warm.response;
    const responses = await Promise.all([simultaneous.response, duringWrite.response]);
    t.diagnostic(`response headers at ${first.headersAt} ms, cache committed at 600 ms, ${worker.networkCalls} upstream request(s)`);
    assert.equal(headersAtFirstChunk, 0, "headers must be available before the download or cache write completes");
    assert.equal(firstChunk, "first ");
    for (const response of [...responses, warmResponse]) {
      assert.equal(response.headers.get("content-type"), "image/jpeg");
      assert.equal(await response.text(), "first last");
    }
    assert.equal(worker.networkCalls, 1);
  });
}

test("cache write failure leaves the exact artwork usable and the next request can retry", async () => {
  const worker = artworkWorker({ rejectWrite: true });
  const first = worker.request(exactArtwork);
  await worker.advance(0);
  await worker.advance(100, () => { worker.send("art"); worker.end(); worker.finishWrite(); });
  assert.equal(await (await first.response).text(), "art");
  await first.persisted;
  const second = worker.request(exactArtwork);
  await worker.advance(200, () => {});
  worker.send("art");
  worker.end();
  assert.equal(await (await second.response).text(), "art");
  assert.equal(worker.networkCalls, 2);
});

test("existing launch artwork bypasses the network and retains its exact bytes", async () => {
  const worker = artworkWorker({ launchArtwork: "warm art" });
  assert.equal(await (await worker.request(exactArtwork).response).text(), "warm art");
  assert.equal(worker.networkCalls, 0);
});
