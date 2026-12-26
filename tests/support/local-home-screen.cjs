const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const types = {
  ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript",
  ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
  ".gif": "image/gif", ".jpg": "image/jpeg", ".woff2": "font/woff2",
};

async function serveHomeScreen(selectRoot, { connection, transform } = {}) {
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      const name = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
      const root = path.resolve(selectRoot());
      const file = path.resolve(root, "." + name);
      if (request.method !== "GET" || !file.startsWith(root + path.sep)) {
        response.writeHead(404).end();
        return;
      }
      const state = connection?.(name);
      if (state === "offline") {
        response.destroy();
        return;
      }
      if (state === "asset-unavailable" || (state === "unavailable" && name === "/index.html")) {
        response.writeHead(503).end("Temporarily unavailable");
        return;
      }
      const bytes = await fs.readFile(file);
      const body = transform ? await transform(name, bytes, url) : bytes;
      response.writeHead(200, {
        "Content-Type": types[path.extname(file)] || "application/octet-stream",
        "Cache-Control": "no-cache",
      }).end(body);
    } catch (error) {
      if (response.headersSent) response.destroy(error);
      else response.writeHead(["ENOENT", "EISDIR"].includes(error.code) ? 404 : 500).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    base: "http://127.0.0.1:" + server.address().port + "/",
    close: () => new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    }),
  };
}

async function useLocalLibrary(context, name = "QA", initialState = {}) {
  await context.addInitScript(({ name, initialState }) => {
    window.__EC5_LOCAL_DECK_MODE = true;
    localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
    if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ ...initialState, session: { name } });
  }, { name, initialState });
}

async function activateWaitingWorker(context, lastClient, scope) {
  const blank = await context.newPage();
  const observer = await context.newCDPSession(blank);
  const scriptURL = new URL("sw.js", scope).href;
  let waitingId, ready, timer;
  const activated = new Promise(resolve => { ready = resolve; });
  observer.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
    for (const worker of versions) {
      if (worker.scriptURL !== scriptURL) continue;
      if (worker.status === "installed") waitingId = worker.versionId;
      if (worker.versionId === waitingId && worker.status === "activated") ready();
    }
  });
  try {
    await observer.send("ServiceWorker.enable");
    await lastClient.close();
    await Promise.race([activated, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Waiting worker did not activate with its app windows closed")), 20000);
    })]);
    return blank;
  } finally {
    clearTimeout(timer);
    await observer.detach();
  }
}

module.exports = { serveHomeScreen, useLocalLibrary, activateWaitingWorker };
