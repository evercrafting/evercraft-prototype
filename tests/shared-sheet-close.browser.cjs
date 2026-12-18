const assert=require("node:assert/strict"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const sol=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
const tie=(p,name)=>p.getByRole("button",{name,exact:true});
async function visual(button){
  await button.waitFor();
  const g=await button.evaluate(e=>{
    const r=e.getBoundingClientRect(),s=getComputedStyle(e),i=e.querySelector("svg").getBoundingClientRect();
    return {w:r.width,h:r.height,iw:i.width,ih:i.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      fill:s.backgroundColor,border:s.borderTopWidth,radius:s.borderTopLeftRadius,shadow:s.boxShadow,ink:s.color,
      dx:Math.abs((i.x+i.width/2)-(r.x+r.width/2)),dy:Math.abs((i.y+i.height/2)-(r.y+r.height/2)),
      visible:r.right<=visualViewport.offsetLeft+visualViewport.width+1&&r.left>=visualViewport.offsetLeft-1};
  });
  assert(g.w>=44&&g.h>=44&&g.iw===18&&g.ih===18&&g.dx<=1&&g.dy<=1&&g.hit&&g.visible,JSON.stringify(g));
  assert.equal(g.fill,"rgba(25, 28, 31, 0.82)");assert.equal(g.border,"0px");assert.equal(g.radius,"50%");
  assert.equal(g.shadow,"none");assert.equal(g.ink,"rgb(243, 239, 231)");
}
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [width,height,installed] of [[320,568,false],[390,844,true],[667,360,true],[1440,900,false]]){
      const ctx=await browser.newContext({...((width>1000)?{hasTouch:true}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
      try{
        await useLocalLibrary(ctx,"Shared close fixture",{decks:{gisa:{id:"gisa",name:"Local fixture",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,"sol-ring":1,swamp:24},pr:{},status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"}}});
        if(installed)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
        await ctx.route(u=>u.origin!==new URL(host.base).origin,route=>{
          const url=new URL(route.request().url());
          if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search")return route.fulfill({json:{object:"list",data:[sol],total_cards:1,has_more:false},headers:{"access-control-allow-origin":"*"}});
          if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"});
          return route.abort();
        });
        const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(12000);
        await p.goto(host.base+"#/decks");
        const options=p.locator(".deck-options-sheet"),exp=p.locator(".deck-export-sheet"),trigger=p.locator('[data-dmore="gisa"]').first();
        const saved=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
        const original=await saved();
        await trigger.tap();await visual(tie(options,"Close"));await tie(options,"Close").tap();
        await options.waitFor({state:"detached"});
        await trigger.tap();await options.getByRole("button",{name:/^Export decklist/}).tap();
        const ex=tie(exp,"Close");await visual(ex);await ex.tap();await exp.waitFor({state:"detached"});
        await p.goto(host.base+"#/cards");
        await tie(p,"Advanced filters").tap();
        const filters=p.locator(".directory-filter-sheet"),fx=tie(filters,"Close");
        await visual(fx);await p.keyboard.press("Tab");await fx.focus();
        assert(await fx.evaluate(e=>{const s=getComputedStyle(e);return e.matches(":focus-visible")&&s.outlineStyle==="solid"&&s.outlineWidth==="2px"}));
        await p.keyboard.press("Escape");await filters.waitFor({state:"detached"});
        await p.locator("#cq").fill("Sol Ring");
        await p.locator(".directory-card").filter({hasText:"Sol Ring"}).first().tap();
        await tie(p.locator(".cdsheet"),"Add to Deck").tap();
        const selector=p.getByRole("dialog",{name:"Add to Deck",exact:true}),sx=tie(selector,"Close deck selection");
        await visual(sx);
        const init=await selector.evaluate(e=>{
          const x=e.querySelector('button[aria-label="Close deck selection"]'), style=getComputedStyle(x);
          const title=e.querySelector("#discovery-deck-selector-title"), grip=e.querySelector(".ec-pull-row");
          const g=grip?.getBoundingClientRect(),p=e.getBoundingClientRect();
          return {title:document.activeElement===title,outline:style.outlineStyle,width:style.outlineWidth,centered:!!g&&Math.abs((g.left+g.width/2)-(p.left+p.width/2))<2};
        });
        console.log(wk?"webkit":"chromium",width,"destination opening",JSON.stringify(init));
        assert(init.title&&init.outline==="none"&&init.centered,JSON.stringify(init));
        await p.keyboard.press("Tab");
        const key=await sx.evaluate(e=>{
          const s=getComputedStyle(e),probe=document.createElement("span");
          probe.style.color="var(--ec-input-focus)";e.append(probe);
          const ink=getComputedStyle(probe).color;probe.remove();
          return {active:e===document.activeElement, target:document.activeElement?.outerHTML?.slice(0,140),
            focusVisible:e.matches(":focus-visible"),style:s.outlineStyle,width:s.outlineWidth,color:s.outlineColor,ink};
        });
        assert(key.active&&key.focusVisible&&key.style==="solid"&&key.width==="2px"&&key.color===key.ink,JSON.stringify(key));
        await p.keyboard.press("Escape");await selector.waitFor({state:"detached"});
        assert(await p.evaluate(()=>document.activeElement.matches(".cdsheet [data-a=cdtargets]")));
        await tie(p.locator(".cdsheet"),"Add to Deck").tap();
        await visual(sx);await sx.tap();await selector.waitFor({state:"detached"});
        await p.goto(host.base+"#/list/gisa");
        await p.getByRole("button",{name:/^Sol Ring.*open card detail/i}).tap();
        const viewer=p.locator(".viewer"),vx=tie(viewer,"Close and return");
        await visual(vx);
        await visual(tie(viewer,"Previous card"));await visual(tie(viewer,"Next card"));
        await tie(viewer,"Next card").tap();await tie(viewer,"Previous card").tap();
        await viewer.locator(".slot:not(.side) .slide").first().tap();
        const lightbox=p.locator(".lb"),lx=tie(lightbox,"Close enlarged card");
        await visual(lx);
        if(process.env.EC_SHARED_CLOSE_SHOTS) await p.screenshot({path:path.join(process.env.EC_SHARED_CLOSE_SHOTS,(wk?"webkit":"chromium")+"-"+width+".png")});
        await lx.tap();await lightbox.waitFor({state:"detached"});
        await visual(vx);await vx.tap();await viewer.waitFor({state:"detached"});
        assert.deepEqual(await saved(),original);assert.deepEqual(errors,[]);
        // Use Social's actual emoji module and its existing tab/Escape callbacks,
        // in an isolated host with no account service or private messages.
        if(width===390||width===1440){
          await p.evaluate(async()=>{
            const social=document.createElement("div");social.id="staging-friends";document.body.append(social);
            const {emojiPicker}=await import("./installed-social/installed-ui/emoji-conversation.mjs");
            window.ecFloatingTestSocial=emojiPicker(social,new AbortController().signal);
            await window.ecFloatingTestSocial.open(()=>{});
          });
          const emoji=tie(p,"Close emoji picker");
          await emoji.waitFor();
          const g=await emoji.evaluate(e=>{
            const r=e.getBoundingClientRect(),s=getComputedStyle(e),glyph=getComputedStyle(e,"::after");
            return [r.width,r.height,s.backgroundColor,s.borderTopWidth,s.borderTopLeftRadius,glyph.width,glyph.maskImage,
              e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];
          });
          assert.deepEqual(g.slice(0,6),[44,44,"rgba(25, 28, 31, 0.82)","0px","50%","18px"]);
          assert(g[6].includes("data:image/svg+xml")&&g[7],JSON.stringify(g));
          await p.keyboard.press("Escape"); await emoji.waitFor({state:"hidden"});
          await p.evaluate(()=>window.ecFloatingTestSocial.open(()=>{}));await emoji.tap();await emoji.waitFor({state:"hidden"});
        }
        console.log(wk?"webkit":"chromium",width,height,"shared floating glass, directional nav, keyboard and unchanged deck PASS");
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
