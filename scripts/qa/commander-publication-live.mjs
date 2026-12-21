// Isolated read-only production acceptance; no policy stubs, user sign-in or generated writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,readdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runInThisContext} from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const repo='evercrafting/evercraft-prototype',api='https://api.github.com/repos/'+repo;
const raw='https://raw.githubusercontent.com/'+repo,site='https://joinevercraft.com',hosted='https://evercraft.evercraft-app.workers.dev';
const hash=b=>createHash('sha256').update(b).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(url,{auth=false,allow404=false,max=8*1024*1024}={}){
 const headers={'User-Agent':'EverCraftReadOnlyProductionAcceptance/1','Cache-Control':'no-cache'};
 if(auth){assert.ok(url.startsWith(api+'/'));headers.Authorization='Bearer '+process.env.GH_TOKEN}
 const q=await fetch(url,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000)});
 if(q.status===404&&allow404)return null;
 assert.ok(q.ok,'HTTP '+q.status+': '+url);
 assert.ok(Number(q.headers.get('content-length')||0)<=max);
 const b=Buffer.from(await q.arrayBuffer());assert.ok(b.length>0&&b.length<=max);
 return b;
}
const json=async(url,opts)=>{const b=await get(url,opts);return b&&JSON.parse(b)};
const manifest=JSON.parse(await readFile('docs/commander-first-admission.json'));
assert.equal(manifest.kind,'first-commander-publication');
const renewal=JSON.parse(await readFile('docs/commander-renewal-admission.json'));
assert.equal(renewal.registrySha256,manifest.consumers.hosted.compatiblePolicySha256);
assert.equal(renewal.comprehensiveSha256,manifest.consumers.hosted.comprehensiveArtifactSha256);
manifest.consumers=renewal.consumers;
assert.ok(process.env.GH_TOKEN,'read-only GitHub job token required for readiness polling');
const deadline=Date.now()+5*60_000;let seal,originRun;
console.log('Waiting for real protected policy publication. This job cannot publish anything.');
while(Date.now()<deadline){
 const row=await json(api+'/contents/commander/seal.json?ref=rules-data',{auth:true,allow404:true});
 if(row){
  assert.equal(row.encoding,'base64');
  const candidate=JSON.parse(Buffer.from(row.content,'base64'));
  if(candidate.proof?.consumers?.hosted?.revision!==manifest.consumers.hosted.revision ||
     candidate.proof?.consumers?.pages?.revision!==manifest.consumers.pages.revision){await sleep(12000);continue}
  const id=candidate.proof?.producerRunId;assert.equal(id,'50917821669');assert.deepEqual(candidate.proof.consumers,manifest.consumers);
  const run=await json(api+'/actions/runs/'+id,{auth:true});
  assert.ok(['schedule','workflow_dispatch','push'].includes(run.event));assert.equal(run.repository.full_name,repo);assert.equal(run.head_repository.full_name,repo);assert.equal(run.path,'.github/workflows/rules-sync.yml');
  assert.equal(run.head_branch,'main');assert.equal(run.head_sha,'2de1b217a43c8a9a4d26b0d7669f8c1b5fd3956e');assert.equal(run.head_sha,candidate.proof.producerRevision);
  if(run.status==='completed'){assert.equal(run.conclusion,'success','protected publisher failed');seal=candidate;originRun=run;break}
 }
 await sleep(12000);
}
assert.ok(seal,'No successful protected publication before acceptance deadline');
assert.equal(seal.status.commander.versionId,'commander-2026-12-14');
const rev=seal.proof.consumers.pages.revision;assert.match(rev,/^[a-f0-9]{40}$/);
const expected=seal.status.commander.artifactSha256;assert.equal(expected,manifest.consumers.pages.compatiblePolicySha256);
const hv=await json(hosted+'/api/version');assert.equal(hv.commit,seal.proof.consumers.hosted.revision);
assert.deepEqual(hv.commanderCompatibility,{registrySha256:expected,comprehensiveSha256:seal.status.comprehensive.artifactSha256,candidateReceiptSha256:manifest.candidateReceiptSha256});
console.log('Real protected publisher '+originRun.id+'; exact public hosted deployment '+hv.commit);
const identity=b=>{
 const html=b.toString('utf8');
 const versions=[...html.matchAll(/<meta name="evercraft-shell-version" content="([^"]+)">/g)];
 const pins=[...new Set([...html.matchAll(/"app\.js\?v=(5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?)"/g)].map(m=>m[1]))];
 assert.equal(versions.length,1);assert.equal(pins.length,1);
 return {shellVersion:versions[0][1],appBuild:pins[0]};
};
const shellIdentity=identity(await get(site+'/'));assert.deepEqual(shellIdentity,identity(await get(raw+'/'+rev+'/index.html')),'deployed shell differs from verified publication');
const dir=await mkdtemp(join(tmpdir(),'ec-actual-policy-'));
try{
 const modules=(await readdir('commander-policy/v1')).filter(n=>n.endsWith('.mjs'));
 await Promise.all(modules.map(async name=>{
  const path='commander-policy/v1/'+name;
  const [live,pinned]=await Promise.all([get(site+'/'+path),get(raw+'/'+rev+'/'+path)]);
  assert.equal(hash(live),hash(pinned),'different live module '+name);await writeFile(join(dir,name),live);
 }));
 const load=name=>import(pathToFileURL(join(dir,name)).href);
 const {bootPagesCommanderPolicy,pagesEngineCommanderPolicy,pagesCommanderPlayRosterKey,assessPagesDeck,assessPagesReplacement}=await load('pages-commander-runtime-v1.mjs');
 const {resolvePublishedCommanderSource,loadPublishedCommanderPolicy}=await load('commander-publication-source-v1.mjs');
 const now=new Date().toISOString(),source=await resolvePublishedCommanderSource({now});
 assert.equal(source.status,'verified-source',source.reason);assert.equal(hash(source.payload.commander),expected);
 const version=JSON.parse(Buffer.from(source.payload.commander)).versions.at(-1);assert.equal(version.id,'commander-2026-12-14');
 const pages=await bootPagesCommanderPolicy({...shellIdentity,now});assert.equal(pages.status,'current',pages.reason);
 const h=await loadPublishedCommanderPolicy({surface:'hosted',consumerRevision:hv.commit,now,maxAgeMs:24*60*60*1000});
 assert.equal(h.status,'current',h.reason);assert.equal(pages.policy.publicationRevision,h.policy.publicationRevision);
 assert.equal(pages.policy.artifactSha256,expected);
 const [engine,pinnedEngine]=await Promise.all([get(site+'/evercraft-engine.js'),get(raw+'/'+rev+'/evercraft-engine.js')]);
 assert.equal(hash(engine),hash(pinnedEngine),'different live engine');
 runInThisContext(engine.toString('utf8')+';globalThis.Evercraft=Evercraft;');
 const groups=Object.fromEntries(version.gameChangerCategories.map(x=>[x.id,x.oracleIds]));
 const fast=groups['permanent-fast-mana'],normal=groups.disruption,sol='6ad8011d-3471-4369-9d68-b264cc027487';
 assert.ok(fast.length>=4&&normal.length>=4);
 const card=id=>({n:id,name:id,oid:id,oracle_id:id,ot:'',oracle_text:'',layout:'normal',mana_cost:'{2}',cmc:2,type_line:'Artifact',keywords:[],color_identity:[],legal_commander:'legal',legal:'legal'});
 const cases=[
  {label:'Bracket 1',ids:[sol],floor:1},
  {label:'Bracket 2 (declared Battlecruiser intent)',ids:[sol],floor:1,intended:'battlecruiser'},
  {label:'Bracket 3',ids:normal.slice(0,3),floor:3},
  {label:'Bracket 4',ids:[...fast.slice(0,3),...normal.slice(0,3)],floor:4},
  {label:'Bracket 5',ids:[...fast.slice(0,4),...normal.slice(0,2)],floor:5},
  {label:'Bracket 5 (seven Game Changers)',ids:[...fast.slice(0,3),...normal.slice(0,4)],floor:5},
  {label:'Bracket 4 (declared two-card combo)',ids:[sol],floor:4,pattern:'plannedTwoCardCombo'},
  {label:'Bracket 4 (declared extra-turn plan)',ids:[sol],floor:4,pattern:'plannedMultipleExtraTurns'},
  {label:'Bracket 5 (declared mass land denial)',ids:[sol],floor:5,pattern:'massLandDenial'}];
 const declared={massLandDenial:false,plannedTwoCardCombo:false,plannedMultipleExtraTurns:false};
 const cmd={...card('5b3b5f6a-375e-4479-9384-a942eda83f9b'),n:'Gandalf the White',name:'Gandalf the White',type_line:'Legendary Creature — Avatar Wizard',mana_cost:'{3}{W}{W}',cmc:5,color_identity:['W']};
 for(const c of cases){
  const rows=[cmd,...c.ids.map(card)],ids=Object.fromEntries(rows.map((v,i)=>[String(i),v]));
  const deck={cards:Object.fromEntries(Object.keys(ids).map(k=>[k,1])),cmd:['0']};
  const resolveCard=k=>ids[k];
  const facts=c.pattern?{...declared,[c.pattern]:true}:declared;
  if(c.intended||c.pattern)deck.commanderPlayProfile={versionId:version.id,rosterKey:pagesCommanderPlayRosterKey(deck,resolveCard),intendedBracketId:c.intended??null,declared:facts};
  const p=assessPagesDeck(pages,deck,resolveCard);
  const r=h.reader.assessDeck({entries:[{board:'main',commander:true,qty:1,card:{oracleId:cmd.oid}},...c.ids.map(oracleId=>({board:'main',commander:false,qty:1,card:{oracleId}}))],missing:[]},c.intended||c.pattern?facts:undefined,c.intended);
  assert.deepEqual(p.brackets.map(x=>x.label),['Exhibition','Battlecruiser','Clash','High-Power','Unlimited']);
  const floor=x=>x.brackets.find(y=>y.id===x.minimumNotRuledOut).ordinal;
  assert.equal(floor(p),c.floor);assert.equal(floor(r),c.floor);assert.equal(p.membership.count,r.membership.count);
  if(c.intended){assert.equal(p.intended.bracketId,c.intended);assert.equal(r.intended.bracketId,c.intended)}
  globalThis.EvercraftAnalyzePrefs={scoreOnly:true};const old=Evercraft.analyze(rows,[cmd.name]);
  globalThis.EvercraftAnalyzePrefs={scoreOnly:true,commanderPolicy:pagesEngineCommanderPolicy(pages,deck,resolveCard)};
  const actual=Evercraft.analyze(rows,[cmd.name]);assert.equal(actual.bracket,c.floor);assert.equal(actual.score,old.score);
  globalThis.EvercraftAnalyzePrefs=null;
  console.log('PASS '+c.label+' · genuine policy, live Pages engine, shared hosted reader, independent score');
 }
 // Cross-surface ban and lift policy, not provider flags.
 const ban=version.cardRestrictions.find(x=>x.kind==='deck-ban').oracleId;
 const lift=version.cardBanLifts.find(x=>x.kind==='deck-ban').oracleId;
 assert.equal(pages.reader.card(ban,'deck','legal').disposition,'exclude-named-ban');
 assert.equal(h.reader.namedBan({oracleId:ban},'deck','legal').disposition,'exclude-named-ban');
 assert.equal(pages.reader.card(lift,'deck','banned').disposition,'continue-non-ban-checks');
 assert.equal(h.reader.namedBan({oracleId:lift},'deck','banned').disposition,'continue-non-ban-checks');
 const before=normal.slice(0,3),after=[normal[0],normal[1],fast[0]];
 const deck={cards:{a:1,b:1,c:1},cmd:[]},toResolver=list=>k=>card(list['abc'.indexOf(k)]);
 const target={versionId:version.id,bracketId:'clash'};
 assert.equal(assessPagesReplacement(pages,deck,deck,toResolver(before),toResolver(after),target).status,'outside-policy');
 const hostedDeck=list=>({entries:list.map(oracleId=>({board:'main',commander:false,qty:1,card:{oracleId}})),missing:[]});
 assert.equal(h.reader.evaluateReplacement({before:hostedDeck(before),after:hostedDeck(after),bracketId:'clash'}).status,'outside-policy');
 assert.ok(pages.reader.policyHistory().length>0);
 assert.deepEqual(pages.reader.policyHistory(),h.reader.policyHistory());
 console.log('PASS current named ban/lift, bracket-sensitive replacement, shared policy history');
 const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
 const {useLocalLibrary}=require(resolve('tests/support/local-home-screen.cjs'));
 for(const [name,engine] of [['iPhone 13',webkit],['Pixel 7',chromium]]){
  const browser=await engine.launch();
  try{
   const ctx=await browser.newContext({...devices[name]});
   await useLocalLibrary(ctx,'Commander live QA');
   const page=await ctx.newPage();
   await page.goto(site+'/#/guide/brackets',{waitUntil:'domcontentloaded'});
   await page.getByText('Guide and analysis use official policy '+version.id+'.',{exact:true}).waitFor({timeout:90000});
   await page.goto(site+'/#/analysis/gisa',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'Analyze deck',exact:true}).click({timeout:60000});
   const panel=page.locator('#bracket');await panel.waitFor({state:'attached',timeout:90000});
   const toggle=page.getByRole('button',{name:/Assessed bracket/});
   if(await toggle.isVisible())await toggle.click();
   const overview=page.locator('#bracket .analysis-bracket-overview strong');
   await overview.waitFor({timeout:90000});
   const result=await overview.innerText();assert.match(result,/^Bracket [1-5] · .+ minimum$/);
   console.log('PASS ordinary live '+name+' guide and deck analysis: '+result);await ctx.close();
  }finally{await browser.close()}
 }
 console.log('ACTUAL PROTECTED COMMANDER PUBLICATION PASS '+JSON.stringify({producerRunId:originRun.id,publicationRevision:pages.policy.publicationRevision,registrySha256:expected,pagesRevision:rev,hostedRevision:hv.commit,versionId:version.id}));
}finally{await rm(dir,{recursive:true,force:true})}
