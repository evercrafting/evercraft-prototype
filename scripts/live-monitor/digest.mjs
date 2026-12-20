#!/usr/bin/env node
// Daily digest of anonymous client error reports. Authenticates to the front-door Worker's digest route
// with a GitHub Actions OIDC token (audience evercraft-live-monitor). No stored credential.
import fs from "node:fs";
import path from "node:path";

const OUT = process.env.MONITOR_OUT || "monitor-out";
const URL_ = process.env.MONITOR_DIGEST_URL || "https://joinevercraft.com/__ec/client-errors/digest?hours=24";
fs.mkdirSync(OUT, { recursive: true });
const reqUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const reqTok = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
if (!reqUrl || !reqTok) {
  console.log("OIDC not available in this environment; skipping client error digest");
  process.exit(0);
}
const t = await fetch(reqUrl + "&audience=evercraft-live-monitor", { headers: { authorization: "Bearer " + reqTok } });
if (!t.ok) { console.log(`could not mint OIDC token: ${t.status}`); process.exit(1); }
const { value } = await t.json();
const r = await fetch(URL_, { headers: { authorization: "Bearer " + value } });
if (!r.ok) { console.log(`digest request failed: ${r.status}`); process.exit(1); }
const d = await r.json();
fs.writeFileSync(path.join(OUT, "client-errors-digest.json"), JSON.stringify(d, null, 2));
console.log(`client error reports in window: ${d.total}; signatures: ${(d.signatures || []).length}; expired deleted: ${d.expiredDeleted}`);
for (const s of d.signatures || []) console.log(`- ${s.sig} ${s.count}x ${s.kind}: ${s.kind} ${s.type} at ${s.file}:${s.line}`);
