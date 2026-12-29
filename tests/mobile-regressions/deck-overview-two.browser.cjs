const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";

(async () => {
  const server = await serveHomeScreen(() => process.cwd(), {
    transform: (name, bytes) => name === "/index.html" ? bytes.toString()
      .replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi, "") : bytes,
  });
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"],
  }));
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({
        ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
        viewport: { width, height: 844 }, serviceWorkers: "block", reducedMotion: "reduce",
      });
      try {
        await useLocalLibrary(context, "Overview layout QA");
        await context.route("**/*", route => {
          const origin = new URL(server.base).origin;
          const url=new URL(route.request().url());
          if (url.origin === origin) return route.continue();
          if(url.hostname==="cards.scryfall.io")return route.fulfill({
            path:process.cwd()+"/img/ghoulcaller-gisa-"+(url.pathname.includes("art_crop")?"art":"lg")+".webp",contentType:"image/webp"
          });
          const headers = { "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,OPTIONS",
            "access-control-allow-headers": route.request().headers()["access-control-request-headers"] || "accept, content-type, cache-control, pragma" };
          return route.fulfill({ status: route.request().method() === "OPTIONS" ? 204 : 404, headers,
            contentType: "application/json", body: route.request().method() === "OPTIONS" ? undefined : "{}" });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(25000);
        await page.goto(server.base + "#/deck/gisa", { waitUntil: "domcontentloaded" });
        const overview = page.locator(".deck-overview");
        const facts = overview.locator(".overview-facts");
        const combo = facts.getByRole("button", { name: "Infinite combos No reviewed matches" });
        await combo.waitFor();
        assert.equal(await facts.locator(".chip").count(), 4);
        assert.equal(await overview.locator(".infinite-combo-chip").count(), 1);
        assert.equal(await overview.locator(".overview-ratings").count(), 0, "unassessed deck must not fabricate a score");
        assert.equal(await overview.locator(".overview-role-disclosure").count(), 0);
        assert.equal(await facts.evaluate(el => el.getBoundingClientRect().bottom <=
          el.closest(".lay-in").querySelector(".overview-actions").getBoundingClientRect().top), true,
          "all important facts precede the primary actions");
        const heights = await facts.locator(".chip").evaluateAll(elements => elements.map(el => el.getBoundingClientRect().height));
        assert(heights.every(height => Math.abs(height - heights[0]) <= 1),"all four facts have the same compact chip height");
        assert(heights[3]<=32,"infinite combos is not a separate large row");
        assert(await combo.evaluate(el => el.getBoundingClientRect().width < el.parentElement.getBoundingClientRect().width * .75 &&
          parseFloat(getComputedStyle(el,"::after").height)>=44),"combo disclosure retains a 44px finger target without enlarging the visual pill");
        await combo.tap();
        const sheet = page.getByRole("dialog", { name: "Infinite combos" });
        await sheet.getByText(/Coverage is limited to reviewed/).waitFor();
        await sheet.getByRole("button", { name: "Close", exact: true }).tap();
        await sheet.waitFor({ state: "detached" });
        assert.equal(await combo.evaluate(el => el === document.activeElement), true);
        await overview.getByRole("button", { name: "Analyze deck", exact: true }).tap();
        await page.locator("#analysis-completion").getByText("Analysis ready").waitFor({timeout:45000});
        await page.goto(server.base + "#/deck/gisa", { waitUntil: "domcontentloaded" });
        await overview.locator("#ovrating").waitFor();
        await page.waitForFunction(()=>{const img=document.querySelector(".lay-art img[data-deck-decoration]");return img?.naturalWidth>0;});
        const saved = await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1));
        assert.equal(await overview.locator("#ovrating").textContent(), saved.score.toFixed(1));
        assert.equal(await overview.locator("#deck-overview-price-note").count(),0);
        assert(await overview.locator(".overview-identity .by").evaluate(el=>{
          const r=el.getBoundingClientRect(),title=el.parentElement.querySelector(".decklist-title").getBoundingClientRect();
          return r.top-title.bottom>=4 && r.top-title.bottom<=9 && r.left>=title.left-1 && r.bottom<=el.closest(".lay-in").querySelector(".overview-facts").getBoundingClientRect().top;
        }),"archetype has measured separation below the title, inside the identity block");
        assert(await overview.locator(".overview-curve-bar").first().evaluate(el=>getComputedStyle(el).backgroundImage.includes("rgb(244, 91, 36)")),"mana curve uses EverCraft orange");
        assert.equal(await overview.locator(".overview-role-track > span").first().evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(244, 91, 36)","role data uses matching orange");
        assert.deepEqual(await overview.locator(".overview-rating-title").allTextContents(), ["EverCraft Score","BracketCommander Bracket"]);
        assert.equal(await overview.locator(".overview-shield path").count(),2);
        assert.equal(await overview.locator("#ovbracket > .overview-bracket-laurels").count(),1);
        assert(await overview.locator(".overview-bracket-laurels").evaluate(el=>{
          const r=el.getBoundingClientRect(), shield=el.parentElement.getBoundingClientRect();
          const label=el.closest(".row").querySelector(".brs").getBoundingClientRect();
          return r.bottom<=label.top+1 && Math.abs((r.left+r.right)-(shield.left+shield.right))<=2;
        }),"paired laurels frame the emblem above the bracket label");
        assert(await overview.locator("#ovbracket").evaluate(el=>{const r=el.getBoundingClientRect();return r.width/r.height>=.85 && r.width>=43}),"broad shield stays legible");
        assert(await overview.locator(".overview-ratings .sc").evaluate(el=>getComputedStyle(el).backgroundImage.includes("radial-gradient")),"fire panel has atmospheric background");
        assert.equal(await overview.locator("#ovbracket").count(), 1);
        // The larger card headings can cause the earlier tap on Analyze deck to
        // scroll slightly. Measure the hero at the top of the returned Overview.
        await overview.evaluate(el=>{el.scrollTop=0;window.scrollTo(0,0);});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const headingSizes=await overview.locator(".overview-snapshot h2,.overview-panel-heading h2").evaluateAll(es=>es.map(e=>getComputedStyle(e).fontSize));
        assert(headingSizes.length>=2 && headingSizes.every(size=>size==="20px"),"Overview card headings use the 20px card title token: "+headingSizes.join(", "));
        const layout = await overview.evaluate(el => {
          const box = selector => el.querySelector(selector).getBoundingClientRect();
          const score = box(".overview-ratings .sc"), bracket = box(".overview-ratings .br");
          const curve = box(".overview-curve-card"), roles = box(".overview-role-disclosure"), snapshot = box(".overview-snapshot");
          return { contained: el.scrollWidth <= el.clientWidth + 1, overflow:[...el.querySelectorAll("*")].filter(x => x.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).map(x=>[x.tagName,x.className?.baseVal||x.className,x.getBoundingClientRect().right,x.getBoundingClientRect().width,x.parentElement?.className,x.outerHTML.slice(0,160)]).slice(0,20),
            peers: Math.abs(score.top-bracket.top)<=1 && Math.abs(score.width-bracket.width)<=1 && score.right<=bracket.left,
            lower: snapshot.bottom<=curve.top && snapshot.bottom<=roles.top,
            stacked: curve.bottom<=roles.top && Math.abs(curve.width-roles.width)<=1 && Math.abs(curve.left-roles.left)<=1,
            readable: parseFloat(getComputedStyle(el.querySelector(".overview-role-name")).fontSize)>=13 &&
              parseFloat(getComputedStyle(el.querySelector(".overview-curve-content li b")).fontSize)>=13 &&
              box(".overview-curve-content ol").height>=135,
            hero: (()=>{const art=box(".lay-art"),identity=box(".overview-identity"),card=box(".lay-card"),header=document.querySelector("header.bar").getBoundingClientRect();return {
              headerOverArt: Math.abs(art.top-header.top)<=2, right: card.left>=identity.right-1,
              aligned: card.top<identity.bottom && card.bottom>identity.top,
              titleAboveFacts: identity.bottom<=box(".overview-facts").top,
              cardBeforeFacts: card.bottom<=box(".overview-facts").top
            }})(),
            roleRows: [...el.querySelectorAll(".overview-role-metric")].map(row=>({
              height:row.getBoundingClientRect().height, count:Number(row.querySelector("b").textContent),
              bar:parseFloat(row.querySelector(".overview-role-track > span").style.getPropertyValue("--role-width"))
            })) };
        });
        const compact=await overview.evaluate(el=>{
          const headers=[...el.querySelectorAll(".overview-rating-title")];
          const labels=[...headers,...el.querySelectorAll(".overview-bracket-label,.overview-ratings .why,.overview-key-stats dt,.overview-facts>.chip")];
          const single=labels.map(e=>{
            const c=getComputedStyle(e),r=e.getBoundingClientRect();
            return {text:(e.innerText||e.textContent).trim(),ok:c.whiteSpace==="nowrap"&&e.scrollWidth<=e.clientWidth+1,
              font:c.fontSize,top:r.top,height:r.height,width:r.width};
          });
          const surfaces=[...el.querySelectorAll(".overview-ratings>.glass,.overview-snapshot,.overview-curve-card,.overview-role-disclosure,.overview-facts>.chip")];
          const chips=[...el.querySelectorAll(".overview-facts>.chip")].map(e=>e.getBoundingClientRect());
          const stats=[...el.querySelectorAll(".overview-key-stats dt")].map(e=>e.getBoundingClientRect().top);
          const previous=el.scrollTop;
          el.scrollTop=el.scrollHeight;
          const last=el.lastElementChild.getBoundingClientRect(),dock=document.querySelector("#dock .cap");
          const dockTop=dock&&getComputedStyle(dock).display!=="none"?dock.getBoundingClientRect().top:innerHeight;
          const clearance=last.bottom<=dockTop+1;
          el.scrollTop=previous;
          return {single,surfaces:surfaces.filter(e=>{
              const c=getComputedStyle(e);
              return ["Top","Right","Bottom","Left"].some(side=>parseFloat(c["border"+side+"Width"])>0&&c["border"+side+"Style"]!=="none"&&!["transparent","rgba(0, 0, 0, 0)"].includes(c["border"+side+"Color"]));
            }).map(e=>e.className),
            chips:chips.every(r=>Math.abs(r.height-chips[0].height)<=1&&Math.abs(r.width-chips[0].width)<=1),
            stats:stats.every(y=>Math.abs(y-stats[0])<=1),
            values:[...el.querySelectorAll(".overview-key-stats dd")].map(e=>getComputedStyle(e).fontSize),
            clearance,last:last.bottom,dockTop};
        });
        assert(compact.single.length>=6&&compact.single.every(x=>x.ok),"Overview labels stay on one complete line: "+JSON.stringify(compact));
        const ratingHeaders=compact.single.slice(0,2);
        assert(ratingHeaders.every(x=>x.font==="13px")&&Math.abs(ratingHeaders[0].top-ratingHeaders[1].top)<=1,
          "Paired rating headers share one baseline: "+JSON.stringify(ratingHeaders));
        assert.deepEqual(compact.surfaces,[],"Overview cards and stat pills use tonal surfaces without outlines");
        assert(compact.chips&&compact.stats&&compact.values.every(v=>v==="28px"),"Overview stats and pills remain balanced: "+JSON.stringify(compact));
        if(await page.evaluate(()=>innerWidth<650))assert(compact.clearance,"Overview content scrolls clear of the dock: "+JSON.stringify(compact));
        const variants=await overview.evaluate(el=>{
          const bracket=el.querySelector(".overview-bracket-label"),combo=el.querySelector(".infinite-combo-chip");
          if(!bracket||!combo)return {fails:["missing bracket or combo"]};
          const bracketHTML=bracket.innerHTML,comboHTML=combo.innerHTML,fails=[];
          const fits=e=>{
            const r=e.getBoundingClientRect();
            if(e.scrollWidth>e.clientWidth+1)return false;
            return [...e.children].every(c=>{
              if(c.classList.contains("vh")||getComputedStyle(c).display==="none")return true;
              const b=c.getBoundingClientRect();
              return b.left>=r.left-1&&b.right<=r.right+1;
            });
          };
          try{
            for(const name of ["Exhibition","Battlecruiser","Clash","High-Power","Unlimited"]){
              bracket.innerHTML='<span aria-hidden="true">'+name+'</span><span class="vh">'+name+' minimum</span>';
              if(!fits(bracket))fails.push(name);
            }
            for(const name of ["Last verified","Unverified"]){
              bracket.textContent=name;
              if(!fits(bracket))fails.push(name);
            }
            const value=combo.querySelector("b");
            value.textContent="Found";value.className="combo-found";
            if(!fits(combo))fails.push("Infinite combos Found");
          }finally{bracket.innerHTML=bracketHTML;combo.innerHTML=comboHTML;}
          return {fails,rendered:bracket.textContent};
        });
        assert.deepEqual(variants.fails,[],"Every Overview bracket and combo state fits inside its container");
        assert.match(variants.rendered,/^(Exhibition|Battlecruiser|Clash|High-Power|Unlimited) minimum$|^(Last verified|Unverified)$/);
        if(/ minimum$/.test(variants.rendered))assert.equal(await overview.locator(".overview-bracket-label>span[aria-hidden=true]").textContent(),variants.rendered.replace(/ minimum$/,""),"Overview shows the complete bracket name on one line");
        assert(layout.contained && layout.peers && layout.lower && Object.values(layout.hero).every(Boolean), JSON.stringify(layout));
        assert(layout.stacked && layout.readable, JSON.stringify(layout));
        assert.equal(layout.roleRows.length, 6);
        const expected = ["ramp","draw","removal","wipe","protection","stax"].map(key => saved.engine.roleCounts[key]);
        assert.deepEqual(layout.roleRows.map(row=>row.count), expected);
        assert(layout.roleRows.every(row=>row.height>=28 && row.bar>=0 && row.bar<=100));
        assert.equal(await overview.locator(".overview-analytics details,.overview-curve-toggle").count(),0,"both dashboard panels must remain visible");
        await overview.locator("#overview-mana-curve ol").waitFor();
        assert.equal(await overview.locator(".overview-role-disclosure button,.overview-role-disclosure a,.overview-role-disclosure summary").count(),0,
          "Overview is a static, readable dashboard without a redundant role sheet");
        await overview.getByRole("link",{name:"View analysis",exact:true}).tap();
        await page.getByRole("button",{name:"All roles",exact:true}).tap();
        const allRoles=page.locator("#analysis-roles");
        await allRoles.locator(":scope > summary").tap();
        const resources=allRoles.locator(".analysis-role-group").filter({hasText:"Resources"});
        await resources.locator(":scope > summary").tap();
        const draw=resources.locator("details.analysis-role").filter({hasText:/Card draw/i});
        await draw.locator(":scope > summary").tap();
        await draw.locator(".analysis-artwork-group").waitFor();
        assert.equal(await draw.locator(".analysis-card-gallery button[data-card]").count(),saved.engine.roleCardNames.draw.length,
          "actual card evidence remains available in Analysis");
        await page.getByRole("dialog",{name:"All roles",exact:true}).getByRole("button",{name:"Close breakdown",exact:true}).tap();
        await page.goto(server.base + "#/deck/gisa", {waitUntil:"domcontentloaded"});
        await overview.locator("#ovrating").waitFor();
        assert.equal(await overview.locator(".overview-role-metric:visible").count(),6);
        assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1)), saved,
          "viewing role evidence must not mutate the saved analysis");
        assert.equal(await overview.getByText("Deck Insights", {exact:true}).count(), 0);
        assert.equal(await overview.getByRole("link", {name:"Edit deck",exact:true}).getAttribute("href"), "#/list/gisa");
        assert.equal(await overview.getByRole("link", {name:"Playtest",exact:true}).getAttribute("href"), "#/play/gisa");
        await page.goto("about:blank");
        console.log(engine, width, "Overview facts, real saved ratings, role counts, responsive geometry and navigation PASS");
      } finally {
        await context.unrouteAll({behavior:"wait"});
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
