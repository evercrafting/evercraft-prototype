const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const baseline=process.env.EVERCRAFT_QA_BASELINE==="1";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const c=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
    await c.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    await useLocalLibrary(c,"Route offset fixture");
    await c.addInitScript(()=>{
      const scroll=Object.getOwnPropertyDescriptor(Element.prototype,"scrollTop");
      window.directRenderReads=0;
      Object.defineProperty(Element.prototype,"scrollTop",{...scroll,get(){
        if(this.matches("#app > main.screen")){
          const stack=new Error().stack||"";
          // Count the direct H -> re call only, not the subsequent header
          // geometry reads, which still need the current route’s offset.
          if(/(?:\bre@[^\n]*\nH@|\bat re \([^\n]*\n\s*at H \()/.test(stack)) directRenderReads++;
        }
        return scroll.get.call(this);
      }});
    });
    const p=await c.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto(host.base+"#/home");
    const home=p.locator(".home-page");
    const expected=await home.evaluate(el=>{el.scrollTop=220;return el.scrollTop});
    assert(expected>0);
    const samples=[];
    async function move(value,selector){
      const before=await p.evaluate(()=>directRenderReads);
      await p.evaluate(value=>location.hash="#/"+value,value);
      await p.locator(selector).waitFor({state:"attached"});
      samples.push((await p.evaluate(()=>directRenderReads))-before);
    }
    for(let i=0;i<4;i++){
      await move("decks",".deck-library-label");
      await move("cards",".directory-hero h1");
      await move("tools",".tools-hero h1");
      await move("new",".magic-original-art h1");
      await move("home","#home-title");
      assert.equal(await home.evaluate(el=>el.scrollTop),expected);
    }
    if(baseline)assert(samples.every(n=>n>=1),"old render reads the outgoing scroll position again");
    else assert.deepEqual(samples,Array(samples.length).fill(0),"route entry must not re-read outgoing scroll from the redraw helper");
    await move("list/gisa","#listmain");
    const list=p.locator("#listmain");
    const deckOffset=await list.evaluate(el=>{el.scrollTop=170;return el.scrollTop});
    assert(deckOffset>0);
    await move("deck/gisa",".deck-overview");
    await move("list/gisa","#listmain");
    assert.equal(await list.evaluate(el=>el.scrollTop),deckOffset);
    assert.deepEqual(errors,[]);
    console.log((wk?"WebKit":"Chromium")+": "+samples.slice(0,20).reduce((a,b)=>a+b,0)+" redundant outer render scroll reads over 20 route visits; exact Home and Decklist offsets preserved.");
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
