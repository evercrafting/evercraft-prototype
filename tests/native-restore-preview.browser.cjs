const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const fs=require("node:fs/promises"),path=require("node:path"),http=require("node:http");
async function serveIsolatedPreview(root){
  const header=await fs.readFile(path.join(root,"_headers"),"utf8");
  const csp=header.match(/Content-Security-Policy: (.+)/)[1];
  assert(csp.includes("connect-src 'self'")&&csp.includes("form-action 'none'"));
  const types={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".woff2":"font/woff2"};
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,"http://127.0.0.1");
      // Mirror Pages' canonical HTML URL behavior, including during precache.
      const redirects={"/index.html":"/","/privacy.html":"/privacy","/native-qa.html":"/native-qa"};
      if(req.method==="GET"&&redirects[url.pathname])return res.writeHead(308,{Location:redirects[url.pathname]+url.search,"Cache-Control":"no-cache"}).end();
      const documents={"/":"/index.html","/privacy":"/privacy.html","/native-qa":"/native-qa.html"};
      const file=path.resolve(root,"."+decodeURIComponent(documents[url.pathname]||url.pathname));
      if(req.method!=="GET"||!file.startsWith(path.resolve(root)+path.sep))return res.writeHead(404).end();
      const bytes=await fs.readFile(file);
      res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Content-Security-Policy":csp,"Cache-Control":"no-cache","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"}).end(bytes);
    }catch{if(res.headersSent)res.destroy();else res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  return {base:"http://127.0.0.1:"+server.address().port+"/",close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const present=require(process.env.EC_NATIVE_FIXTURE).find(c=>c.name==="Sol Ring");
const faceId="22345678-1234-1234-1234-123456789012";
const art="https://cards.scryfall.io/art_crop/back/2/2/"+faceId+".jpg";
const backup={format:"evercraft-browser-backup",version:1,data:{cards:{},decks:{
  unsupported:{name:"Do not import",cmd:[],cards:{plains:1}},
  old:{name:"Private restore fixture",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"sol-ring":1,plains:30},
    pr:{"sol-ring":{id:present.id,set:present.set,cn:present.collector_number,finish:"foil"}},
    cover:{s:"sol-ring",printingId:faceId,art,col:"#121212"},notes:[]}
}}};
(async()=>{
  const host=await serveIsolatedPreview(process.env.EC_NATIVE_PREVIEW);
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const installed of (wk?[false,true]:[false])){
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"allow",acceptDownloads:true,reducedMotion:"reduce"});
      // The actual preview bootstrap owns initial local-only state; do not seed it here.
      if(installed)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
      const unexpected=[];
      await ctx.route(u=>u.origin!==new URL(host.base).origin,async r=>{
        unexpected.push([r.request().method(),new URL(r.request().url()).hostname]);return r.abort();
      });
      let p=await ctx.newPage();p.setDefaultTimeout(15000);
      const storage=()=>p.evaluate(()=>JSON.parse(localStorage.ec5));
      const privateRows=s=>Object.values(s.decks||{}).filter(d=>d.restoreFingerprint);
      const select=async()=>{
        await p.goto(host.base+"#/settings");
        assert.equal(await p.evaluate(()=>window.__EC5_NATIVE_QA),true);
        await p.getByRole("link",{name:/^Backup & restore/}).click();
        const chooser=p.waitForEvent("filechooser");
        await p.getByRole("button",{name:/^Restore a private deck copy/}).tap();
        await (await chooser).setFiles({name:"test-only-restore.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
        await p.getByText("1 deck couldn’t be restored and isn’t listed.",{exact:true}).waitFor();
        await p.getByRole("button",{name:/^Private restore fixture/}).tap();
      };
      await p.goto(host.base+"native-qa");
      await p.getByRole("link",{name:"Open backup & restore"}).click();
      await p.waitForFunction(()=>navigator.serviceWorker?.controller?.state==="activated",{},{timeout:60000});
      assert.equal(await p.evaluate(async()=>{
        const version=document.querySelector('meta[name="evercraft-shell-version"]').content;
        const cache=await caches.open(version);
        const index=await cache.match("index.html"),privacy=await cache.match("privacy.html");
        return !!await cache.match("monitor/client-errors.js?v=1")&&index?.redirected===true&&index.url===location.origin+"/"&&privacy?.redirected===true&&privacy.url===location.origin+"/privacy";
      }),true,"controlled exact shell with actual canonical redirects and monitor integrity pin");
      await select();
      await p.waitForURL(/#\/deck\/i/);
      const saved=await storage();let rows=privateRows(saved);
      assert.equal(rows.length,1);assert.equal(rows[0].visibility,"private");
      assert.equal(rows[0].pr["sol-ring"].id,present.id);assert.equal(rows[0].pr["sol-ring"].finish,"foil");
      assert.equal(rows[0].cover,null);
      assert.equal(rows[0].restoredCoverMetadata.art,art);
      assert.equal(rows[0].restoredCoverMetadata.printingId,faceId);
      const firstId=rows[0].id;
      // A real controlled reload, an explicitly canonicalized document URL,
      // and back navigation from the privacy page must not surface redirected
      // cache responses to WebKit. The same private copy must remain intact.
      await p.reload();
      assert.equal(privateRows(await storage()).length,1);
      await p.goto(host.base+"index.html#/settings");
      assert.equal(await p.evaluate(()=>window.__EC5_NATIVE_QA),true);
      for(const route of ["privacy.html","privacy"]){
        await p.goto(host.base+route);
        assert.equal(await p.title(),"Privacy · EverCraft");
        await p.getByRole("link",{name:"Back to Settings"}).click();
        assert.equal(privateRows(await storage()).length,1);
      }
      await p.goto(host.base+"#/settings/recovery");
      const download=async trigger=>{
        const event=p.waitForEvent("download",{timeout:30000});await trigger();
        const file=await event;assert.equal(await file.failure(),null);
        return JSON.parse(await fs.readFile(await file.path(),"utf8"));
      };
      const full=await download(()=>p.getByRole("button",{name:/^Download saved data/}).tap());
      assert.equal(full.format,"evercraft-browser-backup");assert.equal(full.data.decks[firstId].pr["sol-ring"].finish,"foil");assert(!Object.hasOwn(full.data,"session"));
      await p.getByRole("button",{name:/^Download one deck for restore/}).tap();
      const portable=await download(()=>p.locator('[data-a="download-portable-deck-backup"]').filter({hasText:"Private restore fixture"}).tap());
      assert.equal(portable.format,"evercraft-browser-backup");assert.deepEqual(Object.keys(portable.data.decks),[firstId]);assert(!Object.hasOwn(portable.data,"profile"));
      assert.equal(portable.data.decks[firstId].pr["sol-ring"].id,present.id);
      assert.equal(portable.data.decks[firstId].pr["sol-ring"].finish,"foil");
      await p.close();p=await ctx.newPage();p.setDefaultTimeout(15000);await p.goto(host.base+"#/settings");
      await p.waitForFunction(()=>navigator.serviceWorker?.controller?.state==="activated",{},{timeout:60000});
      assert.equal(privateRows(await storage()).length,1,"private restore survived close/reopen");
      await select();
      await p.locator(".ec-notice-detail").getByText("A private copy of this backup is already in your saved decks.",{exact:true}).waitFor();
      assert.equal(privateRows(await storage()).length,1);
      // Seed a previously edited synthetic copy, then reload before opening its next import.
      await p.evaluate(id=>{
        const data=JSON.parse(localStorage.ec5);
        data.decks[id].cards.plains=31;
        localStorage.setItem("ec5",JSON.stringify(data));
      },firstId);
      await p.reload();
      await select();await p.waitForURL(/#\/deck\/i/);
      rows=privateRows(await storage());assert.equal(rows.length,2);
      assert.equal(rows.find(d=>d.id===firstId).cards.plains,31);
      assert.equal(rows.find(d=>d.id!==firstId).cards.plains,30);
      assert.deepEqual(unexpected,[]);
      console.log(wk?"WebKit":"Chromium",installed?"installed-style":"browser","PASS controlled canonical-redirect QA shell, full/portable download, close/reopen, no external requests, private restore, retry and edited copy");
      await ctx.close();
    }
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
