const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/";
const cards=require("./fixtures/viewer-printings.json");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    for(const device of ["iPhone 13","Pixel 7"]){
      const c=await browser.newContext({...devices[device],reducedMotion:"reduce",serviceWorkers:"block"});
      await c.addInitScript(()=>{window.EvercraftAccount={localAccess:()=>true};if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}})});
      await c.route(u=>u.origin!==new URL(base).origin,route=>{
        const u=new URL(route.request().url());
        if(u.pathname==="/cards/search")return route.fulfill({json:{data:cards.filter(card=>u.searchParams.get("q")?.startsWith(card.name+" "))}});
        return route.abort();
      });
      const p=await c.newPage(),errors=[];
      p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(10000);
      const state=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).stack);
      const btn=name=>p.getByRole("button",{name,exact:true});
      const pass=()=>p.locator('[data-a="guide-pass"]').click();
      await p.goto(base+"#/tools");
      await p.getByRole("link",{name:"Ask a Rules Question"}).click();
      await p.locator("#rqq").fill("Can I Stifle the tap ability of Sol Ring?");
      await btn("Ask").click();
      await p.getByText("Choose the play for Sol Ring",{exact:true}).click();
      await p.getByText(/activated mana ability resolves immediately \(CR 605.3b\)/).waitFor();
      await btn("Sol Ring · Cast Sol Ring").click();
      await p.locator('[data-guide-field="choice"]').waitFor();
      assert.equal((await state()).items.length,0);
      await btn("Put on stack").click();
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
      await btn("Put on stack").click();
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
      await btn("Record resolution").click();
      assert.equal((await state()).items.length,1);
      await btn("Checks complete · return priority").click();
      assert.equal((await state()).priority,"You");
      for(let i=0;i<4;i++)await pass();
      await btn("Record resolution").click();
      await btn("Checks complete · return priority").click();
      for(let i=0;i<4;i++)await pass();
      await btn("Begin next priority window").click();
      await btn("Manual mode").click();
      assert.equal((await state()).guided,false);
      assert.deepEqual(errors,[]);await c.close();
      console.log(device+" passed Ask → explicit spell → guided response, mixed/illegal targets, reload, resolution and empty-stack passes.");
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
