const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",wk=engine==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{for(const width of [320,390,430,1280]){
  const context=await browser.newContext({...width<1024?devices[wk?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(context,"Search clear QA");
  await context.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await context.newPage();await page.goto(host.base+"#/decks");
  const field=page.getByRole("searchbox",{name:"Search decks"}),clear=page.locator(".library-search>.ec-search-clear"),sort=page.getByRole("combobox",{name:"Sort decks"});
  await field.waitFor();const choice=await sort.inputValue(),originalCount=await page.locator("#dlist>.library-cover").count();
  assert(originalCount>0);assert.equal(await clear.isVisible(),false);
  const before=await page.locator(".library-search").boundingBox();
  await field.fill("zzzz-no-match");assert.equal(await clear.isVisible(),true);
  const box=await clear.boundingBox();assert(box.width>=44&&box.height>=44);
  assert.equal(await page.locator("#dlist>.library-cover").count(),0);
  await clear.click();assert.equal(await field.inputValue(),"");assert.equal(await field.evaluate(e=>document.activeElement===e),true);
  assert.equal(await clear.isVisible(),false);assert.equal(await sort.inputValue(),choice);
  assert.equal(await page.locator("#dlist>.library-cover").count(),originalCount);
  const after=await page.locator(".library-search").boundingBox();
  for(const key of ["x","y","width","height"])assert(Math.abs(before[key]-after[key])<=1,"Library toolbar must not move");
  await field.fill("again");await clear.focus();await page.keyboard.press("Enter");assert.equal(await field.inputValue(),"");assert.equal(await field.evaluate(e=>document.activeElement===e),true);
  await field.fill("inactive");await field.blur();await clear.click();assert.equal(await field.inputValue(),"");assert.equal(await field.evaluate(e=>document.activeElement===e),false);
  await page.goto(host.base+"#/list/gisa");const quick=page.locator("#deck-quick-query"),existing=page.locator(".decklist-clear-find");
  await quick.waitFor();assert.equal(await existing.count(),1);await page.locator("#deck-search-mode").selectOption("find");
  await quick.fill("zzzz-no-match");await existing.click();assert.equal(await quick.inputValue(),"");assert.equal(await quick.evaluate(e=>document.activeElement===e),true);
  assert.equal(await existing.isVisible(),false);
  await quick.fill("Gisa");await existing.click();assert.equal(await quick.inputValue(),"");assert.equal(await page.locator("#deck-search-mode").inputValue(),"find");
  await context.close();console.log(engine,width,"Library and Deck Edit clear, focus, sort and layout PASS");
 }}finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
