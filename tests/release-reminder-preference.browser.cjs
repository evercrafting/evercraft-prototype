const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");

(async()=>{
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8325/";
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"],timezoneId:"America/Chicago",serviceWorkers:"block"});
    await context.addInitScript(()=>{
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"},feed:{
        alerts:{},inboxReleases:{past:{id:"release:past",type:"Release",title:"Earlier release",detail:"Historical alert",date:1796325000000}},
        inboxRead:{"release:past":true},
      }});
      window.EvercraftAccount={localAccess:()=>true};
    });
    const page=await context.newPage();
    page.setDefaultTimeout(9000);
    const toggle=page.getByRole("checkbox",{name:"Magic release reminders"});
    const item=page.locator(".release-card").filter({hasText:"Merfolk Regiment"}).getByRole("checkbox");
    const inbox=page.getByRole("dialog",{name:"Notifications"});
    const release=inbox.getByRole("link",{name:/Merfolk Regiment/});
    const open=()=>page.getByRole("button",{name:/^Notification Inbox/}).click();
    const close=()=>inbox.getByRole("button",{name:"Close notifications"}).click();
    const feed=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).feed);
    await page.clock.setFixedTime(new Date("2026-12-03T19:00:00Z"));
    await page.goto(base+"#/new/precons");
    await item.check();
    const original=await feed();

    await page.goto(base+"#/settings");
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(),true);
    await toggle.uncheck();
    await page.clock.setFixedTime(new Date("2027-02-05T20:00:00Z"));
    await page.reload();
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(),false);
    await open();
    await inbox.getByText("Notification center is here").waitFor();
    await inbox.getByText("Earlier release",{exact:true}).waitFor();
    assert.equal(await release.count(),0);
    assert.deepEqual((await feed()).alerts,original.alerts);
    assert.deepEqual((await feed()).inboxReleases,original.inboxReleases);
    await close();

    await toggle.check();
    await open();
    await release.waitFor();
    assert.equal(await release.count(),1);
    await close();
    await page.reload();
    await open();
    await release.waitFor();
    assert.equal(await release.count(),1);
    assert.deepEqual((await feed()).alerts,original.alerts);
    assert.equal((await feed()).inboxRead["release:past"],true);
    console.log("Mobile Chromium: defaults on, persists off, pauses new releases without deleting subscriptions/news/history, and resumes exactly once.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
