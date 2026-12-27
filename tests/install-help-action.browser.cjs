const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",baseline=process.env.EC_INSTALL_HELP_BASELINE==="1";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,height] of [[320,568],[412,840],[667,360],[1440,900]]){
   const c=await browser.newContext({...(width>1000?{}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width,height},
      reducedMotion:"reduce",serviceWorkers:"block"});
   try{
    await useLocalLibrary(c,"Disposable app install help fixture");
    const writes=[];await c.route("**/*",r=>{
      const q=r.request(),u=new URL(q.url());
      if(!["GET","HEAD"].includes(q.method())){writes.push(q.method());return r.abort();}
      return u.origin===new URL(host.base).origin?r.continue():r.abort();
    });
    const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(10000);
    const tap=async action=>width>1000?action.click():action.tap();
    await p.goto(host.base+"#/home");
    const local=()=>p.evaluate(()=>JSON.parse(localStorage.ec5));
    const original=await local();
    const opener=p.getByRole("button",{name:"Open menu",exact:true});
    const sheet=p.locator(".sheet").filter({has:p.getByRole("heading",{name:"Install EverCraft",exact:true})});
    const start=sheet.getByRole("button",{name:"Install EverCraft",exact:true});
    const open=async()=>{
      await tap(opener);
      await tap(p.getByRole("navigation",{name:"Menu links"}).getByRole("button",{name:"Install EverCraft",exact:true}));
      await sheet.getByRole("heading",{name:"Install EverCraft",exact:true}).waitFor();
      await sheet.getByText(/Your decks stay in this browser/).waitFor();
    };
    await open();
    assert.equal(await start.count(),0,"instructions only when no browser prompt is available");
    if(wk&&width<1000)await sheet.getByText(/Add to Home Screen/).first().waitFor();
    await tap(sheet.getByRole("button",{name:"Close",exact:true}));
    await sheet.waitFor({state:"hidden"});
    assert.equal(await p.evaluate(()=>{
      const event=new Event("beforeinstallprompt",{cancelable:true});
      window.testInstallInvocations=0;
      event.prompt=()=>{window.testInstallInvocations++;return Promise.resolve();};
      event.userChoice=new Promise(resolve=>{window.finishInstall=()=>resolve({outcome:"dismissed",platform:"web"});});
      return window.dispatchEvent(event);
    }),false,"app retains browser prompt and prevents the native unsolicited prompt");
    await open();
    await start.scrollIntoViewIfNeeded();
    const style=await start.evaluate(e=>{
      const s=getComputedStyle(e),r=e.getBoundingClientRect();
      return {shared:e.classList.contains("ec-action--primary"),bg:s.backgroundColor,fg:s.color,edge:s.borderTopColor,
        height:r.height,left:r.left,right:r.right,viewport:innerWidth,hit:e.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2))};
    });
    console.log(wk?"WebKit":"Chromium",width,height,JSON.stringify(style));
    assert(style.left>=0&&style.right<=style.viewport&&style.hit);
    if(!baseline){
      assert(style.shared&&style.height>=44);
      assert.equal(style.bg,"rgb(31, 31, 31)");assert.equal(style.fg,"rgb(243, 239, 231)");assert.equal(style.edge,"rgb(71, 71, 71)");
    }
    await tap(start);
    assert.equal(await p.evaluate(()=>window.testInstallInvocations),1);
    assert(await sheet.isVisible(),"while the browser prompt is pending");
    await p.evaluate(()=>window.finishInstall());
    await sheet.waitFor({state:"hidden"});
    await open();
    assert.equal(await start.count(),0,"dismissed native prompt cannot be reused");
    assert.deepEqual(await local(),original,"install help must not alter saved data");
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
    console.log(wk?"WebKit":"Chromium",width,height,"install instructions and controlled browser prompt dispatch PASS");
   } finally {await c.close();}
  }
 } finally {await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
