#!/usr/bin/env node
// EverCraft live monitor: routes failures and client error signatures to deduplicated GitHub issues
// in the repository the monitor runs in (public evercraft-prototype). App bugs -> labels bug + live-monitor (Dot). Infrastructure -> label infra (Magi).
// Uses the GitHub REST API with GH_TOKEN. Never prints the token.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const REPO = process.env.MONITOR_ISSUE_REPO || process.env.GITHUB_REPOSITORY || "evercrafting/evercraft-prototype";
const TOKEN = process.env.GH_TOKEN || "";
const OUT = process.env.MONITOR_OUT || "monitor-out";
const DRY = process.env.MONITOR_DRY_RUN === "1";
const RUN_URL = process.env.MONITOR_RUN_URL || "";
const ARTIFACT_NOTE = process.env.MONITOR_ARTIFACT_NOTE || "";
const API = "https://api.github.com";

async function gh(method, url, body) {
  const r = await fetch(url.startsWith("http") ? url : API + url, {
    method,
    headers: { authorization: `Bearer ${TOKEN}`, accept: "application/vnd.github+json", "user-agent": "evercraft-live-monitor", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`GitHub ${method} ${url} -> ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
const marker = (key) => `<!-- live-monitor-key: ${key} -->`;

async function ensureLabels() {
  const want = [
    { name: "live-monitor", color: "0E8A16", description: "Found automatically by the live monitor (daily production smoke or client error digest)" },
    { name: "infra", color: "1D76DB", description: "Infrastructure: domain, front-door Worker, TLS, DNS, broker health (Magi)" },
  ];
  for (const l of want) {
    try { await gh("GET", `/repos/${REPO}/labels/${l.name}`); }
    catch { if (!DRY) await gh("POST", `/repos/${REPO}/labels`, l).catch(() => {}); }
  }
}

async function allMonitorIssues() {
  // Scan every issue instead of filtering by label: GitHub's label index can lag a few seconds behind
  // issue creation, which would make a quick rerun open duplicates. Monitor issues carry the marker.
  const out = [];
  for (let page = 1; page < 50; page++) {
    const items = await gh("GET", `/repos/${REPO}/issues?state=all&per_page=100&page=${page}`);
    out.push(...items.filter((i) => !i.pull_request && (i.body || "").includes("<!-- live-monitor-key: ")));
    if (items.length < 100) break;
  }
  return out;
}

function findIssue(issues, key) {
  return issues.filter((i) => (i.body || "").includes(marker(key))).sort((x, y) => x.number - y.number)[0];
}

function ct(iso) {
  try { return new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" }) + " CT"; }
  catch { return iso; }
}

const findings = new Map(); // key -> finding
function add(key, f) {
  const cur = findings.get(key);
  if (!cur) { findings.set(key, { ...f, profiles: new Set(f.profiles || []), details: new Set([f.detail].filter(Boolean)) }); return; }
  for (const p of f.profiles || []) cur.profiles.add(p);
  if (f.detail) cur.details.add(f.detail);
  if (f.screenshot && !cur.screenshots.includes(f.screenshot)) cur.screenshots.push(f.screenshot);
}

// ---- smoke report ----
const reportPath = path.join(OUT, "report.json");
let report = null;
if (fs.existsSync(reportPath)) {
  report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  const rehearsal = !!report.rehearsal;
  for (const r of report.results) {
    if (r.ok) continue;
    const base = r.signature ? `runtime:${r.signature}` : r.id;
    const key = (rehearsal ? "rehearsal:" : "smoke:") + base;
    add(key, {
      source: "smoke", rehearsal, kind: r.kind === "infra" ? "infra" : "app", check: r.id, target: report.target,
      profiles: r.profile ? [r.profile] : [], detail: r.detail, screenshots: r.screenshot ? [r.screenshot] : [],
      firstSeen: report.finishedAt, lastSeen: report.finishedAt,
    });
  }
}

// ---- client error digest ----
const digestPath = path.join(OUT, "client-errors-digest.json");
let digest = null;
if (fs.existsSync(digestPath)) {
  digest = JSON.parse(fs.readFileSync(digestPath, "utf8"));
  for (const s of digest.signatures || []) {
    add(`client:${s.sig}`, {
      source: "client", rehearsal: false, kind: "app", check: `client ${s.kind}`, target: "https://joinevercraft.com",
      profiles: [], detail: `${s.kind} ${s.type} at ${s.file}:${s.line}`, screenshots: [], client: s,
      firstSeen: s.firstSeen, lastSeen: s.lastSeen,
    });
  }
}

function title(key, f) {
  const prefix = f.rehearsal ? "[rehearsal] " : "";
  if (f.source === "client") return `${prefix}Live error: ${f.client.kind} ${f.client.type} at ${f.client.file}:${f.client.line}`;
  if (f.kind === "infra") return `${prefix}Live monitor: infrastructure check failed (${f.check})`;
  return `${prefix}Live monitor: ${f.check} failed on the live app`;
}

function reproSteps(f) {
  if (f.source === "client") {
    const routes = Object.entries(f.client.routes || {}).sort((a, b) => b[1] - a[1]).map(([p]) => p);
    return [
      "1. Open https://joinevercraft.com/ on a phone-sized browser (iPhone Safari/WebKit and Android Chrome).",
      `2. Go to the route family where real users hit this error: ${routes.map((p) => "`" + p + "`").join(", ") || "(unknown)"}.`,
      `3. Look for a ${f.client.kind === "unhandledrejection" ? "unhandled promise rejection" : "uncaught"} ${f.client.type} raised at \`${f.client.file}:${f.client.line}\` (bundled script and line). Reports are allowlisted: no message text, stack, ids or user content.`,
    ];
  }
  const prof = [...f.profiles];
  const device = prof.includes("iphone-webkit") && prof.includes("android-chromium") ? "an iPhone (WebKit) and an Android (Chromium) phone profile" : prof.includes("iphone-webkit") ? "an iPhone (WebKit) phone profile" : prof.includes("android-chromium") ? "an Android (Chromium) phone profile" : "a phone profile";
  const steps = [`1. Open ${f.target}/ in ${device}, signed out (fresh browser profile).`, "2. If the sign-in screen appears, tap **Not now** (if shown), then **Continue as guest**."];
  const m = /^screen:(.+)$/.exec(f.check);
  if (m) {
    const nav = { decks: "tap **Decks** in the bottom bar", cards: "tap **Cards** in the bottom bar", forge: "tap **Forge** in the bottom bar", explore: "tap **Explore** in the bottom bar" }[m[1]];
    const hash = { home: "#/home", commanders: "#/cards/commanders", profile: "#/profile", settings: "#/settings", "new-releases": "#/new", decklist: "#/list", analysis: "#/analysis", import: "#/import", guide: "#/guide", help: "#/help" }[m[1]];
    steps.push(`3. ${nav ? nav[0].toUpperCase() + nav.slice(1) : `Open \`${hash || "#/" + m[1]}\``}.`);
  } else if (f.check.startsWith("runtime:")) steps.push("3. Visit Home, Decks, Explore, Cards, Forge, Profile, Settings, New Releases, Decklist, Analysis, Import, Guide and Help.");
  else steps.push("3. Wait for the page to finish loading.");
  steps.push(`4. Observe: ${[...f.details].join(" | ")}`);
  return steps;
}

function body(key, f) {
  const owner = f.kind === "infra" ? "**Owner: Magi** (infrastructure: domain, front-door Worker, TLS, DNS, broker health, backups)." : "**Owner: Dot** (app and backend feature bugs). Please triage and fix through the normal PR lanes; no need to wait for Jonathan.";
  const lines = [marker(key), ""];
  if (f.rehearsal) lines.push("> Routing rehearsal against a local, non-production page. Not a real bug. Closed after the rehearsal.", "");
  lines.push(owner, "", `**Source:** ${f.source === "client" ? "anonymous client error report from real users" : "daily read-only synthetic monitor of the live app"}`, `**Check:** \`${f.check}\``, `**Target:** ${f.target}`);
  if (f.profiles.size) lines.push(`**Profiles / devices:** ${[...f.profiles].join(", ")}`);
  lines.push(`**First seen:** ${f.firstSeen} (${ct(f.firstSeen)})`, `**Last seen:** ${f.lastSeen} (${ct(f.lastSeen)})`, "");
  if (f.source === "client") {
    const c = f.client;
    lines.push(`**Occurrences in window:** ${c.count}`, "", `**Error:** ${c.kind} / ${c.type}`, `**Location:** \`${c.file}:${c.line}\``);
    const fmt = (o) => Object.entries(o || {}).map(([k, v]) => `${k} (${v})`).join(", ") || "n/a";
    lines.push(`**Route families:** ${fmt(c.routes)}`, `**Hosts:** ${fmt(c.hosts)}`, "");
  } else {
    lines.push("**What failed**", ...[...f.details].map((d) => `- ${d}`), "");
  }
  lines.push("**Repro steps**", ...reproSteps(f), "");
  if (f.screenshots.length) lines.push(`**Screenshots:** ${f.screenshots.map((s) => "`" + s + "`").join(", ")} (in the run artifact)`);
  if (RUN_URL) lines.push(`**Run and artifacts:** ${RUN_URL}${ARTIFACT_NOTE ? " (" + ARTIFACT_NOTE + ")" : ""}`);
  lines.push("", "<sub>Opened automatically by the EverCraft live monitor. Repeat findings update this issue instead of opening a new one.</sub>");
  return lines.join("\n");
}

const summary = [];
if (!TOKEN && !DRY) { console.error("GH_TOKEN missing"); process.exit(1); }
if (!DRY) await ensureLabels();
const issues = DRY ? [] : await allMonitorIssues();

for (const [key, f] of findings) {
  const labels = f.kind === "infra" ? ["infra"] : ["bug", "live-monitor"];
  if (f.kind === "infra") labels.push("live-monitor");
  const existing = findIssue(issues, key);
  if (!existing) {
    if (DRY) { summary.push(`would open: ${title(key, f)} [${labels}]`); continue; }
    const created = await gh("POST", `/repos/${REPO}/issues`, { title: title(key, f), body: body(key, f), labels });
    summary.push(`opened #${created.number}: ${created.title} [${labels.join(", ")}] ${created.html_url}`);
  } else {
    const firstMatch = /\*\*First seen:\*\* (\S+)/.exec(existing.body || "");
    if (firstMatch && firstMatch[1] < f.firstSeen) f.firstSeen = firstMatch[1];
    const note = [`Seen again: ${f.lastSeen} (${ct(f.lastSeen)}).`, ...[...f.details].map((d) => `- ${d}`), RUN_URL ? `Run: ${RUN_URL}` : ""].filter(Boolean).join("\n");
    if (DRY) { summary.push(`would update #${existing.number}`); continue; }
    const patch = { body: body(key, f) };
    if (existing.state === "closed" && !f.rehearsal) { patch.state = "open"; }
    await gh("PATCH", `/repos/${REPO}/issues/${existing.number}`, patch);
    await gh("POST", `/repos/${REPO}/issues/${existing.number}/comments`, { body: (existing.state === "closed" && !f.rehearsal ? "Reopened: this problem is back.\n\n" : "") + note });
    summary.push(`updated #${existing.number}${existing.state === "closed" && !f.rehearsal ? " (reopened)" : ""}: ${existing.html_url}`);
  }
}

// Recovery notes: open smoke issues whose check passed in this run (no auto-close; the owner closes).
if (report && !DRY) {
  const failedBases = new Set([...findings.keys()]);
  for (const i of issues) {
    if (i.state !== "open") continue;
    const m = /<!-- live-monitor-key: ((?:rehearsal|smoke):\S+) -->/.exec(i.body || "");
    if (!m || failedBases.has(m[1])) continue;
    if (m[1].startsWith("rehearsal:") !== !!report.rehearsal) continue;
    const comments = await gh("GET", `/repos/${REPO}/issues/${i.number}/comments?per_page=100`);
    const last = comments[comments.length - 1];
    if (last && /^Passing again/.test(last.body || "")) continue;
    await gh("POST", `/repos/${REPO}/issues/${i.number}/comments`, { body: `Passing again in the live monitor run at ${report.finishedAt} (${ct(report.finishedAt)}).${RUN_URL ? " Run: " + RUN_URL : ""} Left open for the owner to verify and close.` });
    summary.push(`noted recovery on #${i.number}`);
  }
}

console.log(summary.length ? summary.join("\n") : "no findings to route");
fs.writeFileSync(path.join(OUT, "routing-summary.txt"), summary.join("\n") + "\n");
