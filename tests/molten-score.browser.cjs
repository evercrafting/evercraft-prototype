const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox",...(process.env.EVERCRAFT_FORGE_VECTOR==="1"?["--disable-webgl"]:[])] });
  try {
    const cases = [{ width: 390, reducedMotion: "no-preference" }, { width: 320, reducedMotion: "reduce" }];
    for (const { width, reducedMotion } of cases) {
      const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width, height: 844 },
        reducedMotion, serviceWorkers: "block" });
      await context.route("**/*", route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
      await context.addInitScript(() => {
        window.__EC5_LOCAL_DECK_MODE = true;
        localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
        const draw = WebGLRenderingContext.prototype.drawArrays;
        let sampled = false;
        WebGLRenderingContext.prototype.drawArrays = function (...args) {
          draw.apply(this,args);
          if(this.canvas.classList.contains("analysis-fire-source")){window.fireFrames=(window.fireFrames||0)+1;window.lastFireSource=this.canvas;}
          if(!window.fireSeam&&this.canvas.classList.contains("analysis-fire-source")){
            const program=this.getParameter(this.CURRENT_PROGRAM);
            const fill=this.getUniformLocation(program,"fill");
            const power=this.getUniformLocation(program,"power");
            const previous=this.getUniform(program,fill);
            const previousPower=this.getUniform(program,power);
            const width=this.drawingBufferWidth;
            const pixel=new Uint8Array(4);
            this.uniform1f(power,.88);
            window.fireSeam=[.99,.9998,1].map(value=>{
              this.uniform1f(fill,value);
              draw.apply(this,args);
              this.readPixels(Math.floor(width/2),Math.floor(width*.757),1,1,this.RGBA,this.UNSIGNED_BYTE,pixel);
              return pixel[3];
            });
            this.uniform1f(fill,previous);
            this.uniform1f(power,previousPower);
            draw.apply(this,args);
          }
          const progress = parseFloat(document.querySelector("#analysis-score-arc")?.getAttribute("stroke-dasharray"));
          if (sampled || !this.canvas.classList.contains("analysis-fire-source") || !Number.isFinite(progress) || progress < 30 || progress > 42) return;
          sampled = true;
          const w = this.drawingBufferWidth;
          const pixel = new Uint8Array(4);
          const alpha = (x,y) => {
            this.readPixels(Math.floor(x*w),Math.floor(y*w),1,1,this.RGBA,this.UNSIGNED_BYTE,pixel);
            return pixel[3];
          };
          window.charredFirePixels = [alpha(.5,.5),alpha(.03,.04),alpha(.24,.5),alpha(.76,.5)];
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(base + "#/analysis/gisa");
      let revealStarted = Date.now();
      await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
      const score = page.locator("#anrating");
      await score.waitFor();
      revealStarted = Date.now();
      const final = Number(await score.getAttribute("data-score"));
      assert.equal(await page.locator(".charred-score-track path").count(),7);
      const glow = page.locator(".forge-flame");
      const embers = page.locator(".forge-ember");
      if (reducedMotion === "no-preference") {
        await page.waitForFunction(() => {
          const value = document.getElementById("anrating");
          return Number(value.textContent) > 10 && Number(value.textContent) < Number(value.dataset.score);
        });
        assert.equal(await embers.count(), 24);
        if(process.env.EVERCRAFT_FORGE_VECTOR==="1"){
          assert.ok(await page.locator(".analysis-dial .forge-vector-fill").evaluateAll(nodes=>
            nodes.length===2&&nodes.every(node=>getComputedStyle(node).display!=="none")));
        }else{
          assert.ok(await page.locator(".analysis-fire").evaluate(canvas => canvas.width > 300), "live flame renderer initialized");
        await page.waitForFunction(() => !!window.fireSeam);
        const seam=await page.evaluate(()=>window.fireSeam);
        assert.ok(seam[2]>20,"closed seam is lit");
        assert.ok(Math.abs(seam[2]-seam[1])<=5,"closing the last fraction does not change seam brightness abruptly");
        await page.waitForFunction(() => !!window.charredFirePixels);
        const vector = page.locator(".analysis-dial .forge-vector-fill");
        assert.equal(await vector.count(),2);
        assert.ok(await vector.evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).display==="none")));
        const pixels = await page.evaluate(() => window.charredFirePixels);
        assert.deepEqual(pixels.slice(0,3), [0,0,0], "center, background and unfilled track are transparent");
        assert.ok(pixels[3] > 0,"filled arc emits fire");
        assert.equal(await glow.count(),0,"only the procedural flame is visible");
        await page.waitForFunction(() => Array.from(document.querySelectorAll(".forge-ember")).filter(node => Number(getComputedStyle(node).opacity) > .25).length >= 8);
        }
        if (process.env.EVERCRAFT_FORGE_SCREENSHOT) await page.screenshot({ path: process.env.EVERCRAFT_FORGE_SCREENSHOT });
      } else {
        assert.equal(await page.locator(".analysis-fire").count(),0);
        assert.equal(await glow.count(), 0);
        assert.equal(await embers.count(), 0);
        assert.equal(await score.innerText(), final.toFixed(1));
      }
      await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor({ timeout: 20000 });
      const revealMs = Date.now() - revealStarted;
      if (reducedMotion === "no-preference") assert.ok(revealMs >= 1000 && revealMs <= 4500, "short score reveal settles in about 2-3 seconds, took " + revealMs + "ms");
      assert.equal(await score.innerText(), final.toFixed(1));
      assert.equal(await page.locator("#analysis-score-arc").getAttribute("stroke-dasharray"), "100 100");
      assert.equal(await page.locator("#anbracket").innerText(), "3");
      if (reducedMotion === "no-preference" && process.env.EVERCRAFT_FORGE_VECTOR!=="1") {
        assert.equal(await glow.count(),0);
        const settled=await page.evaluate(()=>window.fireFrames);
        await page.waitForFunction(frames=>window.fireFrames>=frames+3,settled);
        await page.getByRole("heading",{name:"Analysis History",exact:true}).scrollIntoViewIfNeeded();
        await score.scrollIntoViewIfNeeded();
        const returned=await page.evaluate(()=>window.fireFrames);
        await page.waitForFunction(frames=>window.fireFrames>=frames+3,returned);
        await page.reload();
        await score.waitFor();
        await page.waitForFunction(()=>window.fireFrames>=3);
        assert.equal(await embers.count(),0);
        await page.evaluate(()=>window.lastFireSource.dispatchEvent(new Event("webglcontextlost")));
        assert.ok(await page.locator(".analysis-dial .forge-vector-fill").evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).display!=="none")));
      }
      await page.evaluate(() => { location.hash = "#/deck/gisa"; });
      const overviewScore = page.locator("#ovrating");
      await overviewScore.waitFor();
      assert.equal(await overviewScore.innerText(), final.toFixed(1), "the saved score is visible immediately");
      assert.equal(await page.locator("#overview-score-arc").getAttribute("stroke-dasharray"), "100 100");
      assert.equal(await page.locator(".overview-fire-ring .charred-score-track path").count(), 7);
      const overviewCanvas = page.locator(".overview-fire-ring .analysis-fire");
      if (reducedMotion === "no-preference" && process.env.EVERCRAFT_FORGE_VECTOR!=="1") {
        await overviewScore.scrollIntoViewIfNeeded();
        const frames = await page.evaluate(() => window.fireFrames);
        await page.waitForFunction(previous => window.fireFrames >= previous + 3, frames);
        await overviewCanvas.evaluate(canvas=>{window.savedRingCanvas=canvas;window.savedFireSource=window.lastFireSource});
        await page.evaluate(() => { location.hash = "#/list/gisa"; });
        await overviewCanvas.waitFor({ state: "detached" });
        const firstFrame = await page.evaluate(async () => {
          const previous=window.fireFrames;
          await new Promise(resolve=>{
            window.addEventListener("hashchange",resolve,{once:true});
            location.hash="#/deck/gisa";
          });
          const ring=document.querySelector(".overview-fire-ring");
          return ring.classList.contains("forge-live-render")&&window.fireFrames>previous;
        });
        assert(firstFrame,"returning to the deck draws fire during the route change");
        assert(await overviewCanvas.evaluate(canvas=>canvas!==window.savedRingCanvas&&window.lastFireSource===window.savedFireSource&&!window.savedFireSource.isConnected),"returning reuses the compiled renderer");
        await overviewScore.scrollIntoViewIfNeeded();
        const reopened = await page.evaluate(() => window.fireFrames);
        await page.waitForFunction(previous => window.fireFrames >= previous + 3, reopened);
        assert.equal(await overviewScore.innerText(), final.toFixed(1));
        await page.locator("#ovan").tap();
        await page.waitForURL("**/#/analysis/gisa");
        await score.waitFor();
        assert.equal(await score.innerText(),"0.0");
        assert.equal(await page.locator("#analysis-score-arc").getAttribute("stroke-dasharray"),"0 100");
        await page.locator("#analysis-rerun:not([disabled])").waitFor();
        const rerunCanvas=page.locator(".analysis-dial .analysis-fire");
        assert(await rerunCanvas.evaluate(canvas=>canvas!==window.savedRingCanvas&&window.lastFireSource===window.savedFireSource&&!window.savedFireSource.isConnected),"Analysis reuses the same flame renderer");
        await page.waitForFunction(() => {
          const score=document.querySelector("#anrating");
          const amount=Number(score.textContent), maximum=Number(score.dataset.score);
          const arc=Number(document.querySelector("#analysis-score-arc").getAttribute("stroke-dasharray").split(" ")[0]);
          return arc>1&&arc<90&&Math.abs(amount-maximum*arc/100)<.06;
        });
        assert.equal(await embers.count(),24);
        await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor({timeout:20000});
        assert.equal(await score.innerText(),final.toFixed(1));

      } else if(reducedMotion==="reduce") {
        assert.equal(await overviewCanvas.count(), 0);
      }
      console.log(width + "px: " + reducedMotion + ", final " + final.toFixed(1) + ", bracket 3");
      await context.close();
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
