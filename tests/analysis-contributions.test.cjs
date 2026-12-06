const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const origin = "https://evercrafting.github.io";
const endpoint = "https://example.supabase.co/functions/v1/analysis-contributions";

test("collector accepts only four coarse fields and trusted browser origin", async () => {
  const { contributionHandler } = await import("../supabase/functions/analysis-contributions/handler.mjs");
  const written = [];
  const handle = contributionHandler({ origin, record: async report => (written.push(report), true) });
  const request = (body, options={}) => new Request(endpoint, {
    method:"POST", headers:{Origin:origin,"Content-Type":"application/json"}, body:JSON.stringify(body), ...options,
  });
  const report = {event:"deck-analysis",plan:"tokens",outcome:"complete",scoreBand:7};
  assert.equal((await handle(request(report))).status,204);
  assert.equal((await handle(request({...report,user:"private"}))).status,400);
  assert.equal((await handle(request({...report,plan:"x".repeat(500)}))).status,400);
  assert.equal((await handle(request({...report,scoreBand:11}))).status,400);
  assert.equal((await handle(request(report,{headers:{Origin:"https://untrusted.example"}}))).status,403);
  assert.deepEqual(written,[report]);
});

test("automatic diagnostics deduplicate and send coarse signals, stopping after opt-out", async () => {
  const source=fs.readFileSync("app.js","utf8");
  const fetches=[];
  const context=vm.createContext({
    URL, Date, navigator:{}, h:{prefs:{}}, Ie:name=>name.toLowerCase(),
    async fetch(url,options) {
      if(url==="analysis-contribution-config.json")return {
        ok:true,async json(){return {key:"sb_publishable_test",url:endpoint}},
      };
      fetches.push({url,options});
    },
  });
  vm.runInContext(source.slice(source.indexOf("const contributionPlanGroups="),source.indexOf("function analysisFeedbackReport")),context);
  const run={engine:{plan:{id:"zombie-aristocrats"}},incomplete:false,score:78.7,
    inputsKey:"private deck fingerprint",at:10};
  const deck={name:"never send"},session={};
  context.contributeAnalysis(deck,run);
  context.contributeAnalysis(deck,{...run,at:20});
  context.contributeScan(session,"A card name","reviewed");
  context.contributeScan(session,"A card name","reviewed");
  await new Promise(setImmediate);
  assert.deepEqual(fetches.map(({options})=>JSON.parse(options.body)),[
    {event:"deck-analysis",plan:"aristocrats",outcome:"complete",scoreBand:7},
    {event:"card-scan",plan:"none",outcome:"reviewed",scoreBand:-1},
  ]);
  assert(fetches.every(({options})=>options.credentials==="omit"&&options.referrerPolicy==="no-referrer"));
  context.h.prefs.shareScanDiagnostics=false;
  context.contributeScan(session,"Another name","matched");
  await new Promise(setImmediate);
  assert.equal(fetches.length,2);
  context.h.prefs.shareScanDiagnostics=true;
  context.navigator.globalPrivacyControl=true;
  context.contributeScan(session,"Private","matched");
  await new Promise(setImmediate);
  assert.equal(fetches.length,2);
});
