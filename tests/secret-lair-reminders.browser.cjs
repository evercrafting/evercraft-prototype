const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const url="https://evercrafting.github.io/evercraft-prototype/";
const root=process.cwd(), mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2"};
const sample={source:"https://example.invalid/official-drop",superdrop:"Fixture superdrop",status:"upcoming_sale",cards:[]};
const future={...sample,id:"secret_lair:timed",title:"Timed fixture",start:"2026-12-18T09:30:00-08:00"};
const dateOnly={...sample,id:"secret_lair:date_only",title:"Date only fixture",start:"2026-12-19"};
const past={...sample,id:"secret_lair:past",title:"Past fixture",start:"2026-12-17T09:30:00-08:00"};
const announced={...sample,id:"secret_lair:announced",title:"Announced fixture",status:"announced",start:null};
const feed={...JSON.parse(fs.readFileSync("feed5.json","utf8")),sl:[]};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    for(const device of ["iPhone 13","Pixel 7"]){
      feed.sl=[past,dateOnly,future,announced];
      const context=await browser.newContext({...devices[device],timezoneId:"America/Chicago",serviceWorkers:"block"});
      await context.addInitScript(({device})=>{
        if(device==="iPhone 13")Object.defineProperty(navigator,"standalone",{value:true});
        else{
          const mm=matchMedia.bind(window);
          window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:mm(q);
        }
        if(!localStorage.ec5)localStorage.ec5=JSON.stringify({profile:{name:"Fixture"},decks:{fixture:{id:"fixture",name:"Preserved fixture deck",cmd:[],cards:{}}}});
      },{device});
      await context.route("**/*",async route=>{
        const u=new URL(route.request().url()), base=new URL(url);
        if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return route.abort();
        const name=u.pathname.slice(base.pathname.length)||"index.html";
        if(name==="feed5.json")return route.fulfill({json:feed});
        const file=path.resolve(root,name);
        if(!file.startsWith(root+"/")||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
        return route.fulfill({path:file,contentType:mime[path.extname(file)]||"application/octet-stream"});
      });
      const page=await context.newPage(), errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      await page.clock.install({time:new Date("2026-12-18T17:29:15Z")});
      await page.goto(url+"#/new/sl",{waitUntil:"domcontentloaded"});
      const tile=drop=>page.locator('[data-release-id="'+drop.id+'"]');
      const checkbox=drop=>tile(drop).getByRole("checkbox");
      await checkbox(future).waitFor();
      await tile(past).waitFor();
      assert.deepEqual(await page.locator('article[data-release-id]').evaluateAll(rows=>rows.map(row=>row.dataset.releaseId)),
        [future.id,dateOnly.id,announced.id,past.id]);
      assert.equal(await checkbox(past).count(),0);
      await tile(past).getByText("Release already started",{exact:true}).waitFor();
      await tile(past).getByRole("link",{name:/Check official availability/}).waitFor();
      await tile(announced).getByText("Sale date to be announced",{exact:true}).waitFor();
      await checkbox(future).check();
      await checkbox(dateOnly).check();
      await checkbox(announced).check();
      await tile(dateOnly).getByText("Saved. Waiting for sale time.",{exact:true}).waitFor();
      const deck=await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.fixture));
      await page.reload();
      await checkbox(future).waitFor();
      assert.equal(await checkbox(future).isChecked(),true);
      assert.equal(await checkbox(dateOnly).isChecked(),true);
      assert.equal(await checkbox(announced).isChecked(),true);
      await page.getByRole("button",{name:/^Notifications/}).first().click();
      const inbox=page.getByRole("dialog",{name:"Notifications"});
      await inbox.waitFor();
      assert.equal(await inbox.getByText(future.title,{exact:true}).count(),0);
      await page.clock.fastForward(48000);
      await inbox.getByText(future.title,{exact:true}).waitFor();
      assert.equal(await inbox.getByText(future.title,{exact:true}).count(),1);
      assert.equal(await inbox.getByText(dateOnly.title,{exact:true}).count(),0);
      assert.equal(await inbox.getByText(announced.title,{exact:true}).count(),0);
      await inbox.getByRole("link",{name:/Timed fixture/}).click();
      await page.waitForURL(u=>u.hash.includes("release=secret_lair%3Atimed"));
      assert.equal(await checkbox(future).count(),0);
      feed.sl=[past,dateOnly,future,{...announced,start:"2026-12-18T09:31:00-08:00"}];
      await page.reload();
      await checkbox(announced).waitFor();
      assert.equal(await checkbox(announced).isChecked(),true);
      await page.getByRole("button",{name:/^Notifications/}).first().click();
      await page.clock.fastForward(65000);
      await inbox.getByText(announced.title,{exact:true}).waitFor();
      assert.equal(await inbox.getByText(announced.title,{exact:true}).count(),1);
      assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.fixture)),deck);
      assert.deepEqual(errors,[]);
      await context.close();
      console.log(device+" Secret Lair reminder flow passed.");
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
