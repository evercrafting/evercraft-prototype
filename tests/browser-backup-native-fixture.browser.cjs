const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const present=require("./fixtures/viewer-printings.json").find(c=>c.name==="Sol Ring");
const faceId="22345678-1234-1234-1234-123456789012";
const art="https://cards.scryfall.io/art_crop/back/2/2/"+faceId+".jpg";
const cover={...present,id:faceId,set:"qa",collector_number:"17",image_uris:undefined,
  card_faces:[{name:"Fixture front",image_uris:{art_crop:art.replace("/back/","/front/")}},
    {name:"Fixture back",artist:"Fixture artist",image_uris:{art_crop:art}}]};
const backup={format:"evercraft-browser-backup",version:1,data:{cards:{},decks:{
  unsupported:{name:"Do not import",cmd:[],cards:{plains:1}},
  old:{name:"Private restore fixture",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"sol-ring":1,plains:30},
    pr:{"sol-ring":{id:present.id,set:present.set,cn:present.collector_number,finish:"foil"}},
    cover:{s:"sol-ring",printingId:faceId,art,col:"#121212"},notes:[]}
}}};
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const installed of (wk?[false,true]:[false])){
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
      await useLocalLibrary(ctx,"Synthetic backup restore");
      if(installed)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
      const unexpected=[];
      await ctx.route(u=>u.origin!==new URL(host.base).origin,async r=>{
        const url=new URL(r.request().url());
        if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection"){
          const ids=r.request().postDataJSON()?.identifiers;
          return r.fulfill({json:{data:(ids||[]).some(x=>x.id===present.id)?[present]:[]}});
        }
        if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/"+faceId)return r.fulfill({json:cover});
        if(r.request().method()!=="GET")unexpected.push([r.request().method(),url.hostname]);
        return r.abort();
      });
      const p=await ctx.newPage();p.setDefaultTimeout(15000);
      const storage=()=>p.evaluate(()=>JSON.parse(localStorage.ec5));
      const privateRows=s=>Object.values(s.decks||{}).filter(d=>d.restoreFingerprint);
      const select=async()=>{
        await p.goto(host.base+"#/settings");
        await p.getByRole("link",{name:/^Backup & restore/}).click();
        const chooser=p.waitForEvent("filechooser");
        await p.getByRole("button",{name:/^Restore a private deck copy/}).tap();
        await (await chooser).setFiles({name:"test-only-restore.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
        await p.getByText("1 deck couldn’t be restored and isn’t listed.",{exact:true}).waitFor();
        await p.getByRole("button",{name:/^Private restore fixture/}).tap();
      };
      await select();
      await p.waitForURL(/#\/deck\/i/);
      const saved=await storage();let rows=privateRows(saved);
      assert.equal(rows.length,1);assert.equal(rows[0].visibility,"private");
      assert.equal(rows[0].pr["sol-ring"].id,present.id);assert.equal(rows[0].pr["sol-ring"].finish,"foil");
      assert.equal(rows[0].cover.art,art);
      const firstId=rows[0].id;
      await select();
      await p.locator(".ec-notice-detail").getByText("A private copy of this backup is already in your saved decks.",{exact:true}).waitFor();
      assert.equal(privateRows(await storage()).length,1);
      // Seed a previously edited synthetic copy, then reload before opening its next import.
      await p.evaluate(id=>{
        const data=JSON.parse(localStorage.ec5);
        data.decks[id].cards.plains=31;
        localStorage.setItem("ec5",JSON.stringify(data));
      },firstId);
      await p.reload();
      await select();await p.waitForURL(/#\/deck\/i/);
      rows=privateRows(await storage());assert.equal(rows.length,2);
      assert.equal(rows.find(d=>d.id===firstId).cards.plains,31);
      assert.equal(rows.find(d=>d.id!==firstId).cards.plains,30);
      assert.deepEqual(unexpected,[]);
      console.log(wk?"WebKit":"Chromium",installed?"installed-style":"browser","PASS mixed synthetic restore, exact separate cover, private copies, intact retry and edited copy");
      await ctx.close();
    }
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
