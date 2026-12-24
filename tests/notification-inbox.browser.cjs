const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");

(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8325/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try {
    const context=await browser.newContext({...devices["iPhone 13"],timezoneId:"America/Chicago",serviceWorkers:"block"});
    await context.addInitScript(()=>{
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
      if(!localStorage.getItem("evercraft:pages-social-preview:v1")){
        localStorage.setItem("evercraft:pages-social-preview:v1",JSON.stringify({active:"b",friendship:"a",requestAt:1796325000000}));
      }
    });
    const page=await context.newPage();
    page.setDefaultTimeout(9000);
    await page.clock.setFixedTime(new Date("2026-12-03T19:00:00Z"));
    await page.goto(base+"#/new/precons");
    const checkbox=page.locator(".release-card").filter({hasText:"Merfolk Regiment"}).getByRole("checkbox");
    await checkbox.check();
    await page.reload();
    await checkbox.waitFor();
    assert.equal(await checkbox.isChecked(),true);
    const bell=page.getByRole("button",{name:/^Notifications/});
    await bell.click();
    const inbox=page.getByRole("dialog",{name:"Notifications"});
    await inbox.getByText("Rowan sent a friend request").waitFor();
    await inbox.getByText("Notification center is here").waitFor();
    const handle=inbox.locator(".grab");
    const heading=inbox.getByRole("heading",{name:"Notifications"});
    const close=inbox.getByRole("button",{name:"Close notifications"});
    const news=inbox.getByRole("button",{name:/Notification center is here/});
    const cdp=await context.newCDPSession(page);
    async function pull(target, distance){
      const box=await target.boundingBox();
      const x=Math.round(box.x+box.width/2), y=Math.round(box.y+box.height/2);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let step=1;step<=8;step++){
        await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+distance*step/8}]});
      }
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      await inbox.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));
      const bounds=await inbox.boundingBox();
      assert.deepEqual(bounds,{x:0,y:0,width,height:844});
      const handleBounds=await handle.boundingBox(), titleBounds=await heading.boundingBox();
      assert.ok(handleBounds.y+handleBounds.height<=titleBounds.y);
      assert.ok(titleBounds.x+titleBounds.width<(await close.boundingBox()).x);
    }
    await pull(news,120);
    assert.equal(await inbox.isVisible(),true);
    assert.equal(await news.locator("..").evaluate(el=>el.classList.contains("unread")),true);
    await pull(handle,18);
    assert.equal(await inbox.isVisible(),true);
    await pull(handle,110);
    await inbox.waitFor({state:"detached"});
    assert.equal(await bell.evaluate(el=>el===document.activeElement),true);
    await bell.tap();
    await close.tap();
    await inbox.waitFor({state:"detached"});
    await bell.tap();
    assert.equal(await inbox.getByText("Merfolk Regiment",{exact:true}).count(),0);
    await inbox.getByRole("button",{name:"Notification options"}).click();
    await inbox.getByRole("button",{name:"Mark all as read"}).click();
    assert.equal(await inbox.locator(".unread").count(),0);
    await page.clock.setFixedTime(new Date("2027-02-05T20:00:00Z"));
    await page.reload();
    await page.getByRole("button",{name:"Notifications, 1 unread"}).click();
    const release=inbox.getByRole("link",{name:/Merfolk Regiment/});
    await release.click();
    await page.waitForURL(/release=precon/);
    await page.reload();
    await bell.click();
    assert.equal(await inbox.locator(".unread").count(),0);
    assert.equal(await inbox.getByText("Merfolk Regiment",{exact:true}).count(),1);
    console.log("320/390/430px: full-screen layout, handle isolation and dismissal, release routing, and read persistence verified.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
