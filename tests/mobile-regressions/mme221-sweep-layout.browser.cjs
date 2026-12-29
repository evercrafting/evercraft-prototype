// Narrow phones keep Home section actions and the Analysis Reanalyze control on
// one row, Library list titles and commander names stay fully readable, and
// Synergy / Browse by Style names do not split inside a word.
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
  const browser=await (engine==="webkit"?webkit:chromium).launch();
  try{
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

      await page.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"List view"}).click();
      await page.locator("#dlist>.library-cover .dt-txt h2").first().waitFor();
      const list=await page.evaluate(()=>[...document.querySelectorAll("#dlist>.library-cover")].map(c=>{
        const h2=c.querySelector(".dt-txt h2");
        const cn=c.querySelector(".dt-commander-name");
        const pip=c.querySelector(".dt-commander-pips");
        const cr=cn&&cn.getBoundingClientRect();
        const pr=pip&&pip.getBoundingClientRect();
        return {
          title:(h2&&h2.textContent||"").trim(),
          titleClipped:h2?h2.scrollHeight>h2.clientHeight+1:false,
          commander:(cn&&cn.textContent||"").trim(),
          commanderClipped:cn?(cn.scrollWidth>cn.clientWidth+1):false,
          pipDropped:pr&&cr?pr.top>cr.bottom-2:false
        };
      }));
      assert.ok(list.some(r=>/Kingmaking and Betrayal/.test(r.title)), "long library title missing");
      for(const row of list){
        assert.equal(row.titleClipped,false, engine+" "+width+" library title clipped: "+row.title);
        assert.equal(row.commanderClipped,false, engine+" "+width+" commander name clipped: "+row.commander);
        assert.equal(row.pipDropped,false, engine+" "+width+" commander pip dropped below "+row.commander);
      }

      await page.goto(host.base+"#/analysis/gandalf",{waitUntil:"domcontentloaded"});
      await guest();
      const analyze=page.getByText("Analyze deck",{exact:true}).first();
      if(await analyze.isVisible().catch(()=>false)){await analyze.click(); await page.waitForTimeout(2500);}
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
        const synAnalyze=page.getByRole("button",{name:/Analyze deck/i}).first();
        if(await synAnalyze.isVisible().catch(()=>false)){await synAnalyze.click().catch(()=>{}); await page.waitForTimeout(3000);}
        const syn=await page.evaluate(()=>{
          const fn=function midwordBreaks(el){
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
};
          const select=document.querySelector("#synergy-role-filter");
          const names=[...document.querySelectorAll(".synergy-screen .directory-card-name")];
          return {
            selected:select?select.options[select.selectedIndex].text:"",
            bad:names.flatMap(n=>fn(n).map(x=>n.textContent.trim()+" :: "+x)),
            count:names.length
          };
        }, midwordBreaks.toString());
        assert.equal(syn.selected,"Best matches");
        assert.ok(syn.count>0, engine+" synergy names missing");
        assert.deepEqual(syn.bad,[], engine+" synergy name split mid-word: "+syn.bad.join(", "));
      }
      await context.close();
      console.log(engine,width,"sweep layout checks passed");
    }
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
