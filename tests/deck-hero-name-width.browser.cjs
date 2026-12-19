const assert=require("node:assert/strict");
const {webkit,chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
  chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-gpu"]}));
 try{
 for(const width of [320,390]){
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
  if(width===390)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(ctx,"Title QA");await ctx.route(u=>u.origin!==new URL(server.base).origin,r=>r.abort());
  const page=await ctx.newPage();
  await page.goto(server.base+"#/deck/gandalf",{waitUntil:"domcontentloaded"});
  const title=page.locator(".decklist-title-text"),origin=await title.innerText();
  const draft=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf);
  const saved=await draft();
  const rows=()=>title.evaluate(el=>{
   const r=document.createRange(),walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),ys=new Set();
   let node;while((node=walk.nextNode()))for(let i=0;i<node.length;i++){
    r.setStart(node,i);r.setEnd(node,i+1);
    const rect=r.getBoundingClientRect();if(rect.width>0)ys.add(Math.round(rect.top));
   }
   return ys.size;
  });
  await title.tap();
  await title.evaluate(el=>{const r=document.createRange(),s=getSelection();r.selectNodeContents(el);s.removeAllRanges();s.addRange(r)});
  const widthBefore=(await title.boundingBox()).width,name="Hero of the Light";
  for(const char of name){
   await page.keyboard.press(char===" "?"Space":char);
   assert.equal(await rows(),1,"short title must not wrap as each key comes in");
   assert.equal((await title.boundingBox()).width,widthBefore,"editing width must not follow the typed string");
  }
  assert.equal(await title.textContent(),name);
  assert.deepEqual(await draft(),saved,"no old-deck changes before explicit Save");
  await page.getByRole("button",{name:"Save deck name"}).tap();
  assert.equal(await title.innerText(),name);assert.equal(await rows(),1,"short saved title stays on one line");
  const after=await draft();assert.equal(after.name,name);assert.deepEqual(after.cards,saved.cards);assert.deepEqual(after.pr,saved.pr);
  await title.tap();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("A long deck title can still wrap naturally on a small screen");
  assert((await rows())>1);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.keyboard.press("Escape");assert.equal(await title.innerText(),name);
  assert.notEqual(origin,name);
  await page.reload({waitUntil:"domcontentloaded"});assert.equal(await title.innerText(),name);
  await ctx.close();
 }
 console.log("PASS: every typed prefix stays on one row; long titles wrap; Save and Escape preserve deck data.");
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
