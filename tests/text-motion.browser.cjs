const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

const {serveHomeScreen}=require("./support/local-home-screen.cjs");
async function check(base,engine) {
  const browser = await engine.launch(engine===chromium?{ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }:{});

  try {
    const context = await browser.newContext({ ...devices[engine===chromium?"Pixel 7":"iPhone 13"], serviceWorkers: "block" });
    await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
    await context.addInitScript(() => {
      window.EvercraftAccount = { localAccess: () => true };
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      window.textReveals = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const animation = animate.call(this, frames, options);
        if (this.matches("#greet, #home-title, .deck-library-display-name, .deck-library-label, .deck-library-count, #cards-title, .magic-kicker, .tools-hero h1, .bar-title")) {
          window.textReveals.push({ target: this, frames, options, animation });
        }
        return animation;
      };
    });
    const page = await context.newPage();
    const count = () => page.evaluate(() => window.textReveals.length);
    const navigate = async (route, title, expected) => {
      const before = await count();
      await page.evaluate(route => { location.hash = "#/" + route; }, route);
      await page.locator(title).waitFor();
      if (expected) await page.waitForFunction(n => window.textReveals.length >= n, before + expected);
      assert.equal(await count(), before + expected, route);
    };

    await page.goto(base + "#/home");
    await page.waitForFunction(() => window.textReveals?.length === 1);
    assert.equal(await page.locator("#home-title").evaluate(el=>Number(getComputedStyle(el).opacity)),1);
    await navigate("decks", "#deck-library-title", 2);
    assert.equal(await page.locator(".deck-library-label").evaluate(el=>Number(getComputedStyle(el).opacity)),1);
    const libraryMotion = await page.evaluate(() => window.textReveals.slice(1, 2).map(({target,frames,options}) => ({
      target: target.className, start: frames[0], delay: options.delay,duration:options.duration
    })));
    assert.deepEqual(libraryMotion, [
      {target:"deck-library-display-name", start:{opacity:.55,transform:"translateX(-8px)"}, delay:0,duration:370}
    ]);
    const label = page.locator(".deck-library-count");
    const layoutBox = () => label.evaluate(el=>[el.offsetLeft,el.offsetTop,el.offsetWidth,el.offsetHeight]);
    const initialBox = await layoutBox();
    await label.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    assert.deepEqual(await layoutBox(), initialBox);
    await page.locator("#dq").fill("Gisa");
    await page.locator("#dq").clear();
    assert.equal(await count(),3,"Library typing never replays a title");
    const screen = page.locator("main.screen");
    await screen.evaluate(el => new Promise((resolve, reject) => {
      const title = el.querySelector("#deck-library-title");
      const bar = el.previousElementSibling;
      const timeout = setTimeout(() => {
        el.removeEventListener("scroll", delivered);
        reject(new Error("The library title did not scroll out of view"));
      }, 5000);
      function delivered() {
        const top = Math.max(el.getBoundingClientRect().top,
          bar?.classList.contains("bar") ? bar.getBoundingClientRect().bottom : 0);
        if (title.getBoundingClientRect().bottom > top) return;
        clearTimeout(timeout);
        el.removeEventListener("scroll", delivered);
        resolve();
      }
      // Wait for the browser to deliver the outward scroll before reversing it.
      el.addEventListener("scroll", delivered);
      el.scrollTo({ top: 1000, behavior: "instant" });
    }));
    await screen.evaluate(el => el.scrollTo({top:0,behavior:"instant"}));
    await page.waitForFunction(() => window.textReveals.length === 4);
    const directoryTitle=page.locator(".directory-hero #cards-title");
    const beforeDirectory=await count();
    await page.getByRole("link",{name:"Cards",exact:true}).tap();
    await directoryTitle.waitFor();
    assert.equal(await count(),beforeDirectory,"Card Directory title is readable without an entrance animation");
    const search=page.locator(".directory-page input[type=search]");
    await search.fill("Sol Ring");
    await search.clear();
    await page.getByRole("tab",{name:"New Printings",exact:true}).tap();
    await page.getByRole("tab",{name:"New Printings",exact:true,selected:true}).waitFor();
    assert.equal(await count(),beforeDirectory,"search and categories must not replay the title");

    await page.getByRole("button",{name:"Advanced filters"}).tap();
    const filters=page.getByRole("dialog",{name:"Advanced filters"});
    await filters.waitFor();
    await filters.getByRole("button",{name:"Close",exact:true}).tap();
    await filters.waitFor({state:"detached"});
    assert.equal(await count(),beforeDirectory,"An overlay return does not replay the route title");
    await navigate("new", ".magic-screen .magic-original-art h1", 1);
    await navigate("tools", ".tools-hero h1", 0);
    for (const tool of ["scan", "ask", "stack"]) {
      await navigate("tools/" + tool, ".tool-workspace-" + tool, 1);
    }
    const reveals = await page.evaluate(() => window.textReveals.map(({target,frames,options,animation}) => ({
      target:target.id||target.className, frames, duration:options.duration, delay:options.delay, id:animation.id
    })));
    assert(!reveals.some(r=>r.target==="home-title"||r.target==="deck-library-label"),"Home and Library primary titles never replay");
    assert(reveals.every(r=>r.id==="evercraft-text-reveal"&&r.frames.at(-1).opacity===1));
    assert.equal(reveals.find(r=>r.target==="greet")?.duration,380,"Keep Home's shorter two-beat personalized greeting entrance");
    assert.equal(reveals.find(r=>r.target==="magic-kicker")?.duration,340,"Preserve the 340ms Voyager eyebrow");
    const contextual=await page.evaluate(()=>window.textReveals.filter(({target})=>target.matches(".bar-title")).map(({frames,options})=>({frames,options})));
    assert.equal(contextual.length,3);
    assert(contextual.every(x=>x.options.duration===280&&x.options.delay===0&&x.frames[0].opacity===.82));
    await navigate("tools", ".tools-hero h1", 0);
    for(let cycle=0;cycle<3;cycle++){
      for(const [label,selector] of [["Cards",".directory-hero #cards-title"],["Tools",".tools-hero h1"]]){
        const before=await count();
        await page.getByRole("link",{name:label,exact:true}).tap();
        const title=page.locator(selector);
        await title.waitFor();
        const paint=await title.evaluate(e=>({opacity:getComputedStyle(e).opacity,transform:getComputedStyle(e).transform,animations:e.getAnimations().length}));
        assert.deepEqual(paint,{opacity:"1",transform:"none",animations:0});
        assert.equal(await count(),before,label+" does not replay a stationary primary title");
      }
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.getAnimations().every(animation => animation.id !== "evercraft-text-reveal"));
    await navigate("cards", ".directory-hero #cards-title", 0);
    assert.equal(await directoryTitle.evaluate(el=>Number(getComputedStyle(el).opacity)),1);
    await navigate("decks", "#deck-library-title", 0);
    await navigate("home", ".hello h1", 0);
    await page.locator(".hello:not([data-home-intro])").waitFor();
    assert.equal(await page.locator(".hello").getAttribute("data-home-intro"), null);
    console.log(engine.name()+": Text fades, scroll replay, stable search, tool headings and reduced motion passed at phone width.");
  } finally {
    await browser.close();
  }
}
async function main(){
  const server=process.env.EVERCRAFT_TEST_URL?null:await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name!=="/index.html"?bytes:Buffer.from(bytes.toString().replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi,""))});
  try{
    for(const engine of [chromium,webkit]){
      if(!process.env.EVERCRAFT_QA_ENGINE||engine.name()===process.env.EVERCRAFT_QA_ENGINE)await check(process.env.EVERCRAFT_TEST_URL||server.base,engine);
    }
  }finally{await server?.close()}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
