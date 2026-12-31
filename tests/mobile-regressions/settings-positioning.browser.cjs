// Settings and shared positioning: contained content, aligned columns and full metadata.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {visitTestRoute,assertSameDocumentVisits}=require('../support/same-document-route.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));
for(const d of Object.values(fixture.decks))d.kind="personal";
const profiles=engine==="webkit"?[
 {name:"iPhone SE",device:"iPhone SE"},
 {name:"iPhone 15 Pro Max",device:"iPhone 15 Pro Max"},
 {name:"landscape",device:"iPhone 15 landscape"},
 {name:"desktop"}
]:[
 {name:"320 Android",device:"Galaxy S8",width:320,height:640},
 {name:"Pixel 7",device:"Pixel 7"},
 {name:"landscape",device:"Pixel 7 landscape"},
 {name:"desktop"}
];

(async()=>{
 const host=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const profile of profiles){
   if(process.env.EVERCRAFT_POSITION_PROFILE&&process.env.EVERCRAFT_POSITION_PROFILE!==profile.name)continue;
   const opts=profile.device?{...devices[profile.device]}:{viewport:{width:1280,height:900}};
   if(profile.width)opts.viewport={width:profile.width,height:profile.height};
   const context=await browser.newContext({...opts,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Positioning QA",fixture);
    await context.route("**/*",r=>{
     const u=new URL(r.request().url());
     if(u.origin===new URL(host.base).origin||u.protocol==="data:"||u.protocol==="blob:")return r.continue();
     // Aborting the Scryfall collection POST makes WebKit surface an uncaught
     // access-control pageerror. Answer that endpoint with deterministic JSON
     // and CORS headers; other external requests stay aborted.
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/collection"){
      const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":r.request().headers()["access-control-request-headers"]||"accept, content-type", "cache-control":"no-store"};
      if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
      return r.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify({object:"list",data:[],not_found:[],has_more:false})});
     }
     return r.abort();
    });
    const page=await context.newPage();page.setDefaultTimeout(10000);
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    const label=engine+" "+profile.name+": ";
    async function open(route,selector){
     await visitTestRoute(page,host.base+route,{waitUntil:"domcontentloaded"});
     await page.locator(selector).first().waitFor({state:"visible"});
     for(const name of ["Continue as guest","Not now"]){
      const b=page.getByRole("button",{name,exact:true});
      if(await b.isVisible())await b.click();
     }
     await page.evaluate(()=>document.fonts.ready);
     await page.waitForTimeout(150);
    }
    async function contained(){
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,label+"page does not overflow");
    }

    for(const sub of ["","account","deck","notifications","privacy","experience","recovery","resources","about"]){
     await open("#/settings"+(sub?"/"+sub:""),".settings-hub");
     const data=await page.locator(".settings-hub").evaluate(root=>{
      const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden"&&!e.closest("[hidden],details:not([open]) > :not(summary)");
      const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      return {
       root:box(root),
       groups:[...root.querySelectorAll(".settings-group")].filter(visible).map(box),
       controls:[...root.querySelectorAll("a,button,label.ec-switch-row")].filter(visible).map(e=>({...box(e),text:e.textContent.trim().slice(0,60)}))
      };
     });
     assert.ok(data.root.left>=-1&&data.root.right<=opts.viewport.width+1,label+sub+" settings inside viewport");
     for(const c of data.controls)
       assert.ok(c.left>=data.root.left-1&&c.right<=data.root.right+1,label+sub+" control inside settings "+JSON.stringify(c));
     for(let i=1;i<data.groups.length;i++){
       const a=data.groups[i-1],b=data.groups[i];
       assert.ok(Math.abs(a.left-b.left)<=1&&Math.abs(a.right-b.right)<=1,label+sub+" settings groups share edges "+JSON.stringify(data.groups));
       assert.ok(b.top>=a.bottom-1,label+sub+" settings groups do not overlap");
     }
     await contained();
     if(sub==="deck"){
      const budget=page.locator(".settings-budget");
      assert.equal(await budget.locator("legend").evaluate(e=>getComputedStyle(e).fontSize),"17px",label+"budget title");
      assert.equal(await budget.locator("#settings-budget-detail").evaluate(e=>getComputedStyle(e).fontSize),"15px",label+"budget description");
     }
     if(sub==="privacy"){
      const summary=page.locator(".settings-hub details.settings-note>summary").first();
      assert.ok((await summary.boundingBox()).height>=44,label+"privacy disclosure target");
      await summary.click();
      assert.equal(await summary.evaluate(e=>e.parentElement.open),true);
      await contained();
     }
     if(sub==="about"){
      const copy=page.locator(".settings-copy-diagnostics");
      assert.ok((await copy.boundingBox()).height>=44,label+"copy diagnostics target");
     }
    }

    await open("#/list/gandalf","#listmain");
    const options=page.locator('[data-a="decklist-organize"]').filter({visible:true}).first();
    await options.click();
    const sheet=page.locator(".decklist-option-sheet");
    await sheet.waitFor({state:"visible"});
    const layout=await sheet.evaluate(e=>{
      const box=n=>{const r=n.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height};};
      return {
       columns:[...e.querySelectorAll(".decklist-option-columns>div")].map(c=>[c.querySelector("h4"),...c.querySelectorAll(".decklist-option-rows>*")].map(box)),
       footer:[...e.querySelectorAll(".decklist-option-footer>.btn")].map(box),
       footerBox:box(e.querySelector(".decklist-option-footer"))
      };
    });
    assert.equal(layout.columns.length,2,label+"decklist option columns");
    const [a,b]=layout.columns;
    for(let i=0;i<Math.min(a.length,b.length);i++){
      assert.ok(Math.abs(a[i].top-b[i].top)<=1&&Math.abs(a[i].height-b[i].height)<=1,
        label+"decklist option rows align "+JSON.stringify(layout.columns));
      assert.ok(a[i].right<=b[i].left+1,label+"decklist option columns do not overlap");
    }
    assert.equal(layout.footer.length,3,label+"decklist footer actions");
    const [f1,f2,f3]=layout.footer;
    assert.ok(Math.abs(f1.top-f2.top)<=1&&Math.abs(f1.width-f2.width)<=1,label+"equal decklist footer actions");
    assert.ok(f2.left>=f1.right&&f3.top>=Math.max(f1.bottom,f2.bottom),label+"decklist footer gaps");
    for(const f of layout.footer)assert.ok(f.left>=layout.footerBox.left-1&&f.right<=layout.footerBox.right+1,label+"footer action contained");

    await page.keyboard.press("Escape");
    await open("#/list/gandalf","#listmain");
    await page.locator("#sec-Tokens .tk").first().waitFor({state:"attached"});
    const tokens=await page.locator("#sec-Tokens .tk").evaluateAll(es=>es.map(e=>{
      const r=e.getBoundingClientRect(),caption=e.querySelector(".tk-t b");
      const stats=caption?.querySelector(".n");
      const q=stats?.getBoundingClientRect();
      return {name:e.dataset.tokenName,top:r.top+scrollY,bottom:r.bottom+scrollY,left:r.left,right:r.right,height:r.height,
        stats:q?{top:q.top+scrollY,bottom:q.bottom+scrollY,left:q.left,right:q.right}:null,
        clipped:!caption||caption.scrollWidth>caption.clientWidth+1||caption.scrollHeight>caption.clientHeight+1};
    }));
    assert.ok(tokens.length>0,label+"decklist tokens present");
    for(const t of tokens){
      assert.equal(t.clipped,false,label+"token name and stats fully visible "+JSON.stringify(t));
      if(t.stats)assert.ok(t.stats.top>=t.top-1&&t.stats.bottom<=t.bottom+1&&t.stats.left>=t.left-1&&t.stats.right<=t.right+1,
        label+"token stats contained "+JSON.stringify(t));
      for(const other of tokens){
        if(Math.abs(t.top-other.top)<=1)
          assert.ok(Math.abs(t.height-other.height)<=1,label+"token tiles in a row have equal heights");
        assert.ok(Math.abs(t.height-other.height)<=1,label+"token tiles across rows have equal heights "+JSON.stringify([t.height,other.height]));
      }
    }

    await open("#/import",".import-deck");
    const extra=page.locator(".import-extras>summary");
    await extra.click();
    const chips=await page.locator(".import-extras .chips button").evaluateAll(es=>es.map(e=>{
      const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();
      return {text:e.textContent.trim(),width:r.width,left:r.left,right:r.right,parentLeft:p.left,parentRight:p.right,
        scrollWidth:e.scrollWidth,clientWidth:e.clientWidth};
    }));
    assert.ok(chips.length>0,label+"import examples present");
    for(const c of chips){
      assert.ok(c.left>=c.parentLeft-1&&c.right<=c.parentRight+1&&c.scrollWidth<=c.clientWidth+1,
        label+"import example contained "+JSON.stringify(c));
    }

    await open("#/new/precons",".precon-release");
    const card=page.locator(".precon-release").first();
    const details=card.locator(".release-details>summary");
    await details.click();
    const precon=await card.evaluate(e=>{
      const a=e.getBoundingClientRect();
      const items=[...e.querySelectorAll(".release-heading>h3,.release-status,.magic-product-meta>*,.release-reminder,.release-details")]
       .filter(n=>n.getClientRects().length&&getComputedStyle(n).display!=="none");
      const row=items.map(n=>{let left,right,top,bottom;
       const r=n.getBoundingClientRect();
       ({left,right,top,bottom}=r);
       // Wide cards reserve space for the status in the heading's bottom padding.
       // Compare the rendered heading text, not that reserved padding.
       if(n.matches(".release-heading>h3,.release-status")){
        const range=document.createRange();range.selectNodeContents(n);
        const walker=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);
        const rects=[];
        while(walker.nextNode()){
         const t=walker.currentNode;
         if(!t.textContent.trim())continue;
         range.selectNodeContents(t);
         rects.push(...[...range.getClientRects()].filter(q=>q.width>1&&q.height>1));
        }
        if(rects.length){
         left=Math.min(...rects.map(q=>q.left));right=Math.max(...rects.map(q=>q.right));
         top=Math.min(...rects.map(q=>q.top));bottom=Math.max(...rects.map(q=>q.bottom));
        }
       }
       return {name:n.className||n.textContent.trim(),left,right,top,bottom};});
      return {card:{left:a.left,right:a.right,top:a.top,bottom:a.bottom},items:row,open:e.querySelector(".release-details").open};
    });
    assert.equal(precon.open,true,label+"precon details opened");
    for(const item of precon.items)
      assert.ok(item.left>=precon.card.left-1&&item.right<=precon.card.right+1&&item.bottom<=precon.card.bottom+1,
        label+"precon content contained "+JSON.stringify(precon));
    for(let i=0;i<precon.items.length;i++)for(let j=i+1;j<precon.items.length;j++){
      const x=precon.items[i],y=precon.items[j];
      const overlapX=Math.min(x.right,y.right)-Math.max(x.left,y.left);
      const overlapY=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top);
      assert.ok(overlapX<=1||overlapY<=1,label+"precon content overlaps "+JSON.stringify([x,y]));
    }

    await open("#/profile/edit","#pfbio");
    await contained();
    await open("#/home","#app main");
   await page.evaluate(async cards=>{
    const mod=await import('/collections/binder-preview.mjs');
    if(!document.querySelector('link[href*="collections/binder-preview.css"]')){
      const link=document.createElement('link');link.rel='stylesheet';link.href='/collections/binder-preview.css';
      document.head.append(link);await new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=reject;});
    }
    const main=document.createElement('main');main.className='screen collections-page';
    const host=document.createElement('div');host.id='collections-preview';main.append(host);
    document.querySelector('#app main').replaceWith(main);
    const unique=[...new Map(cards.map(c=>[c.id,c])).values()];
    const metadata=new Map(unique.map(c=>[c.id,{
      id:c.id,name:c.name,set:c.set,collector_number:c.collector_number,lang:c.lang||'en',
      oracle_id:c.oracle_id,games:['paper'],finishes:['nonfoil',...(c.finishes||[]).filter(f=>f!=='nonfoil')],image:'/img/sol-ring-lg.webp'
    }]));
    const inventory={version:1,binders:[{id:'favorites',name:'Secrets of Strixhaven Mystical Archive Commander Collection'}],
      cards:unique.map((c,i)=>({printing:c.id,oracle:c.oracle_id,set:c.set,collector:c.collector_number,language:c.lang||'en',
       finish:'nonfoil',quantity:i%2+1,binder:null,condition:'NM'}))};
    const api={exportSnapshot:async()=>inventory,read:async()=>inventory,describe:id=>metadata.get(id),quoteExact:()=>null,assertCurrent(){},
      search:async()=>[],openExactCard(){},prepare:async()=>{throw Error('read only')}};
    await mod.mountBinderPreview(host,api);
    await document.fonts.ready;
    await document.fonts.ready;
   },JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/viewer-printings.json"),"utf8")));
    const filters=page.locator("#collections-preview .collection-filters>summary");
    if(await filters.count())await filters.click();
    const collection=await page.locator("#collections-preview").evaluate(e=>{
      const box=n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=="hidden";
      return {
        root:box(e),
        headings:[...e.querySelectorAll(".collection-workspace-actions h2,.collection-portability>summary")].map(n=>getComputedStyle(n).fontSize),
        binders:[...e.querySelectorAll(".collection-binder-nav button")].filter(visible).map(box),
        fields:[...e.querySelectorAll(".collection-workspace-actions form>label>input")].filter(visible).map(n=>({...box(n),parent:box(n.parentElement),font:parseFloat(getComputedStyle(n).fontSize)})),
        bindersScroll:["auto","scroll"].includes(getComputedStyle(e.querySelector(".collection-binder-nav")).overflowX),
        pages:[...e.querySelectorAll('nav[aria-label="Binder pages"]>*')].filter(visible).map(box)
      };
    });
    assert.deepEqual(collection.headings,["22px","22px"],label+"collection section headings");
    assert.ok(collection.fields.length>0,label+"collection form fields present");
    for(const f of collection.fields){
      assert.ok(f.font>=16,label+"collection input font");
      assert.ok(Math.abs(f.left-f.parent.left)<=1&&Math.abs(f.right-f.parent.right)<=1,label+"collection input fills its field "+JSON.stringify(f));
    }
    for(const items of [collection.binders,collection.pages]){
      for(let i=0;i<items.length;i++){
        const a=items[i];
        // Additional binders remain reachable by scrolling the binder rail.
        if(items===collection.binders&&collection.bindersScroll){
          assert.ok(a.width<=collection.root.width*.8+1,label+"binder button width "+JSON.stringify(a));
        }else{
          assert.ok(a.left>=collection.root.left-1&&a.right<=collection.root.right+1,label+"collection control contained "+JSON.stringify(a));
        }
        for(let j=i+1;j<items.length;j++){
          const b=items[j];
          const x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
          assert.ok(x<=1||y<=1,label+"collection controls do not overlap "+JSON.stringify(items));
        }
      }
    }
    assert.ok(collection.binders.length>=2&&collection.pages.length===3,label+"binder and pagination controls present");
    assert.ok(Math.abs(collection.binders[0].left-collection.fields[0].left)<=1,label+"first binder aligns with collection rail "+JSON.stringify(collection));
    for(const b of collection.binders)for(const other of collection.binders){
      if(Math.abs(b.top-other.top)<b.height/2)
        assert.ok(Math.abs(b.top-other.top)<=1&&Math.abs(b.height-other.height)<=1,label+"binder buttons aligned "+JSON.stringify(collection.binders));
    }
    await contained();
    await assertSameDocumentVisits(page,1,label);
    assert.deepEqual(errors,[],label+"page errors");
    console.log(label+"settings and positioning passed");
   }finally{await context.close();}
  }
 }finally{if(browser)await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
