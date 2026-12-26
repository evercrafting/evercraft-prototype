const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

(async()=>{
  const {createAppAccount}=await import("../installed-social/auth/app-account.mjs");
  const id="45454545-4545-4545-8545-454545454545";
  let profiles=[],last;
  const verified=createAppAccount({client:{action:async()=>profiles},storage:{getItem:()=>null,removeItem(){}},notify:state=>last=state});
  profiles=[{id,relationship:"friend",discoverable:false}];
  await verified.getStatus();
  assert.equal(verified.snapshot().discoverable,undefined,"other profiles cannot set private indicator");
  profiles=[{id,relationship:"self",display_name:"Test owner",handle:"test_owner",discoverable:false}];
  await verified.getStatus({force:true});
  assert.equal(verified.snapshot().discoverable,false);
  profiles[0].discoverable=true;
  await verified.getStatus({force:true});
  assert.equal(last.discoverable,true,"privacy-only refresh emits a change");
  profiles[0].discoverable=null;
  await verified.getStatus({force:true});
  assert.equal(verified.snapshot().discoverable,undefined,"missing/unknown data does not imply private");
  await verified.signOut();
  assert.equal(verified.snapshot().discoverable,undefined);

  const server=await serveHomeScreen(()=>process.cwd());
  const engine=process.argv[2]==="webkit"?webkit:chromium;
  const browser=await engine.launch(engine===webkit?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    for(const width of engine===webkit?[320,390]:[360,412]){
      const ctx=await browser.newContext({...devices[engine===webkit?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      try{
        await useLocalLibrary(ctx,"Test owner",{profile:{name:"Test owner",bio:"Commander and tokens.",avatar:"./img/profile/ember.webp",banner:"./img/profile/night.webp",bannerCrop:{x:40,y:60,zoom:1.12}}});
        await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
        const page=await ctx.newPage();
        await page.goto(server.base+"#/home",{waitUntil:"commit"});
        await page.getByRole("link",{name:"Profile: Test owner"}).tap();
        await page.getByRole("heading",{name:"Test owner"}).waitFor();
        const main=page.locator(".owner-profile");
        assert.equal(await main.locator(".profile-card").count(),0);
        const banner=main.locator(".profile-banner img");
        await page.waitForFunction(()=>document.querySelector(".owner-profile .profile-banner img")?.naturalWidth);
        assert.equal(await banner.getAttribute("src"),"./img/profile/night.webp");
        const position=await banner.evaluate(el=>({filter:getComputedStyle(el).filter,opacity:getComputedStyle(el).opacity,position:getComputedStyle(el).objectPosition}));
        assert.deepEqual(position,{filter:"none",opacity:"1",position:"40% 60%"});
        const picture=await main.locator(".profile-banner").boundingBox(),avatar=await main.locator(".profile-portrait").boundingBox();
        assert(avatar.y<picture.y+picture.height&&avatar.y+avatar.height>picture.y+picture.height,"avatar overlaps banner");
        const edit=main.getByRole("link",{name:"Edit Profile"});
        const action=await edit.boundingBox();
        assert.deepEqual(await edit.evaluate(e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.borderTopColor,s.borderTopLeftRadius]}),["rgb(31, 31, 31)","rgba(0, 0, 0, 0)","12px"]);
        assert(action.height>=44&&action.width<width/2&&action.x>avatar.x+avatar.width,"compact edit beside avatar");
        const badge=main.locator(".owner-profile-private");
        assert.equal(await badge.isVisible(),false,"local/guest profile does not claim server privacy");
        await page.evaluate(()=>{
          const api=window.EvercraftAccount||= {snapshot:()=>({state:'signed-out'}),localAccess:()=>true};
          const original=api.snapshot;
          api.snapshot=()=>({...original(),state:"signed-in",handle:"test_owner",discoverable:false});
          window.dispatchEvent(new Event("evercraft:account-changed"));
        });
        await main.getByText("Private profile",{exact:true}).waitFor();
        await main.getByText("@test_owner",{exact:true}).waitFor();
        if(process.env.EVERCRAFT_QA_SCREENSHOTS)await page.screenshot({path:"/tmp/ec-owner-profile-"+engine.name()+"-"+width+".png"});
        for(const state of [{state:"signed-in",discoverable:true},{state:"signed-in"},{state:"signed-out",discoverable:false}]){
          await page.evaluate(state=>{
            window.EvercraftAccount.snapshot=()=>state;
            window.dispatchEvent(new Event("evercraft:account-changed"));
          },state);
          assert.equal(await badge.isVisible(),false,"badge clears for "+JSON.stringify(state));
        }
        await edit.tap();
        await page.locator(".profile-edit-preview").waitFor();
        assert.equal(await page.locator(".owner-profile").count(),0);
      }finally{await ctx.close()}
    }
    console.log("PASS owner Profile artwork, avatar/identity layout, edit navigation and privacy display: "+engine.name());
  }finally{await browser.close();await server.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
