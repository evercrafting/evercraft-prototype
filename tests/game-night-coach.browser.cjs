const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=(process.env.EVERCRAFT_QA_ENGINE||process.env.ENGINE)==="webkit";
const note={at:1765000000000,text:"Private fixture, not an account record.",
 review:{version:2,plan:"Tokens",advice:[{title:"A saved thought",body:"Keep a second token engine.",evidence:[]}],
 swap:{cut:"A",add:"B"}},replies:[{at:1765000000001,text:"A saved follow-up",review:{advice:[{body:"A saved answer."}]}}]};
const fixture={id:"fixture",name:"Private deck fixture",kind:"personal",cmd:["gandalf-the-white"],
 cards:{plains:6,"sol-ring":1},pr:{},newAt:{},notes:[note],runs:[],visibility:"private",status:"draft",
 opened:1765000000000,created:1765000000000,edited:1765000000000};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const origin=new URL(host.base).origin;
 try{
  for(const width of wk?[320,390]:[320,412,1024]){
   const context=await browser.newContext({
    ...(width<1000?devices[wk?"iPhone 13":"Pixel 7"]:{}),
    viewport:{width,height:830},reducedMotion:"reduce",serviceWorkers:"block"
   });
   await useLocalLibrary(context,"Pause QA",{decks:{fixture,empty:{...fixture,id:"empty",name:"Other deck",notes:[]}}});
   const requests=[];
   await context.route("**/*",r=>{
    const u=new URL(r.request().url());requests.push(u.pathname);
    if(u.origin===origin)return r.continue();
    if(u.hostname==="api.scryfall.com")return r.fulfill({status:404,contentType:"application/json",
     headers:{"access-control-allow-origin":"*"},body:'{"object":"error","code":"not_found"}'});
    return r.abort();
   });
   const page=await context.newPage();page.setDefaultTimeout(11000);
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   const go=hash=>page.goto(host.base+hash,{waitUntil:"domcontentloaded"});
   const noCompanion=async()=>{
    assert.equal(await page.locator(".caesar-dm,.caesar-launch,[data-a^='caesar-']").count(),0);
    assert.equal(await page.getByRole("button",{name:/Ask Caesar/}).count(),0);
    assert.equal(await page.evaluate(()=>typeof window.EvercraftGameNight),"undefined");
   };
   await go("#/deck/fixture");
   await page.locator(".deck-overview .decklist-title-text").filter({hasText:"Private deck fixture"}).waitFor();
   await noCompanion();
   const saved=page.getByRole("region",{name:"Saved game night notes"});
   await saved.getByText("Saved game night notes (1)",{exact:true}).click();
   await saved.locator(".note-history-entry>summary").click();
   await saved.getByText("A saved thought",{exact:true}).waitFor();
   await saved.getByText("A saved follow-up",{exact:true}).waitFor();
   assert.equal(await saved.locator("button,textarea,form").count(),0);
   await page.evaluate(()=>{
    const ghost=document.createElement("button");ghost.dataset.a="caesar-open";document.body.append(ghost);
    ghost.click();ghost.remove();
   });
   await noCompanion();
   for(const [legacy,expected,headline] of [
    ["#/caesar?prompt=old","#/tools","Forge"],
    ["#/ask-caesar","#/tools","Forge"],
    ["#/tools/CAESAR","#/tools","Forge"],
    ["#/deck/fixture/caesar","#/deck/fixture","Private deck fixture"]
   ]){
    await go(legacy);
    await page.waitForURL("**/"+expected);
    if(headline==="Forge")await page.getByRole("heading",{name:headline,exact:true}).waitFor();
    else await page.locator(".deck-overview .decklist-title-text").filter({hasText:headline}).waitFor();
    await noCompanion();
   }
   await go("#/deck/empty");
   await page.locator(".deck-overview .decklist-title-text").filter({hasText:"Other deck"}).waitFor();
   assert.equal(await page.locator("#notes").count(),0,"no empty placeholder");
   await go("#/tools/ask");await page.locator("#rqq").fill("CR 704.5f");
   await page.getByRole("button",{name:"Ask",exact:true}).click();
   await page.locator("#rans").getByText("Official rule 704.5f",{exact:true}).waitFor();
   await go("#/tools/stack");await page.getByRole("heading",{name:"Rules & Interactions",exact:true}).first().waitFor();
   await noCompanion();
   const stored=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.fixture.notes);
   assert.deepEqual(stored,[note]);
   assert.deepEqual(requests.filter(x=>/(?:^|\/)(?:game-night-coach\.js|ask-caesar\.webp|api\/caesar|api\/chat)(?:$|\/)/.test(x)),[]);
   assert.deepEqual(errors,[]);
   console.log(wk?"webkit":"chromium",width,"archive, old routes, zero companion loading, Rules and Stack PASS");
   await context.close();
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
