const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const root=process.cwd(),url="https://evercrafting.github.io/evercraft-prototype/";
const broker="https://evercraft-owner-social.evercraft-app.workers.dev";
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2"};
const uuid=n=>"30000000-0000-4000-8000-"+String(n).padStart(12,"0");
const self={id:uuid(1),relationship:"self",display_name:"Fixture Account Player",handle:"registered_player",bio:"Shared fixture bio."};
const friend={id:uuid(2),relationship:"friend",display_name:"Fixture Friend",handle:"fixture_friend",bio:"Friend bio."};
const stranger={id:uuid(3),relationship:"none",display_name:"Fixture Stranger",handle:"fixture_stranger",bio:"Searchable player bio."};
const privateFields={email:"hidden@example.invalid",provider:"private-provider",decks:["Private fixture deck name"]};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
  for(const device of ["iPhone 13","Pixel 7"]){
   const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
   await context.addInitScript(({device})=>{
    if(device==="iPhone 13")Object.defineProperty(navigator,"standalone",{value:true});
    else {const own=matchMedia.bind(window);window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:own(q);}
    localStorage.setItem("evercraft:installed-pilot:v1:session",JSON.stringify({access:"a".repeat(43),expires:Date.now()+3600000}));
    if(!localStorage.ec5)localStorage.ec5=JSON.stringify({profile:{name:"Device Player",bio:"Device-only bio."},decks:{fixture:{id:"fixture",name:"Private fixture deck name",kind:"sample",cmd:["gandalf-the-white"],cards:{plains:10},pr:{},runs:[],status:"complete",newAt:{},created:1,edited:1,opened:1,visibility:"private",audiences:{friends:false,pods:[],discover:false}}}});
   },{device});
   const writes=[];
   await context.route("**/*",async route=>{
    const request=route.request(), target=new URL(request.url()), base=new URL(url);
    if(target.origin===new URL(broker).origin&&target.pathname==="/account/social/action"){
     const headers={"access-control-allow-origin":base.origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"authorization, content-type","cache-control":"private, no-store"};
     if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
     const body=request.postDataJSON(), action=body.action;
     if(!action.endsWith(".read")&&!["friends.ownCode","friends.find"].includes(action))writes.push(body);
     let data=[];
     if(action==="profile.read")data=[{...(body.peer?friend:self),...privateFields}];
     if(action==="friends.read")data=[friend];
     if(action==="friends.ownCode")data="AB12CD34EF56";
     if(action==="friends.find")data=[{...stranger,...privateFields}];
     return route.fulfill({status:200,headers,json:{data}});
    }
    if(target.origin!==base.origin||!target.pathname.startsWith(base.pathname))return route.abort();
    const file=path.resolve(root,target.pathname.slice(base.pathname.length)||"index.html");
    if(!file.startsWith(root+"/")||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
    return route.fulfill({path:file,contentType:mime[path.extname(file)]||"application/octet-stream"});
   });
   const page=await context.newPage(),errors=[];
   page.on("pageerror",error=>errors.push(error.message));
   await page.goto(url+"#/profile");
   const profile=page.locator("[data-evercraft-player-profile]");
   await profile.getByRole("heading",{name:self.display_name,exact:true}).waitFor();
   assert.equal(await profile.getByRole("heading",{level:1}).count(),1);
   await profile.getByText("@registered_player",{exact:true}).waitFor();
   await profile.getByRole("region",{name:"About"}).getByText(self.bio,{exact:true}).waitFor();
   assert.equal(await profile.getByText("Device-only bio.",{exact:true}).isVisible(),false);
   assert.equal(await profile.getByText(privateFields.email,{exact:true}).count(),0);
   assert.equal(await profile.getByText(privateFields.decks[0],{exact:true}).count(),0);
   const geometry=await profile.evaluate(el=>{
    const loc=sel=>el.querySelector(sel).getBoundingClientRect();
    const shell=loc(".player-profile-hero"),banner=loc(".profile-banner"),avatar=loc(".profile-portrait");
    return {width:banner.width-shell.width,overlap:banner.bottom-avatar.top,left:avatar.left-shell.left};
   });
   assert(Math.abs(geometry.width)<=1&&geometry.overlap>20&&geometry.left<30,JSON.stringify(geometry));
   await profile.getByRole("link",{name:"Edit Profile",exact:true}).click();
   await page.waitForURL(u=>u.hash==="#/profile/edit");
   await page.getByRole("button",{name:"Edit banner"}).waitFor();
   await page.getByRole("button",{name:"Edit profile photo"}).waitFor();
   await page.goto(url+"#/home");
   await page.getByRole("button",{name:"Open menu"}).first().click();
   await page.getByRole("link",{name:"Social",exact:true}).click();
   const social=page.locator("#staging-friends");
   const deck=await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.fixture));
   await social.getByRole("button",{name:"Fixture Friend",exact:true}).click();
   let player=social.getByRole("region",{name:"Player profile"});
   await player.getByRole("heading",{name:friend.display_name}).waitFor();
   await player.getByText("@fixture_friend",{exact:true}).waitFor();
   await player.getByRole("region",{name:"About"}).getByText(friend.bio,{exact:true}).waitFor();
   await player.getByRole("button",{name:"Message",exact:true}).waitFor();
   assert.equal(await player.getByRole("link",{name:"Edit Profile"}).count(),0);
   assert.equal(await player.getByText(privateFields.email).count(),0);
   await social.getByRole("button",{name:"Back to Evercraft"}).click();
   await page.waitForURL(u=>u.hash==="#/home");
   await page.getByRole("button",{name:"Open menu"}).first().click();
   await page.getByRole("link",{name:"Social",exact:true}).click();
   await social.getByRole("button",{name:"Add a friend",exact:true}).click();
   await social.getByRole("textbox",{name:"Friend code, link, or @username"}).fill("@fixture_stranger");
   await social.getByRole("button",{name:"Preview profile",exact:true}).click();
   player=social.getByRole("region",{name:"Player profile"});
   await player.getByRole("heading",{name:stranger.display_name}).waitFor();
   await player.getByRole("button",{name:"Send request",exact:true}).waitFor();
   assert.equal(await player.getByRole("button",{name:"Message",exact:true}).count(),0);
   assert.equal(await player.getByText(privateFields.email).count(),0);
   assert.deepEqual(writes,[]);
   assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.fixture)),deck);
   assert.deepEqual(errors,[]);
   await context.close();
   console.log(device+" self profile, existing Edit flow, verified friend and lookup preview passed.");
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
