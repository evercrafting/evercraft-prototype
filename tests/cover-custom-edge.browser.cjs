const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const coverId="ba149706-cd17-4da6-8403-ccfe2d6cb437";
const source="https://cards.scryfall.io/art_crop/front/b/a/"+coverId+".jpg?1783940743";
const supplied=process.env.EVERCRAFT_AVACYN_ART;
// Offline runs use deterministic clean edge columns. Rendered-art acceptance
// can supply the matching public Scryfall source master, never a private screenshot.
const offline='<svg xmlns="http://www.w3.org/2000/svg" width="616" height="452"><defs><linearGradient id="art"><stop stop-color="#9a7560"/><stop offset="1" stop-color="#bb9659"/></linearGradient></defs><path fill="url(#art)" d="M0 0h616v452H0z"/><path fill="#d5b467" d="M560 0h56v452h-56z"/><ellipse cx="305" cy="132" rx="56" ry="68" fill="#e3cca9"/></svg>';
const matcher=url=>url.href===source;
const legacy={x:-2,y:2,zoom:.66,position:"legacy"};
const makeDeck=(id,opened,crop)=>({id,name:id,kind:"built",status:"draft",opened,cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,plains:12},
  pr:{},runs:[],cover:{art:source,n:"Avacyn, Angel of Hope",artist:"Jason Chan",...crop},visibility:"private"});
(async()=>{
  const host=await serveHomeScreen(()=>process.env.EVERCRAFT_COVER_BASELINE||process.cwd());
  const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const width of [320,390]){
      const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      const opened=Date.now();
      await useLocalLibrary(ctx,"Cover QA",{decks:{
        pinned:makeDeck("pinned",opened,{}),"cover-old":makeDeck("cover-old",opened-1000,legacy),"cover-new":makeDeck("cover-new",opened-2000,{})},pins:["pinned"]});
      await ctx.route(matcher,route=>route.fulfill(supplied?
        {body:fs.readFileSync(supplied),contentType:"image/jpeg",headers:{"access-control-allow-origin":"*"}}:
        {body:offline,contentType:"image/svg+xml",headers:{"access-control-allow-origin":"*"}}));
      const hostOrigin=new URL(host.base).origin;
      await ctx.route(url=>url.origin!==hostOrigin&&!matcher(url),route=>route.abort());
      const page=await ctx.newPage(),errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      const geometry=async (clip,img,mode)=>{
        await clip.scrollIntoViewIfNeeded();
        await img.evaluate(el=>el.decode());
        if(!process.env.EVERCRAFT_COVER_BASELINE)
          await img.locator('xpath=self::*[@data-commander-painted="1"]').waitFor();
        const dim=await img.evaluate(el=>{
          const p=el.getBoundingClientRect(),c=el.parentElement.classList.contains("recent-deck")?p:el.parentElement.getBoundingClientRect(), tile=el.closest(".dtile")?.getBoundingClientRect();
          const s=getComputedStyle(el), a=el.naturalWidth/el.naturalHeight;
          return {src:el.src,w:p.width,h:p.height,aspect:a,full:[c.left-p.left,p.right-c.right,c.top-p.top,p.bottom-c.bottom],
            tileSlack:tile?[c.left-tile.left,tile.right-c.right]:null,filter:s.filter,fit:s.objectFit,painted:el.dataset.commanderPainted,
            exact:el.dataset.commanderFrame,crop:el.dataset.commanderCrop,clip:s.clipPath};
        });
        assert.equal(dim.src,source,mode+" must retain the chosen exact cover URL");
        assert.equal(dim.filter,"none","cover artwork itself must remain sharp");
        assert(dim.full.every(x=>x>=-1),mode+" exposed a gutter in its clipping area: "+JSON.stringify(dim));
        assert(!dim.tileSlack||dim.tileSlack.every(x=>x<=1.1),mode+" clip itself ends before the tile perimeter: "+JSON.stringify(dim));
        if(dim.fit==="fill")assert(Math.abs(dim.w/dim.h-dim.aspect)<.015,mode+" image proportions changed");
        if(!process.env.EVERCRAFT_COVER_BASELINE){
          assert.equal(dim.exact,"front:"+coverId+":1783940743");
          assert.equal(dim.crop,undefined,"legacy transforms stay stored but cannot detach the image edge");
          assert.equal(dim.clip,"none","the source illustration has no authored crop window");
        }
        const shot=await clip.screenshot({scale:"css",...(process.env.EVERCRAFT_COVER_OUTPUT?{
          path:process.env.EVERCRAFT_COVER_OUTPUT+"/"+engine+"-"+width+"-"+mode+".png"}:{})});
        // Decode our disposable rendered fixture, including layer clipping and
        // compositing. The border and high-contrast action area are not samples.
        dim.edge=await page.evaluate(async ({png,recent})=>{
          const image=new Image();
          image.src="data:image/png;base64,"+png;
          await image.decode();
          const canvas=document.createElement("canvas"), ctx=canvas.getContext("2d",{willReadFrequently:true});
          canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;ctx.drawImage(image,0,0);
          const probe=document.createElement("span");probe.style.color=recent?"var(--panel)":"var(--bg2)";probe.hidden=true;
          document.body.append(probe);
          const surface=getComputedStyle(probe).color.match(/[\d.]+/g).slice(0,3).map(Number);
          probe.remove();
          const right=canvas.width-7;
          return [.18,.30,.42,.54,.62].map(r=>{
            const rgb=[...ctx.getImageData(right,Math.floor(canvas.height*r),1,1).data].slice(0,3);
            return {rgb,distance:Math.hypot(...rgb.map((c,i)=>c-surface[i]))};
          });
        },{png:shot.toString("base64"),recent:mode.startsWith("recent")});
        assert(dim.edge.filter(x=>x.distance>28).length>=2,mode+" right pixels are flat charcoal: "+JSON.stringify(dim.edge));
        return dim;
      };
      await page.goto(host.base+"#/decks");
      for(const kind of ["old","new"]){
        const tile=page.locator("#dt-cover-"+kind);
        await tile.locator(".dt-cr").filter({hasText:/Art by Jason Chan/}).waitFor();
        const info=await geometry(tile,tile.locator(".deck-tile-art>img"),"library-"+kind);
        console.log(engine,width,"library-"+kind,JSON.stringify(info));
      }
      await page.locator('a[href="#/home"]').first().tap();
      for(const kind of ["old","new"]){
        const recent=page.locator("#recent-cover-"+kind);
        const art=recent.locator(".recent-deck-art");
        const image=recent.locator("img");
        const info=await geometry(await art.count()?art:image,image,"recent-"+kind);
        console.log(engine,width,"recent-"+kind,JSON.stringify(info));
      }
      const retained=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks["cover-old"].cover);
      for (const [key,value] of Object.entries(legacy))assert.equal(retained[key],value);
      assert.deepEqual(errors,[]);
      await ctx.close();
    }
  }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
