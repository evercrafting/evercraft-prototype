const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

const source=require("./fixtures/decklist-graphite-tokens.json");
const producer=source.find(card=>card.name==="Rabble Rousing");
const slug="rabble-rousing";
const deck={id:"toolbar",kind:"sample",name:"Draft toolbar QA",cmd:["gandalf-the-white"],
  cards:{"gandalf-the-white":1,plains:97,[slug]:1,"sol-ring":1},pr:{},newAt:{},
  status:"complete",notes:[],tests:[],runs:[],opened:1,created:1,edited:1,target:3};

(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const server=await serveHomeScreen(()=>process.env.EVERCRAFT_TOOLBAR_ROOT||path.join(__dirname,".."));
  try{
    for(const [width,height,installed] of [[320,680,true],[390,844,true],[412,820,false],[1024,800,false]]){
      const mobile=width<900;
      const ctx=await browser.newContext({...mobile?devices[wk?"iPhone 13":"Pixel 7"]:{},
        viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
      try{
        if(installed)await ctx.addInitScript(wk=>{
          if(wk)Object.defineProperty(navigator,"standalone",{value:true});
          else{const original=matchMedia.bind(window);window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:original(q)}
        },wk);
        await useLocalLibrary(ctx,"Toolbar QA",{decks:{toolbar:deck},cardDB:{
          [slug]:{s:slug,n:producer.name,oid:producer.oracle_id,ot:producer.oracle_text,tl:"Enchantment",mv:5,ci:["W"],legal:"legal"}
        }});
        await ctx.route(url=>url.origin!==new URL(server.base).origin,route=>{
          const url=new URL(route.request().url());
          if(url.hostname==="api.scryfall.com"){
            const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type"};
            if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
            if(url.pathname.endsWith("/collection")){
              const ids=route.request().postDataJSON()?.identifiers||[];
              return route.fulfill({json:{data:ids.map(x=>source.find(row=>row.id===(x.id||"n/a")||row.oracle_id===(x.oracle_id||"n/a"))).filter(Boolean),not_found:[]},headers});
            }
          }
          if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../icon-192.png")});
          return route.abort();
        });
        const page=await ctx.newPage();
        page.setDefaultTimeout(12000);
        await page.goto(server.base+"#/list/toolbar");
        if(installed){
          assert.equal(await page.evaluate(()=>navigator.standalone||matchMedia("(display-mode: standalone)").matches),true);
          // Give the layout a nonzero installed safe-area input (emulated; not a phone claim).
          await page.addStyleTag({content:":root { --sab: 30px; }"});
        }
        const bar=page.locator("#ub .ub-in"), save=page.locator("#ubsave"), undo=page.locator("#ubundo");
        const press=el=>mobile?el.tap():el.click();
        const readCount=()=>page.locator("#subtotal").innerText();
        const disk=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.toolbar.cards["sol-ring"]);
        const remove=async()=>{
          await press(page.locator("#g-sol-ring .open"));
          const viewer=page.getByRole("dialog",{name:"Card viewer"});
          await page.locator(".viewer [data-a=card-quick-open]").click();
          await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).click();
          await viewer.waitFor({state:"detached"});
          await bar.waitFor();
        };
        assert.equal(await readCount(),"100");
        assert.equal(await bar.isVisible(),false);
        await remove();
        assert.equal(await readCount(),"99");
        assert.equal(await page.locator("#ubn").innerText(),"1 unsaved change");
        assert.equal(await page.locator("#ubc").innerText(),"99 / 100 · add 1");
        assert.equal(await disk(),1,"draft edits must not write to storage");
        const styles=await bar.evaluate(toolbar=>{
          const box=el=>el.getBoundingClientRect().toJSON();
          const dock=document.getElementById("capin");
          const s=getComputedStyle(toolbar),root=getComputedStyle(document.documentElement);
          const paint=el=>getComputedStyle(el,"::before");
          return {bar:box(toolbar),dock:box(dock),save:box(ubsave),undo:box(ubundo),copy:box(ubn),
            bg:s.backgroundColor,material:paint(toolbar).background,samePaint:paint(toolbar).background===paint(dock).background,
            sharp:s.filter==="none"&&s.backdropFilter==="none",inertPaint:paint(toolbar).pointerEvents==="none",
            saveBg:getComputedStyle(ubsave).backgroundColor,undoBg:getComputedStyle(ubundo).backgroundColor,
            amber:getComputedStyle(ubc).color,warn:root.getPropertyValue("--warn").trim().toLowerCase()};
        });
        assert(styles.bar.height>=56&&styles.bar.height<=60,JSON.stringify(styles));
        assert(Math.abs(styles.dock.top-styles.bar.bottom-8)<=1,JSON.stringify(styles));
        assert(styles.dock.bottom<=height-(installed?29:0));
        assert(styles.bar.left>=0&&styles.bar.right<=width);
        assert(styles.copy.right<=styles.undo.left&&styles.undo.right<styles.save.left);
        for(const b of [styles.undo,styles.save])assert(b.height>=44&&b.width>=44);
        assert(styles.samePaint&&styles.inertPaint&&styles.sharp);
        assert.equal(styles.bg,"rgba(0, 0, 0, 0)");
        assert.equal(styles.saveBg,"rgb(31, 31, 31)");
        assert.equal(styles.undoBg,"rgba(0, 0, 0, 0)");
        assert.equal(styles.amber,"rgb(231, 182, 92)");
        assert.equal(styles.warn,"#e7b65c");
        assert.equal(await save.getAttribute("aria-describedby"),"ubc");

        const finalCard=page.locator("#decklist-results .gc .open").last();
        const lastToken=page.locator("#sec-Tokens .tk").last();
        await lastToken.waitFor();
        await finalCard.evaluate(el=>el.scrollIntoView({block:"center"}));
        assert(await finalCard.evaluate(el=>{
          const r=el.getBoundingClientRect(), oc=document.querySelector("#ub .ub-in").getBoundingClientRect();
          return r.top>=0&&r.bottom<=oc.top&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }),"last card is fully visible and hit-testable with pending changes");
        const end=await lastToken.evaluate(el=>{
          const list=document.getElementById("listmain");
          list.scrollTop=list.scrollHeight;
          const r=el.getBoundingClientRect(), bar=document.querySelector("#ub .ub-in").getBoundingClientRect();
          return {top:r.top,bottom:r.bottom,bar:bar.top,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
        });
        assert(end.top>=0&&end.bottom<=end.bar&&end.hit,JSON.stringify(end));
        if(process.env.EVERCRAFT_TOOLBAR_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_TOOLBAR_SHOTS,(wk?"webkit":"chromium")+"-"+width+".png")});
        if(!mobile){
          await page.keyboard.press("Tab");
          await undo.focus();
          assert.equal(await undo.evaluate(el=>getComputedStyle(el).outlineWidth),"2px");
        }
        await press(undo);
        await bar.waitFor({state:"hidden"});
        assert.equal(await readCount(),"100");
        assert.equal(await disk(),1);
        await remove();
        await press(save);
        await page.getByText("Draft saved.",{exact:true}).first().waitFor();
        await bar.waitFor({state:"hidden"});
        await page.reload();
        assert.equal(await readCount(),"99");
        assert.equal(await disk(),undefined);
        console.log(JSON.stringify({engine:wk?"WebKit":"Chromium",width,installed,height:styles.bar.height,
          spacing:styles.dock.top-styles.bar.bottom,controls:[styles.undo.width,styles.undo.height,styles.save.width,styles.save.height],lastToken:end}));
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
