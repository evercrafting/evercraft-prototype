const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require(process.cwd()+"/tests/support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require(process.cwd()+"/tests/support/profile-deny-proxy.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",surfaces=process.env.SURFACE?[process.env.SURFACE]:["playtest","export"],root=process.cwd();
const out=process.env.EC_PLAYTEST_DECK_SHEET_SHOTS;if(out)fs.mkdirSync(out,{recursive:true});
(async()=>{
const host=await serveHomeScreen(()=>root,{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString()):bytes});
const deny=await localDenyProxy(host.base);
const browser=await(wk?webkit.launch({proxy:deny.proxy}):chromium.launch({proxy:deny.proxy,args:["--no-sandbox"]}));
try{
for(const surface of surfaces)for(const [width,height] of [[320,568],[390,844],[667,375],[1440,900]]){
const ctx=await browser.newContext({...devices[width>=768?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
try{
 const deck={id:"fixture",name:"Sheet QA deck",kind:"personal",cmd:["gandalf-the-white"],
  cards:{"sol-ring":1,"arcane-signet":1,plains:5},pr:{"sol-ring":{set:"fic",cn:"44",finish:"foil"},"arcane-signet":{set:"sld",cn:"1492",finish:"etched"}},
  visibility:"private",opened:1797266700000,edited:1797266700000,created:1797266700000,
  status:"complete",runs:[],notes:[],newAt:{}};
 await useLocalLibrary(ctx,"Visual consistency remaining controls QA",surface==="export"?{decks:{fixture:deck},shares:{fixture:{token:"local-test-link",deckId:"fixture",revoked:false}}}:{});
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(r.request().method()==="GET"&&u.origin===new URL(host.base).origin)return r.continue();if(u.hostname==="cards.scryfall.io")return r.fulfill({path:path.join(root,"img/sol-ring.webp"),contentType:"image/webp"});return r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",code:"not_found",details:"Isolated control audit"}})});
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(16000);p.on("pageerror",e=>errors.push(e.message));
 async function capture(name,selector,target){
  const scope=p.locator(selector).first();await scope.waitFor();if(target)await p.locator(target).first().scrollIntoViewIfNeeded();
  await p.evaluate(()=>document.fonts.ready);await p.mouse.move(1,1);
  const evidence=await scope.evaluate(el=>Array.from(el.querySelectorAll('button,a[href],input,textarea,select,summary,[role=button],.menu-div,.pt-stats,.pt-console,.pt-zone,.pt-extra')).filter(e=>{const closed=e.closest("details:not([open])");if(closed&&e!==closed&&!closed.querySelector(":scope > summary")?.contains(e))return false;let r=e.getBoundingClientRect();return r.width>0&&r.height>0}).map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {tag:e.tagName,id:e.id,cls:typeof e.className==="string"?e.className:"",label:e.getAttribute("aria-label")||e.textContent.trim().replace(/\s+/g," ").slice(0,70),w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10,bg:s.backgroundColor,border:s.borderTopColor,bottom:s.borderBottomColor,outline:s.outlineStyle,radius:s.borderRadius,color:s.color,font:s.fontSize,overflow:e.scrollWidth>e.clientWidth+2}}));
  const tonal="rgb(31, 31, 31)",clear="rgba(0, 0, 0, 0)";
  if(surface==="playtest"){
   const panels=evidence.filter(e=>e.cls.split(" ").some(c=>["pt-console","pt-zone","pt-extra"].includes(c)));
   assert(panels.length>=3);assert(panels.every(e=>e.bg==="rgb(28, 30, 33)"&&e.border===clear));
   for(const e of evidence.filter(e=>e.cls==="btn pt-restart"||e.cls==="chip"||e.id==="ptnote")){assert.equal(e.bg,tonal);assert.equal(e.border,clear);assert.equal(e.radius,"12px");assert(e.h>=44)}
   for(const e of evidence.filter(e=>e.cls.includes("ec-action--primary")))assert.equal(e.bg,"rgb(31, 31, 31)");
   const stats=evidence.find(e=>e.cls==="pt-stats");assert.equal(stats.border,clear);assert.equal(stats.bottom,clear);
   const cards=await scope.locator(".pt-c").evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height}}));
   assert(cards.every(e=>Math.abs(e.w/e.h-488/680)<.02),"approved card proportions");
  }else if(name==="deck-options"){
   const rows=evidence.filter(e=>e.cls==="printbtn");assert(rows.length>=5);assert(rows.every(e=>e.h>=44&&e.radius==="9px"));assert(rows.filter(e=>e.bottom===clear).length>=4);
   const destructive=evidence.find(e=>e.cls==="menu-div");assert(destructive&&destructive.h===1&&destructive.border!==clear,"intentional destructive divider retained");
  }else if(name==="export"){
   const preview=evidence.find(e=>e.id==="extext"),copy=evidence.find(e=>e.label==="Copy");assert(preview&&preview.bg==="rgb(23, 23, 25)"&&preview.radius==="12px","approved read-only export preview retained");
   assert(copy&&copy.h>=44);if(copy.cls==="btn"){assert.equal(copy.bg,tonal);assert.equal(copy.border,clear);assert.equal(copy.radius,"12px")}
  }else if(name==="share"){
   const field=evidence.find(e=>e.id==="shareurl"),copy=evidence.find(e=>e.label==="Copy link");assert(field&&field.bg===tonal&&field.h>=44);assert(copy&&copy.cls.includes("ec-action--secondary")&&copy.h>=44);
  }
  console.log("CONTROL_AUDIT",JSON.stringify({width,height,name,evidence}));if(out)await p.screenshot({path:path.join(out,width+"-"+name+".png"),scale:"css",animations:"disabled"});
 }
 if(surface==="playtest"){
  await p.goto(host.base+"#/play/gandalf");const action=name=>p.getByRole("button",{name,exact:true});await p.getByRole("heading",{name:"Opening hand"}).waitFor();
  await capture("opening",".pt-workspace");await action("Draw seven").click();
  await p.waitForFunction(()=>!document.querySelector(".pt-dealing")&&document.querySelectorAll('.pt-c[data-z="h"]').length===7);
  await capture("mulligan",".pt-workspace");await action("Keep 7").click();await p.getByRole("heading",{name:"Goldfish table"}).waitFor();
  await capture("goldfish",".pt-workspace");await action("Draw for turn 1").click();await p.waitForFunction(()=>!document.querySelector(".pt-dealing"));
  await p.locator('.pt-c[data-z="h"]').first().click();await capture("selected-card",".pt-workspace",".pt-actions");await action("Play to battlefield").click();
  assert.equal(await p.locator('.pt-c[data-z="b"]').count(),1);
  const tokens=p.locator('[data-playtest-detail="tokens"]');await tokens.locator("summary").click();await capture("tokens",".pt-workspace","#tkq");
  await p.getByText("Trial swaps & notes",{exact:true}).click();await capture("notes",".pt-workspace","#ptnote");
  const note=p.getByRole("textbox",{name:"Observation"});await note.focus();await p.keyboard.press("Shift+Tab");await p.keyboard.press("Tab");assert.deepEqual(await note.evaluate(e=>{const s=getComputedStyle(e);return [e===document.activeElement,s.outlineStyle,s.outlineWidth,s.outlineColor]}),[true,"solid","2px","rgb(142, 194, 230)"]);await note.fill("Disposable visual QA observation");await action("Save note").click();await p.getByText("Disposable visual QA observation",{exact:true}).waitFor();
 }else{
  await p.goto(host.base+"#/decks");await p.locator('[data-dmore="fixture"]').first().click();const options=p.locator(".deck-options-sheet");
  await capture("deck-options",".deck-options-sheet");await options.getByRole("button",{name:/^Export decklist/}).click();
  await capture("export",".deck-export-sheet");assert.match(await p.getByRole("textbox",{name:"Decklist text"}).inputValue(),/Sol Ring/i);
  await p.getByRole("button",{name:"Close",exact:true}).click();await p.locator('[data-dmore="fixture"]').first().click();await options.getByRole("button",{name:/^Share deck/}).click();
  await capture("share",".sheet");assert(await p.locator("#shareurl").isVisible());
 }
 assert.deepEqual(errors,[]);
}finally{await ctx.close()}
}
}finally{await browser.close();await deny.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
