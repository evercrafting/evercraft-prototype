const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:3000/";
const env={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../data5.js"),"utf8"),env);
const cards={...env.window.EC5.sample,"arcane-signet":1,"sol-ring":1};
cards.plains+=100-Object.values(cards).reduce((a,b)=>a+b,0);
const print=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring"&&card.finishes.includes("foil"));
const printing={id:print.id,set:print.set,cn:print.collector_number,finish:"foil",
  normal:print.image_uris.normal,large:print.image_uris.large};
const fixture={id:"gandalf",name:"Removal QA",kind:"sample",cmd:["gandalf-the-white"],cards,pr:{"sol-ring":printing},
  newAt:{},status:"complete",notes:[],tests:[],runs:[],opened:1,created:1,edited:1,target:3};
async function run(browser,device) {
  const context=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"reduce"});
  try{
    await context.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
    await context.addInitScript(fixture=>{
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.getItem("ec5"))localStorage.setItem("ec5",JSON.stringify({decks:{gandalf:fixture}}));
    },fixture);
    const page=await context.newPage();
    await page.goto(base+"#/list/gandalf");
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    const undo=page.locator("#ubundo");
    const save=page.getByRole("button",{name:"Save",exact:true});
    const tile=slug=>page.locator("#g-"+slug);
    const working=()=>page.locator("#subtotal").innerText();
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf);
    const scroll=()=>page.locator("#listmain").evaluate(el=>el.scrollTop);
    async function open(slug){
      const button=tile(slug).locator("button.open");
      await button.evaluate(el=>{
        const main=document.getElementById("listmain");
        main.scrollTop+=el.getBoundingClientRect().top-main.getBoundingClientRect().top-165;
      });
      await button.tap();
      await viewer.waitFor();
    }
    async function remove(slug,repeated=false){
      await viewer.locator("[data-a=card-quick-open]").tap();
      const removeButton=page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true});
      const before=await scroll();
      if(repeated)await removeButton.evaluate(el=>{el.click();el.click()});
      else await removeButton.tap();
      await viewer.waitFor({state:"detached"});
      await page.waitForURL(/#\/list\/gandalf$/);
      assert.equal(await tile(slug).count(),0,"the removed tile must leave the working grid");
      assert.equal(await page.locator(".toast,#library-save-notice").count(),0,"no redundant removal notices");
      return before;
    }
    assert.equal(await working(),"100");
    await open("sol-ring");
    const ringPrint=await viewer.locator("#vprint").innerText();
    assert.match(ringPrint,/foil/i);
    const anchor=await page.evaluate(()=>{
      const main=document.getElementById("listmain"),bounds=main.getBoundingClientRect();
      const el=[...main.querySelectorAll(".gc")].find(e=>e.id!=="g-sol-ring"&&e.offsetParent&&e.getBoundingClientRect().bottom>bounds.top&&e.getBoundingClientRect().top<bounds.bottom);
      return el&&{id:el.id,top:el.getBoundingClientRect().top};
    });
    await remove("sol-ring",true);
    assert.equal(await working(),"99");
    assert.equal(await page.locator("#ubn").innerText(),"1 unsaved change");
    assert.equal(await page.locator("#ubc").innerText(),"99 / 100 · add 1");
    assert.match(await page.locator("#vfix").innerText(),/add 1|99 cards/i);
    assert.ok(anchor,"must test a surviving visual anchor");
    const after=await page.locator("#"+anchor.id).evaluate(el=>el.getBoundingClientRect().top);
    assert.ok(Math.abs(after-anchor.top)<=2,`surviving card should not jump: ${anchor.top} → ${after}`);
    assert.equal((await stored()).cards["sol-ring"],1,"remove must not persist without Save");
    await undo.tap();
    assert.equal(await working(),"100");
    await open("sol-ring");
    assert.equal(await viewer.locator("#vprint").innerText(),ringPrint);
    await viewer.getByRole("button",{name:"Close and return"}).tap();
    await viewer.waitFor({state:"detached"});

    await open("plains");
    const qty=String(cards.plains);
    assert.equal(await viewer.locator("#vqty").innerText(),qty);
    await remove("plains");
    assert.equal(await working(),String(100-cards.plains));
    await undo.tap();
    assert.equal(await working(),"100");
    await open("plains");
    assert.equal(await viewer.locator("#vqty").innerText(),qty,"Undo restores all copies");
    await viewer.getByRole("button",{name:"Close and return"}).tap();
    await viewer.waitFor({state:"detached"});

    await open("sol-ring");
    await remove("sol-ring");
    await open("arcane-signet");
    const pos=await remove("arcane-signet");
    assert.ok(pos>0);
    // The padding/count strip was already present; an on-screen removal preserves the actual offset.
    assert.ok(Math.abs(await scroll()-pos)<=2);
    assert.equal(await working(),"98");
    assert.equal(await page.locator("#ubn").innerText(),"2 unsaved changes");
    await undo.tap();
    assert.equal(await working(),"99");
    await tile("arcane-signet").waitFor();
    assert.equal(await tile("sol-ring").count(),0);
    assert.equal(await save.innerText(),"Save");
    await save.tap();
    await page.locator(".toast.success-toast").getByText("Draft saved.",{exact:true}).waitFor();
    await page.reload();
    assert.equal(await working(),"99");
    const disk=await stored();
    assert.equal(disk.cards["sol-ring"],undefined);
    assert.equal(disk.cards["arcane-signet"],1);

    // A just-added card can be undone even when removing it returns to the saved count.
    await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await page.getByRole("button",{name:"Advanced Search",exact:true}).tap();
    const adder=page.getByRole("dialog",{name:"Add cards"});
    await adder.getByRole("searchbox").fill("Sol Ring");
    await adder.locator('[data-addpick="sol-ring"] .sr-t').tap();
    await adder.getByRole("button",{name:"Back to decklist"}).tap();
    await adder.waitFor({state:"detached"});
    await open("sol-ring");
    await remove("sol-ring");
    assert.equal(await save.isEnabled(),false);
    assert.equal(await undo.isVisible(),true);
    await undo.tap();
    await tile("sol-ring").waitFor();
    assert.equal(await working(),"100");
    console.log(device+": repeated removes, old scroll anchor, exact foil and quantity Undo, Save and reload passed");
  }finally{await context.close();}
}
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{for(const device of wk||process.env.EVERCRAFT_REMOVAL_SHORT?["iPhone 13"]:["iPhone 13","Pixel 7"])await run(browser,device);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
