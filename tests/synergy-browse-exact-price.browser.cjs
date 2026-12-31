const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

const warren="b334e4c6-d316-4141-8889-f95afcc04701";
const cemetery="9008e94a-cfec-473f-ae75-57586e45098d";
const quotes=[
  {id:warren,name:"Warren Soultrader",games:["paper"],finishes:["foil"],prices:{usd:"1.23",usd_foil:"18.74"}},
  {id:cemetery,name:"Cemetery Reaper",games:["paper"],finishes:["nonfoil"],prices:{}},
];

(async()=>{
  const server=await serveHomeScreen(()=>process.env.EC_SYNERGY_BASE||process.cwd());
  const isWebkit=process.env.EC_WEBKIT==="1";
  const browser=await (isWebkit?webkit:chromium).launch(isWebkit?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices[isWebkit?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Synergy pricing", {});
    const seen=new Map();
    await context.route(url=>url.origin!==new URL(server.base).origin,async route=>{
      const url=new URL(route.request().url());
      const headers={"access-control-allow-origin":"*", "access-control-allow-methods":"POST, GET, OPTIONS", "access-control-allow-headers":"content-type,accept"};
      if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection"){
        const ids=(route.request().postDataJSON().identifiers||[]).map(row=>row.id).filter(Boolean);
        for(const id of ids)seen.set(id,(seen.get(id)||0)+1);
        const data=quotes.filter(row=>ids.includes(row.id));
        return route.fulfill({headers,json:{data,not_found:ids.filter(id=>!data.some(row=>row.id===id)).map(id=>({id}))}});
      }
      if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp"),contentType:"image/webp"});
      return route.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(server.base+"#/analysis/gisa");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:55000});
    // Exercise an art-only edition without its catalog UUID/finish: keep the
    // analysis real; only simulate the missing printing metadata on the row.
    await page.evaluate(()=>{
      for(const slug of ["warren-soultrader","cemetery-reaper"]){
      const card=window.EC5.cards[slug];
      if(card){delete card.sid;delete card.remote;delete card.fin;card.usd=1.23}
      }
    });
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    await page.getByRole("button",{name:/Browse all synergies/}).click();
    const sheet=page.getByRole("dialog",{name:"Browse all synergies"});
    const tile=name=>sheet.locator('[data-synergy-name="'+name+'"]');
    const verify=async()=>{
      await tile("Warren Soultrader").getByText("$18.74",{exact:true}).waitFor({timeout:12000});
      assert.equal(await tile("Warren Soultrader").getByText("$1.23",{exact:true}).count(),0,"do not substitute the nonfoil amount");
      await tile("Cemetery Reaper").getByText("Price unavailable",{exact:true}).waitFor({timeout:12000});
    };
    await verify();
    assert((await tile("Warren Soultrader").locator("img").getAttribute("src")).includes(warren),"displayed art and quote use the same UUID");
    assert.equal(await page.getByRole("dialog",{name:"Card viewer"}).count(),0,"no viewer open needed for quote");
    await sheet.getByRole("button",{name:"List view",exact:true}).click();
    await verify();
    await sheet.getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("button",{name:/Browse all synergies/}).click();
    await verify();
    assert.deepEqual([seen.get(warren),seen.get(cemetery)],[1,1],"shared queue and cached prices deduplicate exact requests");
    assert.deepEqual(errors,[]);
    console.log((isWebkit?"WebKit":"Chromium")+": Browse All Synergies exact art and finish, honest missing amount, both layouts, reopen and dedup PASS");
  }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
