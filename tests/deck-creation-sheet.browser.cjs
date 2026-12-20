const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const shotRoot=process.env.EC_DECK_CREATION_SHOTS;
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,height,installed] of [[320,568,false],[390,844,true],[667,270,true],[1440,900,false]]){
   const ctx=await browser.newContext({...((width>1000)?{hasTouch:true}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(ctx,"New Deck draft fixture");
    await ctx.addInitScript(standalone=>{
     if(standalone)Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
     // Override the entire property: WebKit's MediaDevices methods may be read-only.
     Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{enumerateDevices:async()=>[{kind:"videoinput",deviceId:"main",label:"Back camera"}],getUserMedia:async()=>{throw new DOMException("Fixture camera permission denied","NotAllowedError")}}});
    },installed);
    await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(26000);
    await p.goto(host.base+"#/decks");
    if(installed)await p.evaluate(()=>{document.documentElement.style.setProperty("--sat","15px");document.documentElement.style.setProperty("--sab","21px");});
    const shot=async mode=>{if(shotRoot)await p.screenshot({path:require("node:path").join(shotRoot,(wk?"webkit":"chromium")+"-"+width+"-"+mode+".png")})};
    // Built-in samples are initialized in memory and first persisted when a real deck is saved.
    // Count and compare user-created IDs, while verifying that any built-in entries retain their expected kind.
    const userIds=()=>p.evaluate(()=>{
      const decks=JSON.parse(localStorage.ec5).decks||{},seed={gandalf:"sample",mdfc:"test",kaalia:"sample",gisa:"sample"};
      for(const [id,kind] of Object.entries(seed))if(decks[id]&&decks[id].kind!==kind)throw Error("Unexpected kind for seeded "+id);
      return Object.keys(decks).filter(id=>!Object.hasOwn(seed,id)).sort();
    });
    const initialIds=await userIds(),num=async()=>(await userIds()).length,starting=initialIds.length;
    const menu=()=>p.getByRole("button",{name:"New Deck",exact:true});
    const choose=async (name)=>{await menu().tap();await p.getByRole("button",{name:new RegExp("^"+name)}).tap()};
    const pull=async (node,{dx=0,dy=105}={})=>node.evaluate((el,{dx,dy})=>{
      const box=el.getBoundingClientRect();
      for(const [type,step] of [["touchstart",0],["touchmove",.35],["touchmove",1],["touchend",1]]){
       const point={identifier:3,clientX:box.x+box.width/2+dx*step,clientY:box.y+Math.min(11,box.height/2)+dy*step};
       const ev=new Event(type,{bubbles:true,cancelable:true});
       Object.defineProperties(ev,{touches:{value:type==="touchend"?[]:[point]},changedTouches:{value:[point]}});
       el.dispatchEvent(ev);
      }
    },{dx,dy});
    const testName="Local unfinished scratch deck";
    const scratch=p.getByRole("dialog",{name:"Build from scratch"});
    await choose("Build from scratch");const name=scratch.locator("#ndname");
    await name.fill(testName);
    const gisa=scratch.getByRole("button",{name:/^Ghoulcaller Gisa/});await gisa.tap();
    await scratch.locator("#ndsel .ndc b").getByText("Ghoulcaller Gisa").waitFor();
    await name.blur();
    await scratch.locator('#ndsel img[src="img/t/ghoulcaller-gisa.webp"]').evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw Error("Missing commander thumbnail")});
    await shot("scratch");
    await pull(scratch.locator(".sheet-scroll"));await scratch.waitFor({state:"visible"});
    await pull(scratch.locator(".ec-pull-row"),{dx:120,dy:26});await scratch.waitFor({state:"visible"});
    await pull(scratch.locator(".ec-pull-row"));await scratch.waitFor({state:"detached"});
    await choose("Build from scratch");assert.equal(await name.inputValue(),testName);
    await scratch.locator("#ndsel .ndc b").getByText("Ghoulcaller Gisa").waitFor();
    const close=scratch.getByRole("button",{name:"Close",exact:true});
    const x=await close.evaluate(el=>{const r=el.getBoundingClientRect();const title=el.parentElement.querySelector("h3").getBoundingClientRect();return {hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),h:r.height,w:r.width,r:r.right,edge:el.closest(".sheet").getBoundingClientRect().right,sameRow:r.y<title.bottom&&r.bottom>title.y,opaque:getComputedStyle(el.closest(".sheet")).getPropertyValue("--ec-glass-opacity").trim()}});
    assert(x.hit&&x.h>=44&&x.w>=44&&x.sameRow&&x.edge-x.r<=40&&Number(x.opaque)===.82,JSON.stringify(x));await close.tap();await scratch.waitFor({state:"detached"});
    const scan=p.getByRole("dialog",{name:"Scan a deck"}),scanCamera=scan.getByRole("button",{name:"Scan commander",exact:true});
    await choose("Scan a deck");
    assert.equal(await scan.locator("#ndname,#ndgo").count(),0);
    const geometry=await scanCamera.evaluate(el=>{
      const r=el.getBoundingClientRect(),search=el.parentElement.querySelector(".search").getBoundingClientRect();
      return {width:r.width,height:r.height,aligned:Math.abs(r.y-search.y)<1,searchHeight:search.height,gap:r.left-search.right,inside:r.right<=innerWidth};
    });
    assert(geometry.width===44&&geometry.height===44&&geometry.aligned&&geometry.searchHeight===44&&geometry.gap>=4&&geometry.inside,JSON.stringify(geometry));
    await shot("scan");
    await scanCamera.tap();
    const camera=p.getByRole("dialog",{name:"Scan a card"});
    await camera.getByText("Camera access was blocked.",{exact:true}).waitFor();
    await pull(camera.locator(".ec-pull-row"));
    await camera.waitFor({state:"detached"});
    assert.equal(await num(),starting,"denied camera cannot create a deck");
    await scan.getByRole("button",{name:"Close",exact:true}).tap();await scan.waitFor({state:"detached"});
    await choose("Scan a deck");assert.equal(await scan.locator("#ndname,#ndgo").count(),0);
    await scan.getByRole("button",{name:"Close",exact:true}).tap();await scan.waitFor({state:"detached"});
    await choose("Import Deck");
    const im=p.locator(".sheet.import-route-sheet"),input=im.locator("#ptext");
    const draft="Commander\n1 Ghoulcaller Gisa\n\nDeck\n1 Sol Ring";
    await input.fill(draft);await input.blur();await shot("import");
    await im.locator("details.import-extras summary").tap();
    await im.getByText("Try a sample",{exact:true}).waitFor();
    await pull(im.locator(".ec-pull-row"));
    await im.waitFor({state:"detached"});
    await choose("Import Deck");assert.equal(await input.inputValue(),draft);
    await im.getByRole("button",{name:"Close Import Deck",exact:true}).tap();
    await im.waitFor({state:"detached"});
    await choose("Import Deck");assert.equal(await input.inputValue(),draft);
    await p.keyboard.press("Escape");await im.waitFor({state:"detached"});
    await choose("Build from scratch");assert.equal(await name.inputValue(),testName);
    await p.evaluate(()=>window.dispatchEvent(new CustomEvent("evercraft:account-changed",{detail:{generation:17}})));
    await scratch.waitFor({state:"detached"});
    await choose("Build from scratch");assert.equal(await name.inputValue(),"");
    await scratch.getByRole("button",{name:"Close",exact:true}).tap();await scratch.waitFor({state:"detached"});
    await choose("Import Deck");assert.equal(await input.inputValue(),"");
    await input.fill("Previous identity pasted text");
    const priorSurface=await p.locator("#app > main.screen").elementHandle();
    await p.evaluate(()=>window.dispatchEvent(new CustomEvent("evercraft:account-changed",{detail:{generation:18}})));
    await im.waitFor({state:"visible"});
    assert.equal(await input.inputValue(),"");
    assert.equal(await priorSurface.evaluate(e=>e.isConnected),false);
    assert.equal(await num(),starting);
    // The identity change deliberately remounts the open Import sheet; close it before a separate creation journey.
    await im.getByRole("button",{name:"Close Import Deck",exact:true}).tap();await im.waitFor({state:"detached"});
    // A normal manual commander choice is the confirmation, not a setup-only
    // selection. Permission denial must preserve the single created draft.
    await choose("Scan a deck");
    await scan.getByRole("button",{name:/^Kaalia of the Vast/}).tap();
    await p.waitForURL(/#\/list\/d/);
    await camera.getByText("Camera access was blocked.",{exact:true}).waitFor();
    await camera.getByText("1 / 100 cards saved",{exact:true}).waitFor();
    assert.equal(await num(),starting+1);
    const newId=await p.evaluate(()=>location.hash.split("/")[2]);
    assert.deepEqual(await userIds(),[...initialIds,newId].sort(),"only the confirmed draft was created");
    const deck=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks[location.hash.split("/")[2]]);
    assert.equal(deck.name,"Kaalia of the Vast Deck");
    assert.deepEqual(deck.cmd,["kaalia-of-the-vast"]);
    await camera.getByRole("button",{name:"Review deck",exact:true}).tap();
    await camera.waitFor({state:"detached"});
    assert.equal(await num(),starting+1);
    assert.deepEqual(await userIds(),[...initialIds,newId].sort(),"review returns to the same draft");
    assert.deepEqual(errors,[]);
    console.log(wk?"webkit":"chromium",width,height,installed?"installed model":"browser","independent scratch/import drafts, gestures, account change, compact scan selection and exactly one automatic draft PASS");
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
