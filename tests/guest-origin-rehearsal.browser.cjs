// Isolated rehearsal against the separately held restore candidate. No network or real accounts.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const source=fs.readFileSync('app.js','utf8');
const recovery=fs.readFileSync(process.argv[2],'utf8'); // #301 at 5010513, app.js
assert.equal(createHash('sha256').update(recovery).digest('hex'),'06f57c52325c5d45a01aa7ba5a5fb6a163e04d873fd491d73ab20614b0e9228e');
const excerpt=(text,start,end)=>{
  const i=text.indexOf(start), j=text.indexOf(end,i);
  assert(i>=0&&j>i);
  return text.slice(i,j);
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  const ctx=await browser.newContext();
  await ctx.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture</title>'}));
  const old=await ctx.newPage(), next=await ctx.newPage();
  await old.goto('https://evercrafting.github.io/evercraft-prototype/');
  await old.addScriptTag({content:excerpt(source,'function makeBrowserBackup','I["download-browser-backup"]')});
  const archive=await old.evaluate(async()=>{
    localStorage.session='synthetic-only';
    await caches.open('old-shell');
    await new Promise((ok,fail)=>{const r=indexedDB.open('old-device');r.onsuccess=()=>{r.result.close();ok()};r.onerror=fail});
    const deck={name:'Fixture',cmd:['arcane-signet'],cards:{'arcane-signet':1},pr:{'arcane-signet':{set:'cmm',cn:'367',finish:'foil'}},notes:[{at:1700000000000,text:'Keep'}]};
    localStorage.ec5=JSON.stringify({decks:{old:deck},pins:['old'],cardDB:{},prefs:{target:3}});
    return JSON.stringify(makeBrowserBackup(JSON.parse(localStorage.ec5),'fixture'));
  });
  assert(!archive.includes('synthetic-only'));
  const original=await old.evaluate(()=>localStorage.ec5);
  await next.goto('https://joinevercraft.com/');
  assert.deepEqual(await next.evaluate(async()=>[localStorage.length,await caches.keys(),await indexedDB.databases()]),[0,[],[]]);
  // Mock only the catalog, UI, and destination persistence adapter.
  await next.addScriptTag({content:`
    const h={decks:{existing:{name:"Keep"}},cardDB:{},pins:[],prefs:{target:4}}, $n="ec5", I={};
    let lastSavedLibrary=null;
    const P=()=>{localStorage.ec5=lastSavedLibrary=JSON.stringify(h);return true};
    const N={cards:{"arcane-signet":{n:"Arcane Signet",oid:"correct"}}}, ce={tokens:{},stax:{}};
    const nt=s=>s.toLowerCase().replaceAll(" ","-"),ee=s=>N.cards[s];
    const Ee=async()=>({data:[{id:"12345678-1234-1234-1234-123456789012",oracle_id:"correct",name:"Arcane Signet",set:"cmm",collector_number:"367",finishes:["foil"]}]});
    const Wr=(row,finish)=>({id:row.id,cn:row.collector_number,finish});
    const A=msg=>window.message=msg, K=()=>{}, qt=()=>{}, o=s=>s, X=Date.now;
    let backupDecks=[],backupRead=1;
    ${excerpt(recovery,'function readBackupAnalysisHistory','I["choose-browser-backup"]')}
    ${excerpt(recovery,'async function resolveRestoredCover','function settingsRow(')}
    window.restore=async text=>{
      backupDecks=parseBackupDecks(JSON.parse(text)).decks;
      const sheet={dataset:{backupRead:"1"},isConnected:true};
      await I["restore-backup-deck"]({index:0},{closest:()=>sheet,setAttribute(){},removeAttribute(){}});
      return window.message;
    };
  `});
  assert.match(await next.evaluate(data=>window.restore(data),archive),/copy restored/);
  assert.match(await next.evaluate(data=>window.restore(data),archive),/already/);
  await next.reload();
  const decks=await next.evaluate(()=>Object.values(JSON.parse(localStorage.ec5).decks));
  assert.equal(decks.length,2);
  assert.equal(decks[0].name,'Keep');
  assert.equal(decks[1].visibility,'private');
  assert.equal(decks[1].pr['arcane-signet'].finish,'foil');
  assert.equal(decks[1].notes[0].text,'Keep');
  assert.equal(await next.evaluate(()=>localStorage.getItem('session')),null);
  await old.reload();
  assert.equal(await old.evaluate(()=>localStorage.ec5),original);
  assert.equal(await old.evaluate(()=>localStorage.session),'synthetic-only');
  console.log('Origin isolation, explicit private restore, duplicate rejection and original reopen passed');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
