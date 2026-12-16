#!/usr/bin/env node
// EverCraft live monitor: read-only synthetic smoke + visual pass against production (or a rehearsal target).
// Signed-out / guest only. Never signs in, never creates accounts, never submits forms, and blocks any
// non-GET request the page tries to send to an EverCraft origin (except Cloudflare's analytics beacon and
// the anonymous error reporter).
// Writes <MONITOR_OUT>/report.json plus screenshots.
import fs from "node:fs";
import path from "node:path";
import dns from "node:dns/promises";
import tls from "node:tls";
import http from "node:http";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pw = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

const REHEARSAL = process.env.MONITOR_REHEARSAL === "1";
let TARGET = (process.env.MONITOR_TARGET || "https://joinevercraft.com").replace(/\/$/, "");
const BROKER = (process.env.MONITOR_BROKER || "https://evercraft-owner-social.evercraft-app.workers.dev").replace(/\/$/, "");
const OUT = process.env.MONITOR_OUT || "monitor-out";
const RUN_URL = process.env.MONITOR_RUN_URL || "";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const warnings = [];
const startedAt = new Date().toISOString();
const sig = (...parts) => crypto.createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 12);
function record(r) {
  results.push(r);
  console.log(`${r.ok ? "ok  " : "FAIL"} [${r.kind}] ${r.id}${r.profile ? " (" + r.profile + ")" : ""} ${r.detail || ""}`);
}

