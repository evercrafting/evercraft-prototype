const assert=require("node:assert/strict");
const fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const root=path.resolve(__dirname,"../..");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",wk=engine==="webkit";
const allowed=new Set(["/collections/binder-preview.mjs","/collections/collection-store.mjs","/collections/binder-preview.css"]);
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==="/"){res.setHeader("Content-Type","text/html");return res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--ec-type-body:16px;--ec-type-subhead:14px;--ec-type-caption:13px;--font:Arial}body{margin:0}</style><link rel="stylesheet" href="/collections/binder-preview.css"><div id="collections-preview"></div>');}
  if(!allowed.has(req.url)){res.statusCode=404;return res.end();}
  res.setHeader("Content-Type",req.url.endsWith(".css")?"text/css":"text/javascript");fs.createReadStream(path.join(root,req.url)).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const width of [320,375,390,430,1280]){
   const context=await browser.newContext({...width<1024?devices[wk?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:844},reducedMotion:"reduce"});
   const page=await context.newPage();await page.goto(origin);
   await page.evaluate(async()=>{
    const {mountBinderPreview,createCollectionNativeControls}=await import("/collections/binder-preview.mjs");
    const host=document.getElementById("collections-preview"),guard=createCollectionNativeControls(host);
    for(const type of ["input","click","submit"])host.addEventListener(type,event=>{if(!guard.allows(event)){event.preventDefault();event.stopImmediatePropagation();}},true);
    const rows=Array.from({length:13},(_,n)=>({id:"60000000-0000-4000-8000-"+String(n+1).padStart(12,"0"),name:"Fixture Card",set:"set"+n,collector_number:String(n+1),games:["paper"],finishes:["nonfoil"],lang:"en"}));
    const inventory={version:1,binders:[],cards:[{printing:rows[0].id,set:rows[0].set,collector:rows[0].collector_number,finish:"nonfoil",quantity:1,binder:null}]};
    window.qaCollection={rows,lookups:[]};
    await mountBinderPreview(host,{read:async()=>inventory,describe:id=>rows.find(r=>r.id===id),search:(query,{signal})=>new Promise(resolve=>window.qaCollection.lookups.push({query,signal,resolve})),prepare:async()=>{throw Error("No writes in search clearance");}},{registerControl:node=>guard.register(node)});
   });
   const browse=page.getByRole("searchbox",{name:"Search cards",exact:true}),browseClear=page.locator(".collection-browse-search>.collection-search-clear");
   await browse.waitFor();assert.equal(await browseClear.isVisible(),false);
   const owned=page.locator(".binder-preview-grid li:not(.binder-empty-pocket)"), pockets=page.locator(".binder-preview-grid li.binder-empty-pocket");
   const original=await owned.count();assert.equal(await pockets.count(),9-original,"physical binder page keeps nine sleeves");
   assert(original>0);await browse.fill("zzzz-no-match");assert.equal(await owned.count(),0);assert.equal(await pockets.count(),9,"no card matches; all sleeves are empty");assert.equal(await browseClear.isVisible(),true);
   const box=await browseClear.boundingBox();assert(box.width>=44&&box.height>=44);
   await browseClear.click();assert.equal(await browse.inputValue(),"");assert.equal(await browse.evaluate(e=>document.activeElement===e),true);assert.equal(await owned.count(),original);assert.equal(await pockets.count(),9-original);
   await browse.fill("again");await browseClear.focus();await page.keyboard.press("Enter");assert.equal(await browse.inputValue(),"");assert.equal(await browse.evaluate(e=>document.activeElement===e),true);
   const term=page.getByRole("searchbox",{name:"Find exact printing",exact:true}),lookupClear=term.locator("..").getByRole("button",{name:"Clear search"});
   await term.fill("slow");await page.getByRole("button",{name:"Find printings",exact:true}).click();
   await page.waitForFunction(()=>window.qaCollection.lookups.length===1);
   await lookupClear.click();assert.equal(await term.inputValue(),"");
   assert.equal(await page.evaluate(()=>window.qaCollection.lookups[0].signal.aborted),true);
   await page.evaluate(()=>window.qaCollection.lookups[0].resolve(window.qaCollection.rows));
   await page.evaluate(()=>new Promise(requestAnimationFrame));
   const filter=page.getByRole("searchbox",{name:"Filter printings by set, number or language"});
   assert.equal(await filter.count(),0,"aborted old lookup cannot reinsert printings");
   await term.fill("fresh");await page.getByRole("button",{name:"Find printings",exact:true}).click();
   await page.waitForFunction(()=>window.qaCollection.lookups.length===2);
   await page.evaluate(()=>window.qaCollection.lookups[1].resolve(window.qaCollection.rows));
   await filter.waitFor();const select=page.getByLabel("Exact printing",{exact:true}),all=await select.locator("option").count();
   assert.equal(all,14);await filter.fill("set12");assert.equal(await select.locator("option").count(),2);
   await filter.locator("..").getByRole("button",{name:"Clear search"}).click();assert.equal(await filter.inputValue(),"");assert.equal(await select.locator("option").count(),all);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await context.close();console.log(engine,width,"Collections browse clear, guarded controls, stale lookup and printing filter PASS");
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
