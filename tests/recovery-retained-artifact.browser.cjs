// Loopback-only HTTP publication rollback of the exact archived Pages artifact.
// No production credentials, network, account or provider operations. This is
// a cold-client artifact-host drill, not hosted Cloudflare/GitHub Pages proof.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {createHash}=require('node:crypto');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const interfaces=require('node:child_process').execFileSync('ip',['-o','link','show'],{encoding:'utf8'}).trim().split('\n').map(x=>x.split(':')[1].trim());assert.deepEqual(interfaces,['lo'],'refusing browser drill outside loopback-only network namespace');
const root=fs.realpathSync(process.argv[2]);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ec-release-pointer-'));
const pointer=path.join(dir,'active'),lock=path.join(dir,'lock'),stable='retained-pages',broken='fault-fixture';
const sha=b=>createHash('sha256').update(b).digest('base64');
const worker=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const body=worker.match(/const SHELL_INTEGRITY = (\{[\s\S]*?\n\});/)[1];
const manifest=JSON.parse(body);const keys=Object.keys(manifest);assert(keys.length>=150);
const fileFor=p=>{const f=path.resolve(root,'.'+(p==='/'?'/index.html':p));assert(f.startsWith(root+path.sep));return f};
for(const [key,digest] of Object.entries(manifest)){const p=new URL(key,'http://127.0.0.1/').pathname;assert.equal('sha256-'+sha(fs.readFileSync(fileFor(p))),digest,key);}
const publish=id=>{assert([stable,broken].includes(id));fs.writeFileSync(pointer+'.next',id);fs.renameSync(pointer+'.next',pointer)};publish(stable);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
let faults=0; const server=http.createServer((req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;if(req.method!=='GET')return res.writeHead(405).end();
 const id=fs.readFileSync(pointer,'utf8');const h={'Cache-Control':'no-store','X-Drill-Revision':id,'Content-Type':mime[path.extname(p==='/'?'/index.html':p)]||'application/octet-stream'};
 if(p==='/__isolated_seed__')return res.writeHead(200,{...h,'Content-Type':'text/html'}).end('<!doctype html><title>Isolated synthetic seed</title>');
 if(p==='/app.js'&&id===broken){faults++;return res.writeHead(503,h).end('/* intentional publication fault */')}
 const f=fileFor(p);if(!fs.existsSync(f)||!fs.statSync(f).isFile())return res.writeHead(404,h).end();res.writeHead(200,h);fs.createReadStream(f).pipe(res);
 }catch{res.writeHead(400).end()}});
