// Isolated test-only transport for the real installed boot path. Test receipts
// are never served publicly or used as live admission evidence.
const {readFileSync}=require("node:fs");
const {createHash}=require("node:crypto");
const {join}=require("node:path");
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash("sha256").update(x).digest("hex");
const blob=x=>createHash("sha1").update("blob "+x.length+"\0").update(x).digest("hex");
async function commanderBrowserFixture(){
 const root=join(__dirname,"../..");
 const load=f=>JSON.parse(readFileSync(join(root,"scripts/commander-policy",f)));
 const {assembleObservedDecember14}=await import("../../scripts/commander-policy/commander-dec14-assemble.mjs");
 const {stageRulesPublication}=await import("../../scripts/commander-policy/preflight-rules-publication.mjs");
 const baseline=load("commander-observed-20261214.json"),obs=load("commander-announced-20261214.json");
 const priorAt=baseline.sources.map(row=>row.verifiedAt).sort().at(-1);
 const now=new Date().toISOString(),at=new Date(Date.now()-120000).toISOString();
 const cr=baseline.sources.find(row=>row.kind==="comprehensive-rules");
 const officialSourceBytes=Object.fromEntries(Object.values(obs.sources).map(row=>{
  const bytes=Buffer.from("Synthetic browser policy test: "+row.url);row.sha256=hash(bytes);return [row.url,bytes];
 }));
 const priorCommander=pack(baseline),commander=pack(assembleObservedDecember14(baseline,obs,{activateAt:at,interactionSourceId:cr.id}));
 const comprehensive=pack({sha256:cr.sha256,effective:"November 6, 2026",rules:[["100.1","Synthetic browser rule"]]});
 const priorStatus=pack({sha256:cr.sha256,artifactSha256:hash(comprehensive),effective:"November 6, 2026",checkedAt:priorAt});
 const links=["a-fresh-article","b-fresh-article","c-fresh-article"].map(s=>"https://magic.wizards.com/en/news/announcements/"+s);
 const listingSha256=hash(pack(Object.values(obs.sources).map(s=>s.url)));
 const observedAt=new Date(Date.parse(at)-60000).toISOString();
 const pendingAnnouncements=["ban","brackets"].map(key=>{
  const url=obs.sources[key].url;return {url,observedAt,listingSha256,receiptSha256:hash(pack([url,observedAt,listingSha256]))};
 });
 const observation=pack({schemaVersion:1,checkedAt:at,pendingAnnouncements,failedSources:[],sources:{
  announcements:{url:"https://magic.wizards.com/en/news/announcements",links,sha256:hash(pack(links)),lastVerifiedAt:at},
  ...Object.fromEntries(Object.entries({commander:"/en/formats/commander",bannedRestricted:"/en/banned-restricted-list",rulesIndex:"/en/rules"}).map(([key,path])=>[key,{url:"https://magic.wizards.com"+path,sha256:hash(path),lastVerifiedAt:at}]))
 }});
 const repo="evercrafting/evercraft-prototype",api="https://api.github.com/repos/"+repo,raw="https://raw.githubusercontent.com/"+repo;
 const prior="c".repeat(40),producer="d".repeat(40),origin="e".repeat(40),tree="a".repeat(40),pages="1".repeat(40);
 const commandSha=hash(commander),completeSha=hash(comprehensive),check=artifactSha256=>({outcome:"verified",artifactSha256,attemptedAt:at,verifiedAt:at});
 const stage=stageRulesPublication({now,trustedPrior:{kind:"observed-baseline",commanderBundleAbsent:true,publicationRevision:prior,
  baselineVersionId:baseline.versions.at(-1).id,baselineVerifiedAt:priorAt,commanderArtifactSha256:hash(priorCommander),
  comprehensiveArtifactSha256:completeSha,comprehensiveStatusSha256:hash(priorStatus)},trustedAdmission:{
  event:"schedule",producerRevision:producer,producerRunId:"123",predecessor:prior,releaseId:"browser-test-only",policyPublishedAt:at,observationSha256:hash(observation),
  commander:{versionId:"commander-2026-12-14",artifactSha256:commandSha,check:check(commandSha)},
  comprehensive:{artifactSha256:completeSha,sourceSha256:cr.sha256,effectiveLabel:"November 6, 2026",publishedAt:priorAt,check:check(completeSha)},
  consumers:{pages:{revision:pages,compatiblePolicySha256:commandSha,comprehensiveArtifactSha256:completeSha,outcome:"verified"},
    hosted:{revision:"2".repeat(40),compatiblePolicySha256:commandSha,comprehensiveArtifactSha256:completeSha,outcome:"verified"}}
 },input:{commander,priorCommander,comprehensive,observation,officialSourceBytes,priorComprehensive:comprehensive,priorComprehensiveStatus:priorStatus}});
 const files={"commander/seal.json":stage.seal,"commander/registry.json":stage.commander,"commander/comprehensive.json":stage.comprehensive,
  "format-observation.json":observation,"status.json":pack({...JSON.parse(priorStatus),checkedAt:at})};
 const history=[{sha:origin,parents:[{sha:prior}],commit:{committer:{date:new Date(Date.parse(at)+1000).toISOString()}}}];
 const run={id:123,repository:{full_name:repo},head_repository:{full_name:repo},path:".github/workflows/rules-sync.yml",head_branch:"main",event:"schedule",
  status:"completed",conclusion:"success",head_sha:producer,run_started_at:new Date(Date.parse(at)-3000).toISOString(),updated_at:new Date(Date.parse(at)+2000).toISOString()};
 const routes=new Map([
  [api+"/git/ref/heads/rules-data",pack({ref:"refs/heads/rules-data",object:{sha:origin,type:"commit"}})],
  [api+"/git/commits/"+origin,pack({sha:origin,tree:{sha:tree}})],
  [api+"/git/trees/"+tree+"?recursive=1",pack({truncated:false,tree:[{path:"commander",mode:"040000",type:"tree",sha:tree},
   ...Object.entries(files).map(([path,bytes])=>({path,mode:"100644",type:"blob",sha:blob(bytes)}))]})],
  [api+"/commits?sha="+origin+"&path=commander%2Fseal.json&per_page=1",pack(history)],
  [api+"/actions/runs/123",pack(run)],
  [raw+"/"+pages+"/index.html",readFileSync(join(root,"index.html"))],
  ...Object.entries(files).map(([path,bytes])=>[raw+"/"+origin+"/"+path,Buffer.from(bytes)]),
  ...Object.entries(files).map(([path,bytes])=>[raw+"/rules-data/"+path,Buffer.from(bytes)])
 ]);
 return {versionId:"commander-2026-12-14",registrySha256:commandSha,routes};
}
module.exports={commanderBrowserFixture};
