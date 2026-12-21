const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const join="https://joinevercraft.com/join/";
const fixture={id:"private-fixture",name:"Private fixture must not enter metadata",kind:"personal",cmd:["gandalf-the-white"],cards:{plains:6},visibility:"private",opened:1765000000000,edited:1765000000000,created:1765000000000,pr:{},notes:[],runs:[],newAt:{}};
(async()=>{
 const server={base:process.env.EVERCRAFT_TEST_URL,close:async()=>{}},origin=new URL(server.base).origin;
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const mode of ["native","clipboard","manual"]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
   await useLocalLibrary(context,"Private fixture profile",{decks:{"private-fixture":fixture}});
   await context.route("**/*",r=>{const req=r.request(),u=new URL(req.url()),root=process.cwd(),rootUrl=new URL(server.base),p=require("node:path"),fs=require("node:fs");if(req.method()!=="GET"||u.origin!==rootUrl.origin||!u.pathname.startsWith(rootUrl.pathname))return r.abort();let name=u.pathname.slice(rootUrl.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";const file=p.resolve(root,name);return file.startsWith(root+p.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?r.continue():r.abort();});
   await context.addInitScript(mode=>{
    window.sent=[];
    Object.defineProperty(navigator,"share",{configurable:true,value:mode==="native"?data=>{window.sent.push(data);return Promise.resolve()}:undefined});
    Object.defineProperty(navigator,"clipboard",{configurable:true,value:mode==="clipboard"?{writeText:text=>{window.sent.push(text);return Promise.resolve()}}:undefined});
   },mode);
   const page=await context.newPage();
   await page.goto(server.base+"#/home");
   await page.getByRole("button",{name:"Open menu"}).click();
   await page.getByRole("button",{name:"Share EverCraft",exact:true}).click();
   if(mode==="manual"){
    const input=page.locator("#evercraft-invite-url");await input.waitFor();assert.equal(await input.inputValue(),join);
    const done=page.getByRole("button",{name:"Done",exact:true});
    const paint=await done.evaluate(el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.borderTopColor,el.getBoundingClientRect().height]});
    assert.deepEqual(paint,["rgb(41, 42, 44)","rgba(0, 0, 0, 0)",48]);
    if(process.env.EVERCRAFT_ENTRY_SHOTS)await page.screenshot({path:process.env.EVERCRAFT_ENTRY_SHOTS+"/manual-invite.png"});
    await done.focus();assert.equal(await done.evaluate(el=>document.activeElement===el),true);
    await done.click();await input.waitFor({state:"detached"});
   }else{
    await page.waitForFunction(()=>window.sent.length===1);
    const actual=await page.evaluate(()=>window.sent[0]);
    assert.equal(typeof actual==="string"?actual:actual.url,join);
    assert(!JSON.stringify(actual).includes("Private fixture"));
   }
   await page.goto(server.base+"#/deck/private-fixture");
   await page.locator("main.deck-overview").waitFor();
   const meta=await page.locator("head").evaluate(el=>[...el.querySelectorAll("meta")].filter(n=>/^(og:|twitter:)/.test(n.getAttribute("property")||n.name)).map(n=>n.content));
   assert(meta.includes("https://joinevercraft.com/"));
   assert(meta.includes("https://joinevercraft.com/invite/social-v2.jpg"));
   assert(!meta.some(v=>/Private fixture|private-fixture|friend=|github\.io/.test(v)));
   assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"),"noindex");
   const manifest=await page.evaluate(async()=>await (await fetch("manifest.webmanifest")).json());
   assert.equal(manifest.name,"EverCraft");
   await page.goto(server.base+"join/index.html");
   assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"),join);
   assert.equal(new URL(await page.locator("a.join").getAttribute("href"),page.url()).hash,"#/signin");
   await context.close();
  }
  console.log((wk?"WebKit":"Chromium")+": branded native/share fallbacks, static public metadata, private fixtures, exact legacy install route PASS");
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
