const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const root=path.resolve(__dirname,"..");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||(engine==="webkit"?390:360));
const height=width>=1000?800:width===390?844:800;
const shots=process.env.EVERCRAFT_QA_SHOTS;
const baseline=process.env.EVERCRAFT_POPUP_BASELINE;
const template=require("./fixtures/viewer-printings.json").find(c=>c.name==="Sol Ring");
const cors={"access-control-allow-origin":"*"};
const overlap=(a,b)=>!!a&&!!b&&a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;

(async()=>{
 const original=new Map();
 const serve=name=>{
  let body=fs.readFileSync(path.join(root,name.slice(1)));
  if(baseline&&["/app.js","/styles.css"].includes(name)){
   if(!original.has(name))original.set(name,cp.execFileSync("git",["show",baseline+":"+name.slice(1)],{cwd:root,maxBuffer:1e8}));
   body=original.get(name);
  }
  if(name==="/app.js"){
   const mark="Gn(),markLocalShell()";
   const text=body.toString();
   assert.equal(text.split(mark).length,2);
   const hook=[
    'window.popupsTest={',
    'subjects:()=>["ghoulcaller-gisa","swamp","arcane-signet","sol-ring"].map(k=>{const c=F[k]||ee(k);return c?{key:k,...priceSubject(c,null),type:c.tl}:{key:k};}),',
    'remember:r=>{rememberPriceRow(r);quoteUI();},',
    'refreshTokens:()=>zn(),tokens:()=>on().map(t=>t.info.n)',
    '};'
   ].join("\n");
   body=Buffer.from(text.replace(mark,hook+mark));
  }
  return body;
 };
 const crypto=require("node:crypto");
 const appHash=crypto.createHash("sha256").update(serve("/app.js")).digest("hex");
 const cssBody=serve("/styles.css");
 const cssVersion=crypto.createHash("sha256").update(cssBody).digest("hex").slice(0,20);
 const cssIntegrity="sha256-"+crypto.createHash("sha256").update(cssBody).digest("base64");
 const currentCssIntegrity="sha256-"+crypto.createHash("sha256").update(fs.readFileSync(path.join(root,"styles.css"))).digest("base64");
 const host=await serveHomeScreen(()=>root,{transform:(name,bytes)=>{
  if(name==="/index.html")return Buffer.from(bytes.toString()
   .replace(/(app\.js\?v=5\.0\.release-)[a-f0-9]{64}/g,"$1"+appHash)
   .replace(/((?<![\w./-])styles\.css\?v=release-)[a-f0-9]{20}/g,"$1"+cssVersion)
   .replaceAll(currentCssIntegrity,cssIntegrity));
  if(["/app.js","/styles.css"].includes(name))return serve(name);
  return bytes;
 }});
 const browser=await(engine==="webkit"?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 let releasePrices=()=>{},failures=0,passed=0;
 try{
  const context=await browser.newContext({...(width<1000?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{}),
   viewport:{width,height},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
  const deck=(id,name)=>({id,name,kind:"custom",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:97,"arcane-signet":1},
   pr:{},runs:[],newAt:{},protect:[],notes:[],tests:[],status:"draft",visibility:"private",created:Date.now(),edited:Date.now(),opened:1,target:4});
  await useLocalLibrary(context,"Popup regression",{decks:{
   long:deck("long","Ghoulcaller Gisa: The Endless Horde of Zombies"),short:deck("short","Gisa Zombies")}});
  await context.addInitScript(()=>{
   window.priceHistory=[];
   new MutationObserver(()=>{
    const e=document.getElementById("deck-workspace-price");
    if(e&&window.priceHistory.at(-1)!==e.textContent)window.priceHistory.push(e.textContent);
   }).observe(document,{subtree:true,childList:true,characterData:true});
  });
  const gate=new Promise(resolve=>{releasePrices=resolve;});
  let rows=[],priceMode="hold";
  await context.route(url=>url.origin!==new URL(host.base).origin,async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(root,"img/sol-ring-lg.webp"),contentType:"image/webp"});
   if(url.hostname!=="api.scryfall.com")return route.abort();
   if(priceMode==="hold")await gate;
   if(priceMode==="fail")return route.abort();
   const match=id=>rows.find(r=>id.id?r.id===id.id:
    id.set&&id.collector_number?r.set===String(id.set).toLowerCase()&&String(r.collector_number)===String(id.collector_number):
    id.name&&r.name.toLowerCase()===String(id.name).toLowerCase());
   if(url.pathname==="/cards/collection"){
    const ids=req.postDataJSON()?.identifiers||[];
    const data=ids.map(match).filter(Boolean);
    return route.fulfill({json:{object:"list",data,not_found:ids.filter(id=>!match(id))},headers:cors}).catch(()=>{});
   }
   if(url.pathname==="/cards/search"){
    const query=(url.searchParams.get("q")||"").toLowerCase();
    const data=rows.filter(r=>query.includes(r.name.toLowerCase())||r.oracle_id&&query.includes(r.oracle_id));
    return route.fulfill(data.length?
     {json:{object:"list",total_cards:data.length,has_more:false,data},headers:cors}:
     {status:404,json:{object:"error",status:404,code:"not_found",details:"No cards found"},headers:cors}).catch(()=>{});
   }
   const named=url.searchParams.get("exact")||url.searchParams.get("fuzzy");
   const parts=url.pathname.split("/").slice(2).map(decodeURIComponent);
   const found=rows.find(r=>r.id===parts[0]||
    (parts.length>=2&&r.set===parts[0].toLowerCase()&&String(r.collector_number)===parts[1])||
    named&&r.name.toLowerCase()===named.toLowerCase());
   return route.fulfill(found?{json:found,headers:cors}:{status:404,json:{object:"error",status:404,code:"not_found"},headers:cors}).catch(()=>{});
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const act=async locator=>{const l=locator.first();await l.waitFor({state:"visible"});if(width<1000)await l.tap();else await l.click();};
  const shot=async name=>{if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,engine+"-"+width+"-"+name+".jpg"),type:"jpeg",quality:80});}};
  const check=async(name,fn)=>{
   try{await fn();passed++;console.log("PASS",engine,width,name);}
   catch(e){failures++;console.error("FAIL",engine,width,name,e.stack||e);await shot("failure-"+name.split(" ")[0]).catch(()=>{});}
  };
  await page.goto(host.base+"#/home");
  await page.waitForFunction(()=>window.popupsTest&&window.popupsTest.subjects().every(s=>s.name));
  const subjects=await page.evaluate(()=>window.popupsTest.subjects());
  rows=subjects.map((s,i)=>({...template,object:"card",id:s.id,oracle_id:s.oracle,name:s.name,
   set:s.set,collector_number:s.cn,lang:"en",type_line:s.type,layout:"normal",games:["paper"],digital:false,
   color_identity:s.key==="ghoulcaller-gisa"?["B"]:[],colors:[],finishes:["nonfoil"],
   legalities:{commander:"legal"},released_at:"2025-01-01",prices:{usd:["1.70","0.30","1.00","1.75"][i]},
   ...(s.key==="ghoulcaller-gisa"?{oracle_text:"At the beginning of combat on your turn, create a 2/2 black Zombie creature token."}:{})}));
  await page.evaluate(()=>location.hash="#/list/long");
  await page.locator("#listmain").waitFor();

  await check("price deck value stays in a loading state until all prices settle",async()=>{
   const value=page.locator("#deck-workspace-price");
   await page.waitForTimeout(400);
   const initialHeight=(await page.locator("#decklist-stats").boundingBox()).height;
   await page.evaluate(row=>window.popupsTest.remember(row),rows[0]);
   await page.waitForTimeout(200);
   await shot("price-loading");
   assert.equal(await value.textContent(),"Loading…");
   assert.equal(await value.getAttribute("aria-busy"),"true");
   assert.equal(await value.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,"loading text fits");
   await page.evaluate(row=>window.popupsTest.remember(row),rows[2]);
   await page.waitForTimeout(200);
   assert.equal(await value.textContent(),"Loading…");
   priceMode="ready";releasePrices();
   await page.waitForFunction(()=>document.getElementById("deck-workspace-price")?.textContent==="$31.80");
   assert.deepEqual(await page.evaluate(()=>window.priceHistory),["Loading…","$31.80"]);
   assert.equal(await value.getAttribute("aria-busy"),null);
   assert.equal((await page.locator("#decklist-stats").boundingBox()).height,initialHeight,"header height stays stable");
  });
  priceMode="ready";releasePrices();

  const material=async(selector,label)=>{
   const el=page.locator(selector).first();await el.waitFor({state:"visible"});
   const disable=await page.addStyleTag({content:"*,*::before,*::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}"});
   try{
    const m=await el.evaluate(e=>{
     const p=getComputedStyle(e,"::before"),s=getComputedStyle(e);
     const c=(p.backgroundColor.match(/[\d.]+/g)||[]).map(Number);
     return {c,opacity:Number(s.opacity)*Number(p.opacity),
      border:s.borderTopColor,borderWidth:s.borderTopWidth};
    });
    assert(m.c.length>=3&&m.c.slice(0,3).every(v=>v<=32),label+" has a dark fill: "+JSON.stringify(m));
    assert((m.c[3]??1)*m.opacity>=.94,label+" readable without blur: "+JSON.stringify(m));
    assert((m.c[3]??1)<1,label+" retains dark glass: "+JSON.stringify(m));
    const borderAlpha=Number(m.border.match(/rgba\([^)]*,\s*([\d.]+)\)/)?.[1]??1);
    assert(parseFloat(m.borderWidth)===0||borderAlpha<=.08,label+" has no visible outline: "+JSON.stringify(m));
   }finally{await disable.evaluate(e=>e.remove());}
  };

  await check("filter in-deck search filters tokens and restores them",async()=>{
   await page.locator("#sec-Tokens [data-token-name]").first().waitFor({state:"attached"});
   const tokens=await page.evaluate(()=>window.popupsTest.tokens());
   assert(tokens.includes("Zombie"),JSON.stringify(tokens));
   const input=page.locator("#deck-quick-query");
   await page.locator("#deck-search-mode").selectOption("find");
   await input.fill("Arcane");
   await page.locator("#sec-Artifact").waitFor();
   assert.equal(await page.locator("#sec-Tokens").isVisible(),false);
   assert.equal(await page.locator('#jump [data-jump="Tokens"]').isVisible(),false);
   await page.evaluate(()=>window.popupsTest.refreshTokens());
   assert.equal(await page.locator("#sec-Tokens").isVisible(),false,"asynchronous token refresh keeps the filter");
   await input.fill("zOmBiE");
   await page.locator("#sec-Tokens").waitFor({state:"visible"});
   assert.deepEqual(await page.locator("#sec-Tokens [data-token-name]").evaluateAll(es=>es.map(e=>e.dataset.tokenName)),["Zombie"]);
   assert.equal(await page.locator("#decklist-results .empty").count(),0);
   await input.fill("");
   assert.equal(await page.locator("#sec-Tokens").isVisible(),true);
   assert.deepEqual(await page.locator("#sec-Tokens [data-token-name]").evaluateAll(es=>es.map(e=>e.dataset.tokenName)),tokens);
   await page.locator("#deck-search-mode").selectOption("add");
  });

  await check("viewer notice leaves quantity controls and price visible",async()=>{
   if(await page.locator("#deck-search-mode").inputValue()==="find"){
    await page.locator("#deck-quick-query").fill("");
    await page.locator("#deck-search-mode").selectOption("add");
   }
   const card=page.locator("#g-swamp .open, #g-swamp [data-card]").first();
   await card.scrollIntoViewIfNeeded();await act(card);
   const viewer=page.locator(".viewer");
   await act(viewer.locator('[data-inc="swamp"]'));
   const notice=page.locator(".ec-notice").filter({hasText:"Card added"}).first();
   await notice.waitFor();await page.waitForTimeout(350);
   const verify=async label=>{
    const n=await notice.boundingBox(),market=await viewer.locator(".card-panel-market").boundingBox();
    assert(n&&market,label);
    assert(!overlap(n,market),label+": "+JSON.stringify({n,market}));
    assert(n.x>=0&&n.x+n.width<=width&&n.y>=0&&n.y+n.height<=height,label+" notice inside viewport");
   };
   await verify("initial");
   await shot("viewer-placement");
   await viewer.locator(".card-panel-market").evaluate(e=>{
    for(let n=e.parentElement;n;n=n.parentElement){
     if(n.scrollHeight>n.clientHeight+2&&/auto|scroll/.test(getComputedStyle(n).overflowY)){n.scrollTop+=80;break;}
    }
   });
   await page.waitForTimeout(250);await verify("after scrolling");
   await act(viewer.locator('[data-dec="swamp"]'));
   await page.waitForTimeout(250);
   await viewer.locator('button[data-a="close"]').first().click();
   await viewer.waitFor({state:"detached"});
  });

  await check("popups confirmation, search dropdown and deck chooser are readable without blur",async()=>{
   if(await page.locator(".viewer").count()){
    await page.locator(".viewer button[data-a=close]").click();
    await page.locator(".viewer").waitFor({state:"detached"});
   }
   await page.locator("#listmain").evaluate(e=>e.scrollTop=0);
   if(await page.locator("#deck-search-mode").inputValue()!=="add")await page.locator("#deck-search-mode").selectOption("add");
   await page.locator("#deck-quick-query").fill("Sol Ring");
   await page.locator("#deck-quick-results button[data-quick-add]").first().waitFor();
   const problems=[];
   const verify=async(sel,label)=>{try{await material(sel,label);}catch(e){problems.push(e.message);}};
   await verify("#deck-quick-results","search dropdown");

   await page.evaluate(()=>location.hash="#/cards");
   await page.locator("#cq").fill("Sol Ring");
   await act(page.locator('[data-cxpick="sol-ring"]'));
   await act(page.locator(".cdsheet .browse-card-quick-add"));
   const chooser=page.locator("dialog.discovery-deck-selector");
   await chooser.waitFor();
   await verify("dialog.discovery-deck-selector","deck chooser");
   await act(chooser.getByRole("button",{name:/^Gisa Zombies/}));
   await page.locator(".ec-notice[data-discovery-add]").waitFor();
   await page.waitForTimeout(350);
   await verify(".ec-notice[data-discovery-add]","Quick Add confirmation");
   await act(page.locator(".ec-notice[data-discovery-add]").getByRole("button",{name:"Undo",exact:true}));
   await page.waitForFunction(()=>!(JSON.parse(localStorage.ec5).decks.short.cards["sol-ring"]));

   await page.evaluate(()=>location.hash="#/list/short");
   await page.locator("#listmain").waitFor();
   await act(page.getByRole("button",{name:"Decklist options",exact:true}));
   const options=await page.locator(".sheet.decklist-option-sheet").evaluate(e=>getComputedStyle(e,"::before").backgroundColor);
   assert.equal(options,"rgba(43, 44, 47, 0.83)","other deck option sheets retain their material");
   assert.deepEqual(problems,[]);
  });

  await check("price failure settles without leaving the deck value loading",async()=>{
   await context.addInitScript(()=>{
    if(location.search.includes("price-failure"))localStorage.removeItem("evercraft.public-price-quotes.v1");
   });
   priceMode="fail";
   await page.goto(host.base+"?price-failure=1#/list/long");
   await page.locator("#deck-workspace-price").waitFor();
   await page.waitForFunction(()=>window.priceHistory.includes("Loading…"),null,{timeout:5000}).catch(()=>{});
   await page.waitForFunction(()=>{
    const e=document.getElementById("deck-workspace-price");
    return e&&e.textContent!=="Loading…"&&!e.hasAttribute("aria-busy");
   },null,{timeout:20000});
   assert.notEqual(await page.locator("#deck-workspace-price").textContent(),"Loading…");
  });
  assert.deepEqual(errors,[]);
  console.log(engine,width,passed+" passed,",failures+" failed");
 }finally{
  releasePrices();await browser.close();await host.close();
 }
 if(failures)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