// Rehearsal: a local, non-production page that is deliberately broken.
async function startRehearsalServer() {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/missing-rehearsal-script.js")) { res.writeHead(404); res.end("missing"); return; }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><title>EverCraft monitor rehearsal</title><body><h1>EverCraft rehearsal page</h1>
      <p>This local page is deliberately broken to rehearse issue routing.</p>
      <script src="/missing-rehearsal-script.js"></script>
      <script>setTimeout(() => { throw new Error("Live monitor routing rehearsal: deliberate failure"); }, 100);</script></body>`);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

// ---------- infrastructure checks (node, no browser) ----------
async function infra(PRODUCTION) {
  const host = new URL(TARGET).hostname;
  const isLocal = ["127.0.0.1", "localhost"].includes(host);
  if (!isLocal) {
    try {
      const a = await dns.lookup(host, { all: true });
      record({ id: "dns", kind: "infra", ok: a.length > 0, detail: `${host} resolves (${a.length} address${a.length === 1 ? "" : "es"})` });
    } catch (e) {
      record({ id: "dns", kind: "infra", ok: false, detail: `${host} DNS lookup failed: ${e.code || e.message}` });
    }
    if (TARGET.startsWith("https://")) {
      await new Promise((resolve) => {
        const s = tls.connect({ host, port: 443, servername: host, timeout: 15000 }, () => {
          const cert = s.getPeerCertificate();
          const exp = cert && cert.valid_to ? new Date(cert.valid_to) : null;
          const days = exp ? (exp.getTime() - Date.now()) / 86400e3 : -1;
          const ok = s.authorized && days > 7;
          record({ id: "tls", kind: "infra", ok, detail: `authorized=${s.authorized} certificate expires ${exp ? exp.toISOString().slice(0, 10) : "?"} (${Math.floor(days)} days)` });
          s.end(); resolve();
        });
        s.on("error", (e) => { record({ id: "tls", kind: "infra", ok: false, detail: `TLS error: ${e.code || e.message}` }); resolve(); });
        s.on("timeout", () => { record({ id: "tls", kind: "infra", ok: false, detail: "TLS timeout" }); s.destroy(); resolve(); });
      });
    }
  }
  try {
    const t0 = Date.now();
    const r = await fetch(TARGET + "/", { redirect: "manual", signal: AbortSignal.timeout(20000) });
    const body = await r.text();
    const frontDoor = r.headers.get("x-evercraft-front-door");
    const ok = r.status === 200 && /EverCraft/i.test(body) && (!PRODUCTION || frontDoor === "app");
    record({ id: "domain", kind: "infra", ok, detail: `GET / -> ${r.status}, ${Date.now() - t0} ms, front-door=${frontDoor || "n/a"}, title=${(/<title>([^<]*)/.exec(body) || [])[1] || "?"}` });
  } catch (e) {
    record({ id: "domain", kind: "infra", ok: false, detail: `GET / failed: ${e.cause?.code || e.message}` });
  }
  if (PRODUCTION) {
    try {
      const r = await fetch(TARGET + "/sw.js", { signal: AbortSignal.timeout(20000) });
      const t = await r.text();
      record({ id: "service-worker", kind: "app", ok: r.status === 200 && /var V='/.test(t), detail: `GET /sw.js -> ${r.status}` });
    } catch (e) {
      record({ id: "service-worker", kind: "app", ok: false, detail: `GET /sw.js failed: ${e.message}` });
    }
    try {
      const r = await fetch("https://www.joinevercraft.com/", { redirect: "manual", signal: AbortSignal.timeout(20000) });
      const loc = r.headers.get("location") || "";
      record({ id: "www-redirect", kind: "infra", ok: [301, 302, 308].includes(r.status) && loc.startsWith("https://joinevercraft.com/"), detail: `www -> ${r.status} ${loc}` });
    } catch (e) {
      record({ id: "www-redirect", kind: "infra", ok: false, detail: `www check failed: ${e.cause?.code || e.message}` });
    }
  }
  if (BROKER !== "skip") {
    try {
      const r = await fetch(BROKER + "/account/broker/health", { signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      const b = j.bindings || {};
      const ok = r.status === 200 && j.configured === true && b.store === true && b.socialWriter === true && b.feedbackWriter === true;
      record({ id: "broker-health", kind: "infra", ok, detail: `health -> ${r.status} revision=${String(j.revision || "?").slice(0, 12)} configured=${j.configured} store=${b.store} socialWriter=${b.socialWriter} feedbackWriter=${b.feedbackWriter}` });
    } catch (e) {
      record({ id: "broker-health", kind: "infra", ok: false, detail: `broker health failed: ${e.cause?.code || e.message}` });
    }
  }
}

// ---------- browser pass ----------
const ALLOWED_NON_GET = [
  (m, u) => m === "POST" && u.hostname === "api.scryfall.com" && u.pathname === "/cards/collection", // read-only card lookup
  (m, u) => m === "POST" && u.pathname.startsWith("/cdn-cgi/rum"), // Cloudflare Web Analytics beacon
  (m, u) => m === "POST" && u.pathname === "/__ec/client-error", // anonymous error reporter
];
const IGNORABLE_FAIL = /ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i;

const SCREENS = [
  { id: "home", hash: "#/home", expect: /Create a deck/i },
  { id: "decks", hash: "#/decks", expect: /Library/i, nav: "Decks" },
  { id: "explore", action: "explore", expect: /Commander Discovery|New Releases/i },
  { id: "cards", hash: "#/cards", expect: /Card Directory/i, nav: "Cards" },
  { id: "commanders", hash: "#/cards/commanders", expect: /commander/i },
  { id: "forge", hash: "#/tools", expect: /Forge/i, nav: "Forge" },
  { id: "profile", hash: "#/profile", expect: /Edit Profile/i },
  { id: "settings", hash: "#/settings", expect: /Account/i },
  { id: "new-releases", hash: "#/new", expect: /New Releases/i },
  { id: "decklist", hash: "#/list", expect: /Decklist/i },
  { id: "analysis", hash: "#/analysis", expect: /analy/i },
  { id: "import", hash: "#/import", expect: /Paste your decklist/i },
  { id: "guide", hash: "#/guide", expect: /EverCraft Score/i },
  { id: "help", hash: "#/help", expect: /Help/i },
];

const PROFILES = [
  { name: "iphone-webkit", engine: "webkit", device: "iPhone 14" },
  { name: "android-chromium", engine: "chromium", device: "Pixel 7" },
];

function normalizeMsg(s) {
  return String(s).replace(/https?:\/\/\S+/g, (u) => u.split("?")[0]).replace(/\d+/g, "#").slice(0, 200);
}

async function browserPass(profile, rehearsal) {
  const FIRST_PARTY = new Set([new URL(TARGET).hostname]);
  const bt = pw[profile.engine];
  const browser = await bt.launch();
  const context = await browser.newContext({ ...pw.devices[profile.device], serviceWorkers: "allow" });
  const events = [];
  let screen = "load";
  await context.route("**/*", (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (!["GET", "HEAD"].includes(req.method()) && FIRST_PARTY.has(u.hostname) && !u.pathname.startsWith("/cdn-cgi/") && u.pathname !== "/__ec/client-error") {
      events.push({ screen, type: "blocked-write", detail: `${req.method()} ${u.hostname}${u.pathname}` });
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => events.push({ screen, type: "pageerror", detail: String(e.message || e).slice(0, 300) }));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (/^Failed to load resource/i.test(text)) return; // counted via response/requestfailed, which carry the URL
    events.push({ screen, type: "console", detail: text.slice(0, 300) });
  });
  page.on("response", (r) => {
    if (r.status() < 400) return;
    const u = new URL(r.url());
    events.push({ screen, type: "http", status: r.status(), resourceType: r.request().resourceType(), url: (u.origin + u.pathname).slice(0, 200), firstParty: FIRST_PARTY.has(u.hostname) });
  });
  page.on("requestfailed", (r) => {
    const err = r.failure()?.errorText || "";
    if (IGNORABLE_FAIL.test(err)) return;
    const u = new URL(r.url());
    events.push({ screen, type: "requestfailed", resourceType: r.resourceType(), url: (u.origin + u.pathname).slice(0, 200), firstParty: FIRST_PARTY.has(u.hostname), detail: err });
  });
  page.on("request", (r) => {
    if (["GET", "HEAD"].includes(r.method())) return;
    const u = new URL(r.url());
    if (ALLOWED_NON_GET.some((f) => f(r.method(), u))) return;
    events.push({ screen, type: "non-get", detail: `${r.method()} ${u.hostname}${u.pathname}` });
  });

  const shot = async (name) => {
    const file = `${profile.name}-${name}.png`;
    await page.screenshot({ path: path.join(OUT, file) }).catch(() => {});
    return file;
  };
  const visual = async () => page.evaluate(() => {
    const text = (document.body?.innerText || "").trim();
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const broken = [...document.images].filter((i) => {
      if (!i.complete || i.naturalWidth !== 0 || !i.getClientRects().length) return false;
      const r = i.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight && r.width > 8 && r.height > 8;
    }).map((i) => (i.currentSrc || i.src).split("?")[0].slice(0, 160));
    return { len: text.length, text: text.replace(/\s+/g, " ").slice(0, 600), overflow, broken, hash: location.hash };
  });

  let loadOk = false;
  try {
    const t0 = Date.now();
    const resp = await page.goto(TARGET + "/", { waitUntil: "load", timeout: 45000 });
    await page.waitForTimeout(4000);
    const v = await visual();
    const ms = Date.now() - t0;
    const gate = /Continue as guest/i.test(v.text);
    loadOk = !!resp && resp.status() === 200 && v.len > 20;
    const file = await shot("signed-out");
    record({ id: "page-load", kind: "app", profile: profile.name, ok: loadOk, detail: `status=${resp ? resp.status() : "none"} ${ms} ms, text=${v.len} chars${gate ? ", sign-in gate shown" : ""}`, screenshot: file });
    if (ms > 20000) record({ id: "page-load-slow", kind: "app", profile: profile.name, ok: false, detail: `load took ${ms} ms`, screenshot: file });
    screen = "guest-entry";
    if (gate) {
      await page.getByRole("button", { name: "Not now" }).click({ timeout: 3000 }).catch(() => {});
      await page.getByRole("button", { name: "Continue as guest" }).click({ timeout: 10000 });
      await page.waitForTimeout(4000);
      const g = await visual();
      const file2 = await shot("guest-home");
      record({ id: "guest-entry", kind: "app", profile: profile.name, ok: /Create a deck/i.test(g.text), detail: `after Continue as guest: ${g.hash || "(no hash)"}, text=${g.len} chars`, screenshot: file2 });
    } else {
      record({ id: "guest-entry", kind: "app", profile: profile.name, ok: /Create a deck/i.test(v.text), detail: "sign-in gate not shown; checked home content directly", screenshot: file });
    }
  } catch (e) {
    const file = await shot("signed-out-error");
    record({ id: "page-load", kind: "app", profile: profile.name, ok: false, detail: `load failed: ${String(e.message).split("\n")[0].slice(0, 200)}`, screenshot: file });
  }

  if (loadOk && !rehearsal) {
    for (const s of SCREENS) {
      screen = s.id;
      try {
        if (s.action === "explore") {
          await page.evaluate(() => { location.hash = "#/home"; });
          await page.waitForTimeout(1500);
          await page.locator("nav.tabs button", { hasText: "Explore" }).first().click({ timeout: 8000 });
        } else if (s.nav) {
          await page.locator("nav.tabs a", { hasText: s.nav }).first().click({ timeout: 8000 });
        } else {
          await page.evaluate((h) => { location.hash = h; }, s.hash);
        }
        await page.waitForTimeout(3500);
        const v = await visual();
        const file = await shot(s.id);
        if (s.action === "explore") {
          record({ id: `screen:${s.id}`, kind: "app", profile: profile.name, ok: s.expect.test(v.text), detail: s.expect.test(v.text) ? `Explore sheet ok, text=${v.len}` : "Explore sheet did not show its entries", screenshot: file });
          await page.getByRole("button", { name: "Close Explore" }).click({ timeout: 5000 }).catch(() => {});
          await page.waitForTimeout(800);
          continue;
        }
        const problems = [];
        if (!s.expect.test(v.text)) problems.push(`expected content not found (${s.expect})`);
        if (v.len < 30) problems.push(`screen nearly blank (${v.len} chars)`);
        if (v.overflow > 4) problems.push(`horizontal overflow ${v.overflow}px`);
        if (!v.hash.startsWith(s.hash)) problems.push(`route is ${v.hash || "(none)"}, expected ${s.hash}`);
        if (v.broken.length) problems.push(`broken visible images: ${v.broken.slice(0, 3).join(", ")}`);
        record({ id: `screen:${s.id}`, kind: "app", profile: profile.name, ok: problems.length === 0, detail: problems.join("; ") || `${v.hash} ok, text=${v.len}`, screenshot: file });
      } catch (e) {
        const file = await shot(`${s.id}-error`);
        record({ id: `screen:${s.id}`, kind: "app", profile: profile.name, ok: false, detail: `navigation failed: ${String(e.message).split("\n")[0].slice(0, 200)}`, screenshot: file });
      }
    }
  }
  await page.waitForTimeout(1000);

  const groups = new Map();
  for (const ev of events) {
    let key, kind = "app", label;
    if (ev.type === "pageerror") { key = "pageerror|" + normalizeMsg(ev.detail); label = `Uncaught error: ${ev.detail}`; }
    else if (ev.type === "console") { key = "console|" + normalizeMsg(ev.detail); label = `Console error: ${ev.detail}`; }
    else if (ev.type === "http") {
      if (!ev.firstParty && ev.resourceType === "image") { warnings.push({ profile: profile.name, screen: ev.screen, detail: `third-party image HTTP ${ev.status}: ${ev.url}` }); continue; }
      key = `http|${ev.status}|${ev.url}`; label = `HTTP ${ev.status} for ${ev.resourceType} ${ev.url}`;
      if (ev.firstParty && ev.status >= 500) kind = "infra";
    } else if (ev.type === "requestfailed") {
      if (!ev.firstParty && ev.resourceType === "image") { warnings.push({ profile: profile.name, screen: ev.screen, detail: `third-party image failed: ${ev.url} (${ev.detail})` }); continue; }
      key = `requestfailed|${ev.url}`; label = `Request failed: ${ev.resourceType} ${ev.url} (${ev.detail})`;
      if (ev.firstParty && /NAME_NOT_RESOLVED|CONNECTION|SSL|CERT/i.test(ev.detail)) kind = "infra";
    } else if (ev.type === "non-get" || ev.type === "blocked-write") { key = ev.type + "|" + ev.detail; label = `Unexpected non-GET request: ${ev.detail}`; }
    else continue;
    const g = groups.get(key) || { key, kind, label, screens: new Set(), count: 0 };
    g.screens.add(ev.screen); g.count++;
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    record({ id: `runtime:${sig(g.key)}`, kind: g.kind, profile: profile.name, ok: false, detail: `${g.label} [${g.count}x on ${[...g.screens].join(", ")}]`, signature: sig(g.key) });
  }
  if (!groups.size) record({ id: "runtime-clean", kind: "app", profile: profile.name, ok: true, detail: "no uncaught errors, console errors or failed first-party requests" });
  await browser.close();
}

let rehearsalServer = null;
if (REHEARSAL && !process.env.MONITOR_TARGET) {
  const s = await startRehearsalServer();
  rehearsalServer = s.server;
  TARGET = s.url;
}
const PRODUCTION = TARGET === "https://joinevercraft.com" && !REHEARSAL;

await infra(PRODUCTION);
for (const p of PROFILES) {
  try { await browserPass(p, REHEARSAL); }
  catch (e) { record({ id: "browser-run", kind: "app", profile: p.name, ok: false, detail: `browser run failed: ${String(e.message).split("\n")[0].slice(0, 200)}` }); }
}
if (rehearsalServer) rehearsalServer.close();

const failures = results.filter((r) => !r.ok);
const report = { target: TARGET, production: PRODUCTION, rehearsal: REHEARSAL, runUrl: RUN_URL, startedAt, finishedAt: new Date().toISOString(), results, warnings, failures: failures.length };
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
console.log(`\n${results.length} checks, ${failures.length} failed, ${warnings.length} warnings`);
process.exitCode = failures.length ? 1 : 0;
