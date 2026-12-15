const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const ios=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const day="2027-04-09", midnight=Date.parse(day);
const timedAt="2027-04-09T13:15:00.000Z";
const fixtures=structuredClone(require("../feed5.json"));
const onSale=fixtures.sl.find(item=>item.source&&item.status==="on_sale");
const dayDrop=fixtures.sl.find(item=>item.id==="secret_lair:doomsdrop");
const ids={precon:"precon:qa:calendar",legacy:"precon:qa:legacy",unmatched:"precon:qa:no-current-proof",timed:onSale.id,untimed:dayDrop.id};
const precon=(id,deck)=>({...fixtures.precons[0],id,deck,released:day});
fixtures.precons.push(precon(ids.precon,"Calendar day Commander QA"),precon(ids.legacy,"Legacy Calendar QA"));
onSale.start=timedAt;
dayDrop.start=day;dayDrop.status="announced";
const makeOld=id=>({id:"release:"+id,type:"Release",title:"Legacy QA",detail:"Scheduled release day is here.",
  date:midnight,href:"#/new/precons?release="+encodeURIComponent(id)});
const options={executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],ignoreDefaultArgs:["--disable-dev-shm-usage"]};
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,body)=>name==="/feed5.json"?JSON.stringify(fixtures):body});
  const browser=await (ios?webkit.launch():chromium.launch(options));
  try{
    for(const [timezoneId,before] of [["America/Chicago","2027-04-09T04:59:00Z"],["America/Los_Angeles","2027-04-09T06:59:00Z"],["Asia/Tokyo","2027-04-08T14:59:00Z"]]){
      const ctx=await browser.newContext({...devices[ios?"iPhone 13":"Pixel 7"],timezoneId,locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
      try{
        await useLocalLibrary(ctx,"Calendar reminder QA",{feed:{
          alerts:{[ids.precon]:true,[ids.timed]:true,[ids.untimed]:true},
          inboxRead:{["release:"+ids.legacy]:true},
          inboxReleases:{[ids.legacy]:makeOld(ids.legacy),[ids.unmatched]:makeOld(ids.unmatched)},
        }});
        const origin=new URL(server.base).origin;
        await ctx.route(u=>u.origin!==origin,r=>r.abort());
        const page=await ctx.newPage();page.setDefaultTimeout(14000);
        const record=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).feed);
        const open=async()=>{
          await page.locator(".notify-bell").tap();
          await page.getByRole("dialog",{name:"Notifications"}).waitFor();
        };
        const row=id=>page.locator('[data-note-key="local:release:'+id+'"]');
        const checkDay=async(id,group)=>{
          await row(id).waitFor();
          assert.equal(await row(id).evaluate(el=>el.closest("[data-note-group]").dataset.noteGroup),group);
          assert.equal(await row(id).locator("time").innerText(),"Apr 9");
          assert.equal(await row(id).locator("time").getAttribute("datetime"),day);
        };
        await page.clock.setFixedTime(new Date(before));
        await page.goto(server.base+"#/new/precons");
        await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
        assert.ok(!(await record()).inboxReleases[ids.precon],"delivery waits for local midnight");
        assert.ok(!(await record()).inboxReleases[ids.timed],"timed drop is not early");
        await page.clock.setFixedTime(new Date("2027-04-09T13:30:00Z"));
        await page.reload();
        await page.waitForFunction(id=>JSON.parse(localStorage.ec5).feed.inboxReleases[id]?.id==="release:"+id,ids.precon);
        await open();
        await checkDay(ids.precon,"today");
        await checkDay(ids.legacy,"today");
        assert.equal(await row(ids.legacy).evaluate(el=>el.classList.contains("unread")),false);
        assert.equal(await row(ids.unmatched).locator("time").getAttribute("datetime"),new Date(midnight).toISOString(),"an unsupported midnight receipt remains an instant");
        const timed=row(ids.timed);
        assert.equal(await timed.locator("time").getAttribute("datetime"),timedAt);
        const localClock=await page.evaluate(date=>new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"}).format(new Date(date)),timedAt);
        assert.equal(await timed.locator("time").innerText(),localClock);
        assert.equal(await row(ids.untimed).count(),0);
        await page.getByRole("button",{name:"Mark all as read"}).tap();
        assert.equal(await row(ids.precon).evaluate(el=>el.classList.contains("unread")),false);
        const state=await record();
        assert.deepEqual(state.inboxReleases[ids.legacy],makeOld(ids.legacy),"legacy receipt was not rewritten");
        assert.equal(state.inboxReleases[ids.precon].calendarDate,day);
        assert.equal(state.inboxReleases[ids.precon].date,midnight,"old shell can still read the receipt");
        assert.ok(!("calendarDate" in state.inboxReleases[ids.timed]));
        await page.clock.setFixedTime(new Date("2027-04-10T14:00:00Z"));
        await page.reload();
        await open();
        await checkDay(ids.precon,"earlier");
        assert.equal(await row(ids.precon).count(),1);
        assert.equal(await row(ids.precon).evaluate(el=>el.classList.contains("unread")),false);
        assert.deepEqual((await record()).inboxReleases,state.inboxReleases);
        console.log((ios?"WebKit iPhone":"Chromium Pixel")+" "+timezoneId+": local delivery, date-only display, exact timed control, preserved read state and no duplicates PASS");
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
