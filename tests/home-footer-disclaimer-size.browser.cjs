// Home legal disclaimer (Fan Content + Scryfall notices) stays a compact legal-footer size.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const widths=(process.env.EVERCRAFT_QA_WIDTH||"320,390,430,1440").split(",").map(Number);
const remote=process.env.EVERCRAFT_FOOTER_URL;
(async()=>{
 const server=remote?{base:remote,close:async()=>{}}:await serveHomeScreen(()=>process.cwd());
 const browser=wk?await webkit.launch({executablePath:process.env.WEBKIT_BIN}):
   chromium.launch?await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}):null;
 try{
  for(const width of widths){
   const mobile=width<1000;
   const ctx=await browser.newContext({...(mobile?devices[wk?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height:mobile?844:900},serviceWorkers:"block",reducedMotion:"reduce"});
   if(!remote)await useLocalLibrary(ctx,"Footer QA",{decks:{footerqa:{id:"footerqa",name:"Footer QA deck",cmd:["gandalf-the-white"],cards:{"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private"}}});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
   const panel=page.locator("#app > main.screen > .evercraft-footer-panel");
   await panel.waitFor({timeout:20000});
   // Home restores its saved scroll offset briefly after entry; scroll like a user until the bottom settles.
   for(let i=0;i<12;i++){
    await page.locator("main.screen").evaluate(el=>el.scrollTop=el.scrollHeight);
    await page.keyboard.press("End").catch(()=>{});
    await page.waitForTimeout(250);
    const atEnd=await page.locator("main.screen").evaluate(el=>el.scrollTop+el.clientHeight>=el.scrollHeight-1);
    if(atEnd&&i>1)break;
   }
   await page.waitForTimeout(300);
   const measure=()=>page.evaluate(()=>{
    const q=s=>document.querySelector(s),cs=e=>getComputedStyle(e),r=e=>e.getBoundingClientRect();
    const p1=q("p.evercraft-footer-notice"),p2=q("p.evercraft-footer-source"),aside=q(".evercraft-page-notices"),panel=q(".evercraft-footer-panel"),foot=q(".evercraft-footer"),brand=q(".evercraft-footer-line b"),legal=q(".evercraft-footer-line a"),copy=q(".evercraft-footer-copyright");
    const dock=document.querySelector("#dock .cap-in")||document.querySelector("#capnav");
    const norm=t=>t.replace(/\s+/g," ").trim();
    return {shell:document.querySelector('meta[name="evercraft-shell-version"]')?.content,
     body:parseFloat(cs(document.body).fontSize),p1:parseFloat(cs(p1).fontSize),p2:parseFloat(cs(p2).fontSize),
     lh1:parseFloat(cs(p1).lineHeight)/parseFloat(cs(p1).fontSize),lh2:parseFloat(cs(p2).lineHeight)/parseFloat(cs(p2).fontSize),
     gap:+(r(p2).top-r(p1).bottom).toFixed(2),noticesToFooter:+(r(foot).top-r(aside).bottom).toFixed(2),
     brand:parseFloat(cs(brand).fontSize),legal:parseFloat(cs(legal).fontSize),copy:parseFloat(cs(copy).fontSize),
     panelOverflow:panel.scrollWidth>panel.clientWidth+1,docOverflow:document.documentElement.scrollWidth>innerWidth,
     dockTop:dock&&r(dock).height?+r(dock).top.toFixed(1):null,copyBottom:+r(copy).bottom.toFixed(1),
     controls:[...aside.querySelectorAll("a,button")].map(el=>{const par=el.closest("p.evercraft-footer-notice,p.evercraft-footer-source")||aside,c=cs(el),pc=cs(par);return {text:el.textContent.trim(),tag:el.tagName,size:parseFloat(c.fontSize),line:parseFloat(c.lineHeight),parentSize:parseFloat(pc.fontSize),parentLine:parseFloat(pc.lineHeight),height:+r(el).height.toFixed(2)};}),
     noticeLinks:[...aside.querySelectorAll("a")].map(a=>[a.textContent.trim(),a.getAttribute("href")]),
     legalColor:cs(legal).color,panelInk:cs(panel).color,brandColor:cs(brand).color,legalUnderline:cs(legal).textDecorationLine.includes("underline"),legalHeight:+r(legal).height.toFixed(1),
     legalHref:legal.getAttribute("href"),legalText:legal.textContent.trim(),brandText:brand.textContent.trim(),copyText:copy.textContent.trim(),
     p1Text:norm(p1.innerText),p2Text:norm(p2.innerText),panels:document.querySelectorAll(".evercraft-footer-panel").length};
   });
   const m=await measure();
   const label=(wk?"WebKit":"Chromium")+" "+width+"px "+(remote||"local")+" ";
   assert.equal(m.panels,1,label+JSON.stringify(m));
   for(const size of [m.p1,m.p2]){
    assert.equal(size,13,label+"disclaimer font-size "+size+"px is not the 13px caption role "+JSON.stringify(m));
    assert.ok(size<m.body,label+"disclaimer must be smaller than body copy");
   }
   assert.ok(m.lh1>=1.4&&m.lh1<=1.5&&m.lh2>=1.4&&m.lh2<=1.5,label+"line-height ratio "+JSON.stringify(m));
   assert.ok(m.gap>=8&&m.gap<=12,label+"paragraph gap "+m.gap);
   assert.ok(m.noticesToFooter>=20,label+"spacing above EverCraft row "+m.noticesToFooter);
   assert.equal(m.brand,17,label+"brand size unchanged");
   assert.equal(m.copy,13,label+"copyright size unchanged");
   assert.equal(m.legal,13,label+"Legal & Credits uses the 13px caption role");
   assert.ok(!m.panelOverflow&&!m.docOverflow,label+"overflow "+JSON.stringify(m));
   if(m.dockTop!==null)assert.ok(m.copyBottom<m.dockTop,label+"footer must clear the bottom dock "+JSON.stringify(m));
   assert.deepEqual(m.controls.map(c=>c.text),["Fan Content Policy","Scryfall"],label+"notice controls "+JSON.stringify(m.controls));
   for(const c of m.controls){
    assert.ok(Math.abs(c.size-c.parentSize)<0.01,label+c.text+" font-size "+c.size+"px differs from its paragraph "+c.parentSize+"px "+JSON.stringify(m.controls));
    assert.ok(Math.abs(c.line-c.parentLine)<0.01,label+c.text+" line-height "+c.line+"px differs from its paragraph "+c.parentLine+"px "+JSON.stringify(m.controls));
    assert.ok(Math.abs(c.size-13)<0.01,label+c.text+" font-size "+c.size+"px is not the 13px caption disclaimer size");
    assert.ok(Math.abs(c.line/c.size-1.45)<0.01,label+c.text+" line-height ratio "+(c.line/c.size));
   }
   assert.deepEqual(m.noticeLinks,[["Fan Content Policy","https://company.wizards.com/en/legal/fancontentpolicy"],["Scryfall","https://scryfall.com"]],label+"notice links");
   assert.equal(m.legalColor,m.panelInk,label+"Legal & Credits uses the muted footer secondary ink "+JSON.stringify([m.legalColor,m.panelInk]));
   assert.notEqual(m.legalColor,m.brandColor,label+"Legal & Credits is not bright body ink");
   assert.ok(m.legalUnderline,label+"Legal & Credits keeps its underline");
   assert.ok(m.legalHeight>=43.9,label+"Legal & Credits keeps a 44px target "+m.legalHeight);
   assert.equal(m.legalHref,"./privacy.html#artwork-credits");assert.equal(m.legalText,"Legal & Credits");
   assert.equal(m.brandText,"EverCraft™");assert.equal(m.copyText,"© 2026 EverCraft");
   assert.equal(m.p1Text,"EverCraft is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. © Wizards of the Coast LLC.");
   assert.equal(m.p2Text,"Card data and images courtesy of Scryfall. EverCraft is not produced by or endorsed by Scryfall. Prices are subject to change.");
   // Text zoom keeps the disclaimer proportional (rem-based) and free of overflow.
   const zoom=await page.addStyleTag({content:"html{font-size:200%}"});
   const z=await measure();
   for(const c of z.controls)assert.ok(Math.abs(c.size-c.parentSize)<.1&&Math.abs(c.line-c.parentLine)<.1&&Math.abs(c.size-13)<.1,label+"zoom "+c.text+" "+JSON.stringify(z.controls));
   // Type tokens are fixed px values, so 200% root text leaves the caption role at 13px without overflow.
   assert.ok(Math.abs(z.p1-m.p1)<.1&&Math.abs(z.p2-m.p2)<.1&&z.p1===13,label+"zoom keeps the caption role "+JSON.stringify(z));
   assert.ok(!z.panelOverflow&&!z.docOverflow,label+"zoom overflow "+JSON.stringify(z));
   await zoom.evaluate(el=>el.remove());
   assert.deepEqual(errors,[],label+"page errors");
   if(process.env.EVERCRAFT_FOOTER_SCREENSHOT)await page.screenshot({path:process.env.EVERCRAFT_FOOTER_SCREENSHOT+"-"+(wk?"webkit":"chromium")+"-"+width+".png"});
   console.log(label+"PASS "+JSON.stringify({shell:m.shell,controls:m.controls.map(c=>c.text+"="+c.size+"/"+c.line),p1:m.p1,p2:m.p2,lh:+m.lh1.toFixed(3),gap:m.gap,brand:m.brand,legal:m.legal,copy:m.copy,dockTop:m.dockTop,copyBottom:m.copyBottom}));
   await ctx.close();
  }
 } finally {await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
