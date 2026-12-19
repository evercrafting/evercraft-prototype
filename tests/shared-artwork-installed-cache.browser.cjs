const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),{createHash}=require("node:crypto");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
const candidate=process.cwd(),prior=process.env.EC_ART_PRIOR_BUILD,sourceBytes=process.env.EC_CURRENT_GISA_ART;
assert(prior&&sourceBytes,"Set the prior verified build and independently obtained, exact official front asset");
const source="https://cards.scryfall.io/art_crop/front/b/b/bbd9aba4-6db6-417b-8515-5617f0acdc9b.jpg";
const id="bbd9aba4-6db6-417b-8515-5617f0acdc9b",name="Cached artwork fixture";
const deck={id:"cached-art-qa",name,kind:"built",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:99},
 pr:{"ghoulcaller-gisa":{id,set:"c14",cn:"23",art:source,finish:"nonfoil"}},runs:[],notes:[],tests:[],newAt:{},
 status:"complete",opened:Date.now(),created:1,edited:1,visibility:"private"};
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", sha=b=>createHash("sha256").update(b).digest("hex");
async function pin(dir){
 const worker=await fs.readFile(path.join(dir,"sw.js"),"utf8");
 return worker.match(/var V='([^']+)'/)[1];
}
(async()=>{
 const bits=await fs.readFile(sourceBytes),expectedArt=sha(bits);
 let root=prior,mode="online",ctx;
 const server=await serveHomeScreen(()=>root,{connection:()=>mode}),deny=await localDenyProxy();
 const profile=await fs.mkdtemp(path.join(process.env.EC_ART_PROFILE_BASE||os.tmpdir(),"art-cache-install-"));
 try{
  ctx=await (wk?webkit:chromium).launchPersistentContext(profile,{...devices[wk?"iPhone 13":"Pixel 7"],
    executablePath:wk?process.env.EC_WEBKIT:process.env.EVERCRAFT_QA_CHROMIUM,
    proxy:{...deny.proxy,bypass:"127.0.0.1,localhost"},serviceWorkers:"allow",reducedMotion:"reduce",
    ...(!wk&&{args:["--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--disk-cache-size=8388608"]})});
  await useLocalLibrary(ctx,"Artwork offline QA",{decks:{"cached-art-qa":deck}});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  const p=await ctx.newPage();await Promise.all(ctx.pages().filter(other=>other!==p).map(other=>other.close()));
  const cover=p.locator("#dt-cached-art-qa .deck-tile-art img");
  const stored=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks["cached-art-qa"]);
  const until=async(check,message)=>{
   const deadline=Date.now()+30000;
   while(Date.now()<deadline){
    try{if(await check())return}catch(error){if(!/destroyed|navigation/i.test(String(error)))throw error;}
    await new Promise(r=>setTimeout(r,200));
   }
   assert.fail(message);
  };
  const active=async version=>p.evaluate(async ver=>{
   const controller=navigator.serviceWorker.controller;
   if(!controller||controller.state!=="activated"||document.querySelector('meta[name="evercraft-shell-version"]')?.content!==ver)return false;
   const channel=new MessageChannel();const answer=await new Promise(resolve=>{
    const timer=setTimeout(()=>{channel.port1.close();resolve(null)},600);
    channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data)};
    controller.postMessage({type:"shell-version"},[channel.port2]);
   });
   return answer===ver;
  },version);
  async function verifyArt(){
   await cover.waitFor();await cover.evaluate(img=>img.decode());
   assert.equal(await cover.getAttribute("src"),source);
   assert(await cover.evaluate(img=>img.naturalWidth>0));
   const cacheHash=await p.evaluate(async uri=>{
    const buffer=await (await (await caches.open("ec5-launch-art-v1")).match(uri)).arrayBuffer();
    const hash=await crypto.subtle.digest("SHA-256",buffer);
    return [...new Uint8Array(hash)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
   },source);
   assert.equal(cacheHash,expectedArt);
  }
  await p.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
  const priorPin=await pin(prior),nextPin=await pin(candidate);
  await until(()=>active(priorPin),"prior verified worker never became active");
  // Seed only the disposable QA cache with exact independently verified public image bytes.
  await p.evaluate(async ({uri,blob})=>{
   const data=Uint8Array.from(atob(blob),c=>c.charCodeAt(0));
   await (await caches.open("ec5-launch-art-v1")).put(uri,new Response(data,{headers:{"content-type":"image/jpeg"}}));
  },{uri:source,blob:bits.toString("base64")});
  await p.reload({waitUntil:"domcontentloaded"});await verifyArt();
  const original=await stored();
  let reloads=0;p.on("domcontentloaded",()=>reloads++);
  await p.waitForTimeout(5400);
  root=candidate;await p.bringToFront();await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await until(()=>active(nextPin),"exact candidate worker did not adopt the update");
  await p.waitForLoadState("domcontentloaded");assert.equal(reloads,1);
  await verifyArt();assert.deepEqual(await stored(),original);
  mode="offline";await ctx.setOffline(true);await p.reload({waitUntil:"domcontentloaded"});
  await verifyArt();assert.deepEqual(await stored(),original);
  mode="online";await ctx.setOffline(false);
  console.log(wk?"WebKit":"Chromium","PASS exact old→new worker adoption, same verified art bytes offline, saved deck untouched");
 }finally{await ctx?.close();await server.close();await deny.close();await fs.rm(profile,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
