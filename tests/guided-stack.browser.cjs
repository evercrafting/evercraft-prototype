const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const cards=require("./fixtures/viewer-printings.json");
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd()),base=host.base;
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [width,height,installed] of [[320,568,true],[390,844,false],[667,360,true],[1440,900,false]]){
      const device=wk?"iPhone 13":"Pixel 7";
      const c=await browser.newContext({...(width>1000?{}:devices[device]),viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
      if(installed)await c.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
      const writes=[];
      await c.route("**/*",route=>{const req=route.request();if(["GET","HEAD"].includes(req.method()))return route.fallback();writes.push(req.method());return route.abort();});
      await useLocalLibrary(c,"Guided stack QA",{decks:{fixture:{id:"fixture",kind:"personal",name:"Disposable local fixture",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,"sol-ring":1,swamp:24},pr:{},status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}}});
      await c.addInitScript(()=>{window.EvercraftAccount={localAccess:()=>true}});
      await c.route(u=>u.origin!==new URL(base).origin,route=>{
        const req=route.request(),u=new URL(req.url());
        if(!["GET","HEAD"].includes(req.method())){writes.push(req.method());return route.abort();}
        if(u.pathname==="/cards/search")return route.fulfill({json:{data:cards.filter(card=>u.searchParams.get("q")?.startsWith(card.name+" "))}});
        return route.abort();
      });
      const p=await c.newPage(),errors=[];
      p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(10000);
      const state=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).stack);
      const btn=name=>p.getByRole("button",{name,exact:true});
      const checked=new Set();
      const visual=async(key,action,secondary=false)=>{
        if(!checked.has(key)){
          await action.scrollIntoViewIfNeeded();
          const m=await action.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {
            bg:s.backgroundColor,fg:s.color,border:s.borderTopColor,h:r.height,w:r.width,left:r.left,right:r.right,W:innerWidth,
            stackRight:el.closest(".stk")?.getBoundingClientRect().right??innerWidth,
            shared:el.classList.contains("ec-action--primary"),secondary:el.classList.contains("ec-action--secondary")
          }});
          console.log(wk?"webkit":"chromium",width,key,JSON.stringify(m));
          if(process.env.EC_GUIDE_STYLE_BASELINE!=="1"){
            assert((secondary?m.secondary:m.shared)&&m.h>=44&&m.h<=96&&m.w>=44&&m.left>=0&&m.right<=Math.min(m.W,m.stackRight+.015),JSON.stringify(m));
            assert.equal(m.bg,"rgb(31, 31, 31)");assert.equal(m.fg,"rgb(243, 239, 231)");if(!secondary)assert.equal(m.border,"rgb(71, 71, 71)");
          }
          checked.add(key);
        }
        return action;
      };
      const pass=async()=>{await (await visual("pass",p.locator('[data-a="guide-pass"]'))).click();};
      await p.goto(base+"#/tools");
      const readDecks=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.fixture);
      const saved=await readDecks();
      await p.getByRole("link",{name:"Rules & Interactions"}).click();
      await p.locator("#rqq").fill("CR 603.4");
      await (await visual("ask",btn("Ask"))).click();
      const cited=p.locator("#rans").getByRole("link",{name:"Wizards Comprehensive Rules",exact:false}).first();
      await p.getByText("Official rule 603.4",{exact:true}).waitFor();
      assert.match(await cited.getAttribute("href"),/^https:\/\/(?:magic\.wizards\.com|media\.wizards\.com)\//);
      await p.locator("#rqq").fill("Can I Stifle the tap ability of Sol Ring?");
      await (await visual("ask",btn("Ask"))).click();
      await p.getByText("Choose the play for Sol Ring",{exact:true}).click();
      await p.getByText(/activated mana ability resolves immediately \(CR 605.3b\)/).waitFor();
      await btn("Sol Ring · Cast Sol Ring").click();
      await p.locator('[data-guide-field="choice"]').waitFor();
      assert.equal((await state()).items.length,0);
      await (await visual("place",btn("Put on stack"))).click();
      const first=(await state()).items[0];
      assert.equal(first.kind,"spell");assert.equal(first.ctrl,"You");
      await pass();
      assert.equal((await state()).priority,"Opponent 1");
      await p.locator("#rq").fill("Arcane Signet");
      await p.locator("#rres [data-a=rpick]").filter({hasText:"Arcane Signet"}).first().click();
      await p.locator('[data-guide-field="choice"]').selectOption({label:"Arcane Signet — Other activated ability"});
      await p.locator('[data-guide-field="det"]').fill("Granted ability: tap target creature.");
      await p.locator('[data-guide-field="stackAbility"]').check();
      await p.locator('[data-guide-field="targets"]').fill("Creature A\nCreature B");
      await (await visual("place",btn("Put on stack"))).click();
      assert.equal((await state()).passes,0);
      assert.equal((await state()).priority,"Opponent 1");
      await p.reload();
      assert.equal((await state()).items.length,2);
      for(let i=0;i<4;i++)await pass();
      assert(await btn("Record resolution").isDisabled());
      await p.locator('[data-guide-target="0"]').selectOption("returned");
      await p.locator('[data-guide-target="1"]').selectOption("illegal");
      assert(await btn("Record resolution").isDisabled());
      await p.locator('[data-guide-target="1"]').selectOption("legal");
      await (await visual("resolve",btn("Record resolution"))).click();
      assert.equal((await state()).items.length,1);
      const priority=await visual("return",btn("Checks complete · return priority"));
      assert((await priority.evaluate(e=>e.getBoundingClientRect().right<=e.closest(".stk").getBoundingClientRect().right+.01)),"return control fits inside stack");
      await priority.click();
      assert.equal((await state()).priority,"You");
      for(let i=0;i<4;i++)await pass();
      const without=await visual("guided-without",btn("Record without resolving"),true);
      await without.focus();
      await without.press("Enter");
      assert.equal((await state()).items.length,0);
      assert.match((await state()).log.at(-1).t,/without resolving/i);
      await btn("Checks complete · return priority").click();
      for(let i=0;i<4;i++)await pass();
      const next=await visual("next",btn("Begin next priority window"));
      await next.focus();await next.press("Enter");
      assert.equal((await state()).passes,0);assert.equal((await state()).items.length,0);
      await btn("Manual mode").click();
      assert.equal((await state()).guided,false);
      await p.locator("#rq").fill("Sol Ring");
      await p.locator("#rres [data-a=rpick]").filter({hasText:"Sol Ring"}).first().click();
      await (await visual("manual-resolve",btn("Record resolution of Sol Ring"))).click();
      assert.equal((await state()).items.length,0);
      assert((await state()).pend);
      await (await visual("manual-return",btn("Continue to priority"))).click();
      assert.equal((await state()).pend,null);
      await p.locator("#rq").fill("Sol Ring");
      await p.locator("#rres [data-a=rpick]").filter({hasText:"Sol Ring"}).first().click();
      await (await visual("manual-without",btn("Record without resolving"),true)).click();
      assert.equal((await state()).items.length,0);
      assert.match((await state()).log.at(-1).t,/without resolving/i);
      await btn("Continue to priority").click();
      assert.equal((await state()).pend,null);
      assert.deepEqual(await readDecks(),saved,"guided rules play does not modify recorded deck data");
      assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await c.close();
      console.log((wk?"webkit":"chromium")+" "+width+" passed Ask → explicit spell → guided response, mixed/illegal targets, reload, resolution and empty-stack passes.");
    }
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
