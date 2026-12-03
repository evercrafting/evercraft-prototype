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
    assert.equal(await inbox.getByText("Merfolk Regiment",{exact:true}).count(),0);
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
    console.log("390px: followed release timing, no duplicates, read persistence, and incoming demo request verified.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
