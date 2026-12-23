const assert=require("node:assert/strict");
const fs=require("node:fs");
const http=require("node:http");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const exactBootstrapBytes=fs.readFileSync(path.join(__dirname,"..","data","commander-artwork.json"));
const exactRightsBytes=fs.readFileSync(path.join(__dirname,"..","data","commander-artwork-rights.json"));
const bootstrap=JSON.parse(exactBootstrapBytes);
const publisher="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json";
const alias="44d7906e-8a89-4644-acb5-46fbe97ab39f",printing="bbd9aba4-6db6-417b-8515-5617f0acdc9b",gisa="ghoulcaller-gisa";
const asset=bootstrap.assets[bootstrap.printings[alias]];
assert(asset?.url.endsWith(printing+".jpg"),"the genuine Commander Masters test alias must identify the reviewed Ortiz illustration");
const rendition=(kind,id)=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const pr={id:alias,set:"cmm",cn:"161",lang:"en",finish:"foil",art:rendition("art_crop",alias),normal:rendition("normal",alias),large:rendition("large",alias)};
const now=Date.now(),published=structuredClone(bootstrap),before=structuredClone(bootstrap);
before.coverage.approvedIdentical--;before.coverage.unreviewed++;delete before.printings[alias];
published.source={kind:"scryfall-default-cards",updatedAt:new Date(Math.max(now,Date.parse(before.source.updatedAt)+1000)).toISOString()};
const foilDeck={id:"published-catalog-foil",kind:"import",name:"Catalog Art QA",cmd:[gisa],cards:{[gisa]:1,swamp:98,"sol-ring":1},pr:{[gisa]:pr},runs:[],notes:[],tests:[],opened:now,created:1,edited:1,status:"complete",newAt:{}};
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const deny=await localDenyProxy();
 const proxy={...deny.proxy,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy,executablePath:process.env.EC_WEBKIT}):chromium.launch({proxy,
   executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--disk-cache-size=1048576"]
 }));
 // Only this loopback fixture simulates an older complete packaged catalog.
 // Check the explicit response-byte digest against those real fixture bytes, not against the
 // checked-in published bundle that intentionally contains this tested alias.
 const priorBytes=Buffer.from(JSON.stringify(before));
 const digest=bytes=>createHash("sha256").update(bytes).digest("base64");
 let delayedBootstrapRequests=0,remoteCount=0,authorityCount=0;
 let remoteState="waiting",startRemote,allowRemote;
 const waiting=new Promise(r=>{startRemote=r}),release=new Promise(r=>{allowRemote=r});
 // A real second loopback HTTP origin is necessary for dedicated workers:
 // Playwright's browser page route interception does not handle every
 // engine's worker Fetch. Both page and worker make actual HTTP requests.
 const remote=http.createServer(async(req,res)=>{
   const send=body=>res.writeHead(200,{"Content-Type":"application/json","Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}).end(body);
   if(req.url==="/authority/commander-artwork-rights.json"){authorityCount++;return send(exactRightsBytes);}
   if(req.url==="/authority/commander-artwork.json"){authorityCount++;return send(priorBytes);}
   if(req.url==="/publisher/commander-artwork.json"){
     remoteCount++;
     if(remoteState==="waiting"){startRemote();await release;return send(JSON.stringify(published));}
     const invalid=structuredClone(published);
     invalid.source.updatedAt=new Date(Date.parse(published.source.updatedAt)+1000).toISOString();
     invalid.assets[invalid.printings[alias]].artist="untrusted";
     return send(JSON.stringify(invalid));
   }
   res.writeHead(404).end();
 });
 await new Promise((resolve,reject)=>{remote.once("error",reject);remote.listen(0,"127.0.0.1",resolve)});
 const origin="http://127.0.0.1:"+remote.address().port;
 const exactAppBytes=fs.readFileSync(path.join(__dirname,"..","app.js"));
 const fixtureApp=exactAppBytes.toString("utf8").replace(digest(exactBootstrapBytes),digest(priorBytes))
   .replace('const commanderArtworkPublished="'+publisher+'";','const commanderArtworkPublished="'+origin+'/publisher/commander-artwork.json";')
   .replace(/const commanderArtworkAuthorityBase=[^;]+;/,'const commanderArtworkAuthorityBase="'+origin+'/authority/";');
 assert(fixtureApp.includes(origin+"/publisher/commander-artwork.json")&&fixtureApp.includes(origin+"/authority/"),"fixture uses real local HTTP origin");
 const fixtureAppBytes=Buffer.from(fixtureApp);
 const fixtureAppHash=createHash("sha256").update(fixtureAppBytes).digest("hex");
 const fixtureIndexBytes=Buffer.from(stripNetworkHints(fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8")
   .replace(/app\.js\?v=5\.0\.release-[a-f0-9]{64}/g,"app.js?v=5.0.release-"+fixtureAppHash)));
 const shell=await serveHomeScreen(()=>process.cwd(),{transform:async(name,bytes)=>{
   if(/^\/data\/commander-artwork(?:-rights)?\.json$/.test(name)){
     delayedBootstrapRequests++;
     await new Promise(resolve=>setTimeout(resolve,5200));
     throw Error("Simulated retained service worker asset rejection");
   }
   return name==="/app.js"?fixtureAppBytes:name==="/index.html"?fixtureIndexBytes:bytes;
 }});
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(ctx,"Catalog Artwork QA",{decks:{[foilDeck.id]:foilDeck}});
  const seen=[];
  await ctx.route(u=>u.origin!==new URL(shell.base).origin&&u.origin!==origin,async r=>{
    const u=r.request().url();
    if(u.startsWith("https://cards.scryfall.io/")){
      seen.push(u);
      if(u===asset.url&&process.env.EC_CURRENT_GISA_ART)return r.fulfill({path:process.env.EC_CURRENT_GISA_ART,contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*"}});
      return r.fulfill({contentType:"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*"},body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#303638"/></svg>'});
    }
    return r.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(16000);
  await p.goto(shell.base+"#/list/"+foilDeck.id,{waitUntil:"domcontentloaded"});
  const layer=p.locator(".decklist-commander-art");
  await layer.waitFor();
  const originalCard=p.locator("#sec-Commander button.open img");
  await originalCard.waitFor();
  // The two deliberate 5.2-second bootstrap failures occur sequentially to bound memory.
  // Allow both fallback reads, verification and parsing before the publisher deadline.
  const waitRemote=(promise)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("catalog request did not start")),25000)})]).finally(()=>clearTimeout(timer));};
  await originalCard.scrollIntoViewIfNeeded();
  const rect=await originalCard.boundingBox();
  await p.evaluate(()=>window.qaOriginalNode=document.querySelector("#sec-Commander button.open img"));
  await waitRemote(waiting);
  assert.equal(await layer.locator("img[data-commander-rights-image]").count(),0);
  await layer.locator("img[data-commander-full-card]").waitFor({state:"attached"});
  assert.equal(await layer.locator("img[data-commander-full-card]").getAttribute("src"),pr.normal);
  assert.equal(await originalCard.getAttribute("src"),pr.normal);
  assert.match(await p.locator("#sec-Commander .grid-finish").innerText(),/Foil/i);
  allowRemote();
  const art=layer.locator("img[data-commander-rights-image]");
  await art.waitFor({state:"attached"});
  assert.equal(await art.getAttribute("src"),asset.url);
  await art.evaluate(img=>img.decode());
  if(process.env.EC_CURRENT_GISA_ART)assert.equal(await art.evaluate(img=>img.naturalWidth),626);
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").innerText(),"Art by Karla Ortiz");
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").getAttribute("data-full-attribution"),"Art by Karla Ortiz · © Wizards of the Coast LLC");
  assert(await p.evaluate(()=>window.qaOriginalNode===document.querySelector("#sec-Commander button.open img")));
  const after=await originalCard.boundingBox();
  assert(rect&&after&&Math.abs(rect.y-after.y)<=1,"catalog completion did not move the current card");
  assert.deepEqual(await p.evaluate(({id,slug})=>JSON.parse(localStorage.ec5).decks[id].pr[slug],{id:foilDeck.id,slug:gisa}),pr);
  await p.waitForFunction(async ({alias,source})=>{
    const saved=await new Promise(resolve=>{
      const req=indexedDB.open("ec5-shared-printings-v1",1);
      req.onerror=()=>resolve(null);
      req.onsuccess=()=>{
        const db=req.result;
        const txn=db.transaction("snapshots","readonly");
        const out=txn.objectStore("snapshots").get("ec5-commander-artwork-v1");
        txn.oncomplete=()=>{db.close();resolve(out.result||null)};
        txn.onabort=txn.onerror=()=>{db.close();resolve(null)};
      };
    });
    return saved?.printings?.[alias]&&saved?.source?.updatedAt===source;
  },{alias,source:published.source.updatedAt});
  remoteState="invalid";
  await p.reload({waitUntil:"domcontentloaded"});
  await art.waitFor({state:"attached"});
  assert.equal(await art.getAttribute("src"),asset.url);
  await p.waitForTimeout(600);
  assert(remoteCount>=2,"bad newer publisher reply was exercised");
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").innerText(),"Art by Karla Ortiz");
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").getAttribute("aria-label"),"Art by Karla Ortiz");
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").getAttribute("data-full-attribution"),"Art by Karla Ortiz · © Wizards of the Coast LLC");
  assert.equal(await p.getByText("untrusted",{exact:false}).count(),0);
  assert(!seen.some(u=>u.includes("/art_crop/")&&u.includes(alias)),"only the approved identical rendition was requested");
  assert.equal(await originalCard.getAttribute("src"),pr.normal);
  assert(delayedBootstrapRequests>=2,"both cold digest-pinned artwork files crossed the retired 4.5 s deadline");
  assert(authorityCount>=2,"the immutable authority recovered both package files from a retained worker rejection");
  console.log(wk?"WebKit":"Chromium","immutable package authority recovered a retained-worker rejection; published exact alias rendered without movement; cached good data survives invalid newer response; exact foil and data retained");
 }finally{allowRemote();await browser.close();await shell.close();await new Promise(resolve=>{remote.close(resolve);remote.closeAllConnections()});await deny.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
