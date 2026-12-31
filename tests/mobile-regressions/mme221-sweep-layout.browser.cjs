// Narrow phones keep Home section actions and the Analysis Reanalyze control on
// one row, Synergy card names keep every letter, and the Library sort label and Last opened badge
// keep a visible word gap in "Last opened" on Chromium and WebKit.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));

const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));

function midwordBreaks(el){
  const b=el.querySelector("b")||el;
  const node=[...b.childNodes].find(n=>n.nodeType===3);
  if(!node) return [];
  const text=node.textContent;
  const range=document.createRange();
  const bad=[];
  let prev=null;
  for(let i=0;i<text.length;i++){
    range.setStart(node,i); range.setEnd(node,i+1);
    const top=range.getBoundingClientRect().top;
    if(prev!==null && top>prev+2 && /\S/.test(text[i-1]||"") && /\S/.test(text[i]||"")) bad.push(text.slice(Math.max(0,i-10),i)+"|"+text.slice(i,i+10));
    prev=top;
  }
  return bad;
}

(async()=>{
  const host=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
  let browser;
  try{
    browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));

    for(const width of [320,375,430]){
      const device=engine==="webkit"?devices["iPhone 13"]:devices["Pixel 7"];
      const context=await browser.newContext({...device,viewport:{width,height:844},serviceWorkers:"block"});
      await useLocalLibrary(context,"Sweep QA",fixture);
      const page=await context.newPage();
      page.setDefaultTimeout(25000);
      const guest=async()=>{for(const n of ["Continue as guest","Not now"]){const g=page.getByRole("button",{name:n,exact:true});if(await g.isVisible().catch(()=>false)){await g.click({timeout:3000}).catch(()=>{});await page.waitForTimeout(400);}}};

      await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
      await page.locator(".home-coming > .vh2").waitFor();
      await guest();
      const heads=await page.evaluate(()=>{
        const range=document.createRange();
        return [...document.querySelectorAll(".home-discover > .vh2, .home-coming > .vh2")].map(h=>{
          const link=h.querySelector(".link");
          const lr=link.getBoundingClientRect();
          const texts=[...h.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim());
          let tr=null;
          if(texts[0]){range.selectNodeContents(texts[0]); tr=range.getBoundingClientRect();}
          const label=h.querySelector(".home-coming-label");
          if(label) tr=label.getBoundingClientRect();
          return {text:(h.innerText||"").replace(/\s+/g," ").trim(), sameRow:Math.abs((lr.top+lr.height/2)-(tr.top+tr.height/2))<18, linkRight:lr.right, left:h.getBoundingClientRect().left, titleH:tr.height};
        });
      });
      assert.ok(heads.length>=2, engine+" "+width+" home section headers missing");
      for(const h of heads){
        assert.equal(h.sameRow,true, engine+" "+width+" "+h.text+" wrapped to a second row");
        assert.ok(h.linkRight<=width+0.5, engine+" "+width+" "+h.text+" link clipped");
        assert.ok(h.left>=12, engine+" "+width+" "+h.text+" header lost its left alignment");
        assert.ok(h.titleH<40, engine+" "+width+" "+h.text+" title wrapped");
      }

            await page.goto(host.base+"#/analysis/gandalf",{waitUntil:"domcontentloaded"});
      await guest();
      const readinessAction=page.locator(".deck-readiness-action").first();
      // A same-document route change returns before the router renders Analysis.
      try{
        await page.locator(".analysis-screen button#ovan.deck-readiness-action").waitFor({state:"visible"});
        await readinessAction.waitFor({state:"visible"});
      }catch(error){
        if(error.name!=="TimeoutError")throw error;
        assert.fail(engine+" "+width+" Analyze deck button missing");
      }
      assert.ok(await readinessAction.isVisible().catch(()=>false), engine+" "+width+" Analyze deck button missing");
      // Analysis can redraw while commander policy data loads. Always read the current mounted button.
      const readBorder=async selector=>{
        const deadline=Date.now()+10000;
        while(Date.now()<deadline){
          const border=await page.evaluate(sel=>{
            let el=document.querySelector(sel);
            if(!el&&sel==='[data-a="confirm-commander-target"]'){
              // A background Analysis redraw removes the local test-only fallback panel.
              // Remount that same fixture, unless the real application panel is present.
              const panel=document.querySelector(".analysis-screen .deck-readiness-panel");
              if(panel){
                panel.insertAdjacentHTML("afterend",'<div data-commander-target-panel data-qa-confirm><button type="button" class="btn ec-action" data-a="confirm-commander-target">Confirm target</button></div>');
                el=document.querySelector(sel);
              }
            }
            if(!el||!el.isConnected)return null;
            const cs=getComputedStyle(el);
            if(!cs.borderTopColor)return null;
            return {color:cs.borderTopColor,width:cs.borderTopWidth,style:cs.borderTopStyle};
          },selector);
          if(border)return border;
          await page.waitForTimeout(100);
        }
        assert.fail(engine+" "+width+" could not read computed border for "+selector);
      };
      const alphaOf=color=>{
        const m=color.match(/rgba?(([^)]+))/); if(!m)return 1;
        const parts=m[1].split(",").map(x=>parseFloat(x));
        return parts.length>3?parts[3]:1;
      };
      {
        const border=await readBorder(".deck-readiness-action");
        const alpha=alphaOf(border.color);
        assert.ok(border.style==="none" || parseFloat(border.width)===0 || alpha<=0.06, engine+" "+width+" Analyze deck still has a stray outline "+JSON.stringify(border));
        // The target panel depends on published commander policy. Use its exact button markup
        // inside Analysis when that panel is unavailable locally, so this check always runs.
        try{
          const cb=await readBorder('[data-a="confirm-commander-target"]');
          const ca=alphaOf(cb.color);
          const gray=cb.color.replace(/s/g,'')==='rgb(49,49,49)';
          assert.ok(!gray && (cb.style==="none" || parseFloat(cb.width)===0 || ca<=0.06), engine+" "+width+" Confirm target still has a stray outline "+JSON.stringify(cb));
        }finally{
          await page.evaluate(()=>document.querySelector("[data-qa-confirm]")?.remove());
        }
      }
      const analyze=page.getByText("Analyze deck",{exact:true}).first();
      if(await analyze.isVisible().catch(()=>false)){await analyze.click(); await page.waitForTimeout(2500);}
      await page.waitForFunction(()=>{
        const h=document.querySelector(".analysis-summary-head");
        return h?.querySelector(".score-wordmark")&&h.querySelector(".analysis-compact-rerun");
      });
      const analysis=await page.evaluate(()=>{
        const h=document.querySelector(".analysis-summary-head");
        const wm=h&&h.querySelector(".score-wordmark");
        const rerun=h&&h.querySelector(".analysis-compact-rerun");
        if(!wm||!rerun) return {missing:true};
        const a=wm.getBoundingClientRect(), b=rerun.getBoundingClientRect();
        const info=h.querySelector(".analysis-score-info");
        return {missing:false, sameRow:Math.abs((a.top+a.height/2)-(b.top+b.height/2))<20, overlap:a.right>b.left+1, infoRight:info?info.getBoundingClientRect().right:0, vw:innerWidth};
      });
      assert.equal(analysis.missing,false, engine+" "+width+" analysis header missing");
      assert.equal(analysis.sameRow,true, engine+" "+width+" Reanalyze wrapped below the score title");
      assert.equal(analysis.overlap,false, engine+" "+width+" Reanalyze overlaps the score title");
      assert.ok(analysis.infoRight<=width+0.5, engine+" "+width+" analysis info icon clipped");

      if(width===320){
        await page.goto(host.base+"#/synergy/gandalf",{waitUntil:"domcontentloaded"});
        await page.locator('main.synergy-screen, .deck-readiness[data-readiness-view="synergy"]').first().waitFor({state:"attached"});
        const synAnalyze=page.getByRole("button",{name:/Analyze deck/i}).first();
        if(await synAnalyze.isVisible().catch(()=>false)){await synAnalyze.click().catch(()=>{}); await page.waitForTimeout(3000);}
        await page.locator("#synergy-role-filter").waitFor({state:"attached"});
        await page.locator(".synergy-screen .directory-card-name>b").first().waitFor({state:"attached"});
        const syn=await page.evaluate(()=>{
          const select=document.querySelector("#synergy-role-filter");
          const names=[...document.querySelectorAll(".synergy-screen .directory-card-name>b")];
          return {
            selected:select?select.options[select.selectedIndex].text:"",
            clipped:names.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent.trim()),
            count:names.length
          };
        });
        assert.equal(syn.selected,"Best matches");
        assert.ok(syn.count>0, engine+" synergy names missing");
        assert.deepEqual(syn.clipped,[], engine+" synergy name clipped: "+syn.clipped.join(", "));
      }

      await page.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
      await page.locator("#dsort").waitFor({state:"attached"});
      await page.evaluate(()=>document.fonts.ready);
      const sort=await page.evaluate(()=>{
        const select=document.querySelector("#dsort");
        const option=select.selectedOptions[0];
        const tag=document.querySelector(".lo-tag");
        return {
          label:option.textContent.trim(),
          selectSpacing:getComputedStyle(select).wordSpacing,
          optionSpacing:getComputedStyle(option).wordSpacing,
          tagSpacing:tag?getComputedStyle(tag).wordSpacing:"",
          tagText:tag?tag.textContent.trim():""
        };
      });
      assert.equal(sort.label,"Last opened");
      assert.ok(parseFloat(sort.selectSpacing)>0, engine+" "+width+" Library sort lost the word gap in Last opened");
      assert.ok(parseFloat(sort.optionSpacing)>0, engine+" "+width+" Library sort option lost the word gap in Last opened");
      if(sort.tagText==="Last opened") assert.ok(parseFloat(sort.tagSpacing)>0, engine+" "+width+" Last opened badge lost its word gap");

      await context.close();
      console.log(engine,width,"sweep layout checks passed");
    }
  } finally {
    if(browser) await browser.close();
    await host.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
