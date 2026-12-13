const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd()),wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const device of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
      await useLocalLibrary(context,"Title QA");
      await context.route(url=>url.origin!==new URL(server.base).origin,route=>route.abort());
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(17000);
      page.on("pageerror",error=>errors.push(error.message));
      const url=server.base+"#/list/gisa";
      await page.goto(url,{waitUntil:"domcontentloaded"});
      const heading=page.locator("h1.decklist-title"),name=heading.locator(".decklist-title-text");
      await name.waitFor();
      const original=await name.innerText();
      const styles=el=>{
        const s=getComputedStyle(el),box=el.getBoundingClientRect();
        return {font:s.fontFamily,size:s.fontSize,weight:s.fontWeight,color:s.color,align:s.textAlign,
          letter:s.letterSpacing,line:s.lineHeight,shadow:s.textShadow,left:box.left,top:box.top,width:box.width,height:box.height};
      };
      const before=await name.evaluate(styles);
      const art=page.locator(".decklist-commander-art");
      const artBefore=await art.boundingBox();
      const screen=await page.locator("#listmain").evaluate(el=>{window.titleScreen=el;return el.scrollTop});
      await name.evaluate(el=>window.titleText=el);
      await name.tap({position:{x:Math.min(18,before.width/2),y:Math.min(12,before.height/2)}});
      await page.getByRole("textbox",{name:"Deck name",exact:true}).waitFor();
      assert(await name.evaluate(el=>el===window.titleText&&document.activeElement===el));
      assert.deepEqual(await name.evaluate(styles),before);
      assert.deepEqual(await art.boundingBox(),artBefore);
      assert.equal(await heading.locator("input,textarea").count(),0);
      assert.equal(await name.getAttribute("enterkeyhint"),"done");
      assert.equal(await name.getAttribute("autocomplete"),"off");
      assert.equal(await name.getAttribute("spellcheck"),"false");
      assert(await name.evaluate(el=>el.contains(getSelection().focusNode)&&getSelection().isCollapsed&&getSelection().focusOffset<el.textContent.length));
      await name.press("Home");
      await name.press("ArrowRight");
      await name.press("Backspace");
      assert.equal((await name.textContent()).length,original.length-1);
      await name.press("Escape");
      assert.equal(await name.innerText(),original);
      await name.tap();
      await name.evaluate(el=>{
        const select=getSelection(),range=document.createRange();
        range.selectNodeContents(el); select.removeAllRanges();select.addRange(range);
      });
      assert.equal(await name.evaluate(()=>getSelection().toString()),original);
      const custom="Gisa’s Library of Zombies and Very Long Commander Deck Names";
      await name.evaluate((el,custom)=>{
        const clip=new DataTransfer();
        clip.setData("text/plain",custom);
        clip.setData("text/html","<b>Never insert this</b>");
        el.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:clip}));
      },custom);
      assert.equal(await name.textContent(),custom);
      assert.equal(await name.locator("b").count(),0);
      assert((await name.boundingBox()).height>parseFloat(before.line));
      assert.deepEqual(await art.boundingBox(),artBefore);
      await name.press("Enter");
      assert.equal(await name.getAttribute("role"),"button");
      assert.equal(await name.innerText(),custom);
      assert(await page.locator("#listmain").evaluate(el=>el===window.titleScreen));
      assert.equal(await page.locator("#listmain").evaluate(el=>el.scrollTop),screen);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.name),custom);
      await page.reload({waitUntil:"domcontentloaded"});
      assert.equal(await name.innerText(),custom);
      await name.tap();
      await name.press("ControlOrMeta+a");
      await name.press("Backspace");
      await name.press("Enter");
      assert.equal(await name.getAttribute("aria-invalid"),"true");
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.name),custom);
      await name.press("Escape");
      assert.equal(await name.innerText(),custom);
      await heading.getByRole("button",{name:"Edit deck name",exact:true}).tap();
      await name.press("ControlOrMeta+a");
      await page.keyboard.insertText("Saved in place");
      await heading.getByRole("button",{name:"Save deck name",exact:true}).tap();
      assert.equal(await name.innerText(),"Saved in place");
      await name.tap();
      await name.press("ControlOrMeta+a");
      await page.keyboard.insertText("Cancel this draft");
      await page.locator(".decklist-stats").tap();
      assert.equal(await name.innerText(),"Saved in place");
      await page.evaluate(()=>location.hash="#/decks");
      await page.getByRole("link",{name:"Open Saved in place",exact:true}).waitFor();
      assert.deepEqual(errors,[]);
      console.log(device,"PASS: same title DOM and geometry, cursor edit, native selection, plain-text paste, wrapping, Done, confirm, Cancel and persisted library name");
      await context.close();
    }
  }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
