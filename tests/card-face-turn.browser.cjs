const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8343/";
  const card = "thousand-moons-smithy-barracks-of-the-thousand";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await context.addInitScript(() => {
      window.EvercraftAccount={localAccess:()=>true};
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      const animate = Element.prototype.animate;
      window.faceTransitions = [];
      Element.prototype.animate = function (frames, options) {
        if (frames[0]?.rotate) window.faceTransitions.push(frames[0].rotate);
        return animate.call(this, frames, options);
      };
    });
    let releaseArt;
    let reverseRequested = false;
    const reverseGate = new Promise(resolve => { releaseArt = resolve; });
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (url.pathname.includes(card + "-back")) {
        reverseRequested = true;
        await reverseGate;
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    await page.goto(base + "#/list/gandalf/c/" + card, { waitUntil: "domcontentloaded" });
    const viewer = page.getByRole("dialog", { name: "Card viewer" });
    const image = viewer.locator(".slot:not(.side) .hi");
    const backButton = viewer.getByRole("button", { name: "Flip card to back face" });
    await page.waitForFunction(() => document.querySelector(".viewer .slot:not(.side) .hi.on")?.naturalWidth > 0);
    await backButton.waitFor();
    assert.ok(reverseRequested, "reverse request begins before a flip tap");
    await backButton.tap();
    assert.equal(await backButton.getAttribute("aria-busy"), "true");
    assert.ok(await image.evaluate(el => el.naturalWidth && !el.src.includes("-back")));
    assert.deepEqual(await page.evaluate(() => window.faceTransitions), []);
    releaseArt();
    const frontButton = viewer.getByRole("button", { name: "Flip card to front face" });
    await frontButton.waitFor();
    await page.waitForFunction(() => !document.querySelector(".v-face[aria-busy]"));
    assert.match(await image.getAttribute("src"), /-back-lg/);
    assert.deepEqual(await page.evaluate(() => window.faceTransitions), ["y 0deg", "y 90deg"]);
    await viewer.locator(".slot:not(.side) .slide").tap();
    const enlarged = page.getByRole("dialog", { name: /Enlarged card.*Thousand Moons/ });
    await enlarged.waitFor();
    await enlarged.getByRole("button", { name: "Flip card to front face" }).tap();
    await enlarged.getByRole("button", { name: "Flip card to back face" }).waitFor();
    await page.waitForFunction(() => !document.querySelector(".lb-flip[aria-busy]"));
    assert.match(await enlarged.locator(".lb-img").getAttribute("src"), /smithy-barracks-of-the-thousand-lg/);
    assert.equal(await page.evaluate(() => window.faceTransitions.length), 4);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await enlarged.getByRole("button", { name: "Flip card to back face" }).tap();
    await enlarged.getByRole("button", { name: "Flip card to front face" }).waitFor();
    assert.equal(await page.evaluate(() => window.faceTransitions.length), 4);
    await enlarged.getByRole("button", { name: "Close enlarged card" }).tap();
    await enlarged.waitFor({ state: "detached" });
    await frontButton.tap();
    await backButton.waitFor();
    await page.waitForFunction(() => document.querySelector(".viewer .slot:not(.side) .hi")?.src.includes("smithy-barracks-of-the-thousand-lg"));
    console.log("Smithy reverse preloaded, front stayed visible on delay, both viewers turned, and Reduce Motion skipped animation.");
    await viewer.getByRole("button",{name:"Close and return"}).click();
    await context.addInitScript(()=>{
      if(!location.hash.startsWith("#/list/face-qa"))return;
      const state=JSON.parse(localStorage.ec5||"{}");
      if(!state.decks?.gisa)return;
      const rows=[
        ["Accursed Marauder","accursed-marauder","normal","5da14d86-0780-4821-a799-96f64b377df4",[]],
        ["Sephiroth, Fabled SOLDIER // Sephiroth, One-Winged Angel","sephiroth-fabled-soldier-sephiroth-one-winged-angel","transform","85eaf5e7-77dc-4842-a70c-ce4ac7f724df",["Sephiroth, Fabled SOLDIER","Sephiroth, One-Winged Angel"]],
        ["Vincent Valentine // Galian Beast","vincent-valentine-galian-beast","transform","2b2a676e-901f-4e0e-87c6-69820f419d7f",["Vincent Valentine","Galian Beast"]],
        ["Wear // Tear","wear-tear","split","11c8f872-09fd-43f4-a040-d1b6c837557e",["Wear","Tear"]],
      ];
      const url=(id,face)=>"https://cards.scryfall.io/large/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg";
      const deck=state.decks["face-qa"]={...state.decks.gisa,id:"face-qa",name:"Face QA",kind:"custom",edited:true};
      deck.cards={ "ghoulcaller-gisa":1 };
      deck.pr={};
      state.cardDB||={};
      for(const [n,slug,layout,sid,faces] of rows){
        deck.cards[slug]=1;
        state.cardDB[slug]={s:slug,n,layout,sid,faces:faces.map(n=>({n})),tl:"Creature",ci:["B"],
          set:n==="Accursed Marauder"?"MH3":"FIN",cn:n.startsWith("Vincent")?"454":"115",
          legal:"legal",remote:{normal:url(sid,"front"),large:url(sid,"front")}};
      }
      // An old saved printing may have no reverse metadata.
      const vincent=state.cardDB["vincent-valentine-galian-beast"];
      deck.pr[vincent.s]={id:vincent.sid,normal:url(vincent.sid,"front"),large:url(vincent.sid,"front"),reverse:null,
        set:"fin",cn:"454",finish:"foil",artist:"Norikatsu Miyoshi"};
      localStorage.ec5=JSON.stringify(state);
    });
    await context.route("https://cards.scryfall.io/**",route=>route.fulfill({
      path:require("node:path").resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp"),contentType:"image/webp"
    }));
    const cases=[
      ["accursed-marauder",false,"5da14d86-0780-4821-a799-96f64b377df4"],
      ["vincent-valentine-galian-beast",true,"2b2a676e-901f-4e0e-87c6-69820f419d7f"],
      ["sephiroth-fabled-soldier-sephiroth-one-winged-angel",true,"85eaf5e7-77dc-4842-a70c-ce4ac7f724df"],
      ["wear-tear",false,"11c8f872-09fd-43f4-a040-d1b6c837557e"],
    ];
    for(const [slug,twoSided,id] of cases){
      await page.goto(base+"#/list/face-qa/c/"+slug);
      await page.reload();
      const current=page.locator(".viewer .slot:not(.side) .hi.on");
      await current.waitFor();
      assert.equal(await page.locator(".v-face").isVisible(),twoSided,slug);
      await page.locator(".viewer .slot:not(.side) .slide").tap();
      const zoom=page.locator(".lb");
      await zoom.waitFor();
      assert.equal(await zoom.locator(".lb-flip").isVisible(),twoSided,slug);
      assert.match(await zoom.locator(".lb-img").getAttribute("src"),new RegExp("/front/.+"+id));
      if(twoSided){
        await zoom.getByRole("button",{name:"Flip card to back face"}).tap();
        await zoom.getByRole("button",{name:"Flip card to front face"}).waitFor();
        assert.match(await zoom.locator(".lb-img").getAttribute("src"),new RegExp("/back/.+"+id));
        const bounds=await zoom.locator(".lb-flip").boundingBox();
        const art=await zoom.locator(".lb-img").boundingBox();
        assert(bounds.y>=art.y+art.height,"flip sits below fitted art");
        assert(Math.abs(bounds.x+bounds.width/2-page.viewportSize().width/2)<1,"flip is centered");
      }
      await zoom.getByRole("button",{name:"Close enlarged card"}).tap();
      await zoom.waitFor({state:"detached"});
      if(twoSided)assert.match(await current.getAttribute("src"),new RegExp("/back/.+"+id));
    }
    await page.goto(base+"#/list/face-qa/c/vincent-valentine-galian-beast");
    await page.reload();
    const adjacent=await page.locator(".viewer .slot").evaluateAll(slots=>{
      const center=slots.find(slot=>!slot.classList.contains("side")).getBoundingClientRect().x;
      return slots.filter(slot=>slot.style.visibility!=="hidden"&&slot.dataset.s!=="vincent-valentine-galian-beast")
        .map(slot=>({slug:slot.dataset.s,offset:slot.getBoundingClientRect().x-center}))
        .sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset)).filter((_,index)=>index<2);
    });
    const target=adjacent.find(item=>cases.some(([slug,flip])=>slug===item.slug&&!flip))||adjacent[0];
    assert(target);
    await page.locator(".viewer .slot:not(.side) .hi.on").waitFor();
    await page.locator(".viewer .slot:not(.side) .slide").tap();
    const lightbox=page.locator(".lb");
    await lightbox.getByRole("button",{name:"Flip card to back face"}).waitFor();
    const cdp=await context.newCDPSession(page);
    async function swipe(direction){
      const box=await lightbox.locator(".lb-img:not([aria-hidden])").boundingBox();
      const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let step=1;step<=5;step++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+direction*24*step,y}]});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    const direction=target.offset>0?-1:1;
    await swipe(direction);
    await lightbox.locator('.lb-img:not([aria-hidden])[data-lbs="'+target.slug+'"]').waitFor();
    const expected=cases.find(row=>row[0]===target.slug);
    assert.equal(await lightbox.locator(".lb-flip").isVisible(),!!expected?.[1]);
    await swipe(-direction);
    await lightbox.getByRole("button",{name:"Flip card to back face"}).waitFor();
    await page.waitForFunction(()=>document.querySelector(".lb-img:not([aria-hidden])")?.src.includes("2b2a676e-901f-4e0e-87c6-69820f419d7f"));
    await lightbox.getByRole("button",{name:"Flip card to back face"}).tap();
    await lightbox.getByRole("button",{name:"Flip card to front face"}).waitFor();
    assert.match(await lightbox.locator(".lb-img:not([aria-hidden])").getAttribute("src"),/\/back\/.+2b2a676e/);
    await lightbox.getByRole("button",{name:"Close enlarged card"}).tap();
    await lightbox.waitFor({state:"detached"});
    await page.locator("#vprintbtn").click();
    const preview=page.locator("#pkprev").getByRole("button",{name:"View back face"});
    await preview.click();
    await lightbox.getByRole("button",{name:"Flip card to front face"}).waitFor();
    assert.match(await lightbox.locator(".lb-img").getAttribute("src"),/\/back\/.+2b2a676e/);
    console.log("Same-print faces verified for Vincent and Sephiroth, with no flip on Accursed Marauder or Wear // Tear.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