const deny=http.createServer((_,res)=>res.writeHead(403).end());deny.on('connect',(_,s)=>s.destroy());
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',r)),close=s=>new Promise(r=>s.close(r));
(async()=>{let browser;try{await listen(server);await listen(deny);const origin='http://127.0.0.1:'+server.address().port;
 const checkArtifact=async()=>{
  for(const [key,digest] of Object.entries(manifest)){const r=await fetch(new URL(key,origin+'/'));assert.equal(r.status,200,key);assert.equal(r.headers.get('X-Drill-Revision'),stable);assert.equal('sha256-'+sha(Buffer.from(await r.arrayBuffer())),digest,key)};
  const r=await fetch(origin+'/sw.js');assert.equal(await r.text(),worker);assert.equal(r.headers.get('X-Drill-Revision'),stable);
 };await checkArtifact();console.log('PASS baseline actual HTTP '+keys.length+' integrity assets + exact service worker');
 browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking','--no-proxy-server']});
 // Here deliberately bypass SW protection to test a device that has no working
 // active shell. Separate native-SW drill already covers warm/offline clients.
 const c=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'block',reducedMotion:'reduce'});
 await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const name='Recovery drill Gandalf';const fixture={decks:{gandalf:{id:'gandalf',name,kind:'import',cmd:['gandalf-the-white'],cards:{'gandalf-the-white':1,plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:1797897600000,created:1797897600000,edited:1797897600000,notes:[],tests:[],target:4}}};
 await c.addInitScript(own=>{if(location.origin===own&&window.top===window)window.__EC5_LOCAL_DECK_MODE=true},origin);
 const p=await c.newPage();p.setDefaultTimeout(30000);
 // Seed exactly once via a blank same-origin 404, no reload hooks.
 await p.goto(origin+'/__isolated_seed__');await p.evaluate(v=>localStorage.ec5=JSON.stringify(v),fixture);
 await p.goto(origin+'/#/decks');await p.getByRole('heading',{name,exact:true}).waitFor();
 // First open exercises normal initialization and last-opened persistence BEFORE the fault.
 await p.getByRole('link',{name:'Open '+name,exact:true}).click();await p.getByRole('button',{name:'Open Gandalf the White',exact:true}).waitFor();
 await p.goto(origin+'/#/decks');await p.getByRole('heading',{name,exact:true}).waitFor();
 const original=await p.evaluate(()=>localStorage.ec5);assert(JSON.parse(original).decks.gandalf.cards.plains===99);
 publish(broken);await p.reload({waitUntil:'domcontentloaded'});assert(faults>0,'fault not requested');assert.equal(await p.getByRole('heading',{name,exact:true}).count(),0,'fault did not break cold UI');assert(await p.evaluate(()=>localStorage.ec5)===original,'stored bytes changed unexpectedly');console.log('PASS forced publication fault caused actual cold-client deck UI failure; deck bytes unchanged');
 // One action, exclusive lock, verify artifact before swap, exact HTTP after.
 const start=Date.now();const fd=fs.openSync(lock,'wx');try{assert.throws(()=>fs.openSync(lock,'wx'),/EEXIST/);for(const [key,digest] of Object.entries(manifest)){const p=new URL(key,origin+'/').pathname;assert.equal('sha256-'+sha(fs.readFileSync(fileFor(p))),digest)}publish(stable);await checkArtifact();}finally{fs.closeSync(fd);fs.unlinkSync(lock)};
 console.log('PASS atomic rollback and independent HTTP digest readback; duplicate click refused');
 await p.reload();await p.getByRole('heading',{name,exact:true}).waitFor();assert(await p.evaluate(()=>localStorage.ec5)===original,'stored bytes changed unexpectedly');console.log('PASS returning device recovered in '+(Date.now()-start)+'ms from recovery invocation; exact settled deck bytes preserved');
 await p.getByRole('link',{name:'Open '+name,exact:true}).click();await p.getByRole('button',{name:'Open Gandalf the White',exact:true}).click();const viewer=p.getByRole('dialog',{name:'Card viewer'});await viewer.getByRole('heading',{name:'Gandalf the White',exact:true}).waitFor();await viewer.getByRole('button',{name:/Change printing LTR.*#19/}).waitFor();await viewer.getByRole('button',{name:'Close and return'}).click();console.log('PASS exact Gandalf printing');
 for(const [route,heading] of [['home','Home'],['decks','Library'],['cards','Card Directory'],['tools','Forge']]){await p.goto(origin+'/#/'+route);if(route==='decks')await p.getByRole('heading',{name,exact:true}).waitFor();else await p.getByRole('heading',{name:heading,exact:true}).waitFor();if(route==='home')assert.equal(await p.getByText('Start your first deck',{exact:true}).count(),0);console.log('PASS restored route '+route)}
 await p.locator('nav.tabs button',{hasText:'Explore'}).first().click();await p.getByRole('button',{name:'Close Explore'}).waitFor();console.log('PASS restored Explore');
 // Opening the actual deck is an intentional normal write to its last-opened
 // timestamp. Compare everything else, including every other deck and card.
 const after=JSON.parse(await p.evaluate(()=>localStorage.ec5)),before=JSON.parse(original);
 assert(Number.isFinite(after.decks.gandalf.opened)&&after.decks.gandalf.opened>=before.decks.gandalf.opened,'last-opened timestamp invalid');after.decks.gandalf.opened=before.decks.gandalf.opened;
 assert(JSON.stringify(after)===JSON.stringify(before),'unexpected storage change beyond normal last-opened timestamp');console.log('PASS all storage unchanged except expected last-opened timestamp after navigation');
 await c.close();console.log('PASS isolated cold-client publication restoration; no provider or genuine auth proof');
 }finally{await browser?.close();await Promise.all([close(server),close(deny)]);fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
