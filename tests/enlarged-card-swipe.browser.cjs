const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const path=require("node:path");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8956/";
const device=process.env.EC_SWIPE_DEVICE||"iPhone 13";
const art=path.resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp");

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
    await useLocalLibrary(context);
    await context.addInitScript(()=>{
      window.cardMotion=[];
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(keyframes,...options){
        if(this.classList.contains("lb-img"))window.cardMotion.push({name:this.alt,keyframes});
        return animate.call(this,keyframes,...options);
      };
    });
    await context.route(url=>url.origin!==new URL(base).origin,route=>
      new URL(route.request().url()).hostname==="cards.scryfall.io"
        ?route.fulfill({path:art,contentType:"image/webp"}):route.abort());
    const page=await context.newPage();
    const pageErrors=[];
    page.on("pageerror",err=>pageErrors.push(err.message));
    await page.goto(base+"?test=#/list/gisa");
    await page.locator(".gc button.open").first().tap();
    await page.locator(".viewer .slot:not(.side) .slide").tap();
    const lightbox=page.locator(".lb");
    await lightbox.waitFor();
    const cdp=await context.newCDPSession(page);
    const state=()=>page.evaluate(()=>{const v=window.__ec.LB();return {i:v.i,name:v.img.alt}});
    async function swipe(dx,dy=0,hold=0){
      const x=Math.round((await page.viewportSize()).width/2-dx/2);
      const y=Math.round((await page.viewportSize()).height/2-dy/2);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let step=1;step<=4;step++){
        await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+dx*step/4,y:y+dy*step/4}]});
      }
      if(hold)await page.waitForTimeout(hold);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    const ready=offset=>page.waitForFunction(offset=>{
      const v=window.__ec.LB();
      return v.neighbors.get(v.i+offset)?.decoded;
    },offset);
    const settled=()=>page.waitForFunction(()=>!window.__ec.LB().slide&&document.querySelectorAll(".lb-img").length===1);
    await ready(1);
    await ready(2);
    const initial=await state();
    await swipe(-32,0,180);
    await settled();
    assert.deepEqual(await state(),initial,"short slow drags return to the same card");
    // Count only the following carousel pairs, not entry or a prior settle.
    await page.evaluate(()=>{
      cardMotion.length=0;
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(keyframes,...options){
        const animation=animate.call(this,keyframes,...options);
        if(this.classList.contains("lb-img")&&keyframes[1]?.transform==="translate3d(0,0,0)"&&!window.pausedSlide){
          window.pausedSlide=animation;animation.pause();
        }
        return animation;
      };
    });
    await swipe(-124);
    await page.waitForFunction(()=>!!window.pausedSlide);
    await swipe(-124);
    await swipe(-124);
    assert.equal((await state()).i,initial.i+1,"the second swipe cannot interrupt the first animation");
    await page.evaluate(()=>window.pausedSlide.play());
    await page.waitForFunction(index=>window.__ec.LB().i===index,initial.i+3);
    await settled();
    assert.equal(await page.evaluate(()=>cardMotion.length),6,"each rapid swipe produces one pair of animations");

    // Begin the next gesture before the prior slide ends and keep the finger down.
    await ready(-1);
    await ready(-2);
    await page.evaluate(()=>{window.pausedSlide=null;cardMotion.length=0});
    await swipe(124);
    await page.waitForFunction(()=>!!window.pausedSlide);
    const x=110,y=330;
    const touch=(type,offset)=>cdp.send("Input.dispatchTouchEvent",
      {type,touchPoints:offset==null?[]:[{x:x+offset,y}]});
    await touch("touchStart",0);
    await touch("touchMove",44);
    await page.evaluate(()=>window.pausedSlide.play());
    await page.waitForFunction(()=>!window.__ec.LB().slide);
    await touch("touchMove",114);
    await page.waitForFunction(()=>window.__ec.LB().img.getBoundingClientRect().left-window.__ec.LB().f.x>40);
    await touch("touchEnd");
    await page.waitForFunction(index=>window.__ec.LB().i===index,initial.i+1);
    await settled();
    assert.equal(await page.evaluate(()=>cardMotion.length),4);
    assert.match(await page.evaluate(()=>cardMotion[3].keyframes[0].transform),/^translate3d\(-3[0-9][0-9]px/,
      "settling continues from the position already painted under the finger");

    // Hold the decoded neighbor behind a gate to reproduce a cache miss.
    await ready(-1);
    const beforeCold=await state();
    await page.evaluate(()=>{
      const v=window.__ec.LB(),next=v.neighbors.get(v.i-1);
      next.decoded=false;
      next.ready=new Promise(resolve=>window.finishArtwork=()=>{next.decoded=true;resolve(true)});
      cardMotion.length=0;
    });
    await swipe(124);
    await page.waitForFunction(()=>window.__ec.LB().requestedIndex!=null);
    assert.deepEqual(await state(),beforeCold);
    await page.evaluate(()=>window.finishArtwork());
    await page.waitForFunction(index=>window.__ec.LB().i===index,beforeCold.i-1);
    await settled();
    const coldMotions=await page.evaluate(()=>cardMotion);
    assert(coldMotions.length<=1&&coldMotions.every(motion=>motion.keyframes.at(-1).transform==="none"),
      "late artwork may settle the source, but must not replay a carousel slide");

    // On a two-card ranked list, swipes stop at the first card.
    await ready(1);
    await page.evaluate(()=>{
      const v=window.__ec.LB(),next=v.neighbors.get(v.i+1);
      v.list=[v.list[v.i],v.list[v.i+1]];
      if(v.carouselCards)v.carouselCards=[v.carouselCards[v.i],v.carouselCards[v.i+1]];
      v.synergy=[v.img.alt,next.image.alt];
      v.i=0;
      v.neighbors=new Map([[1,next]]);
      cardMotion.length=0;
    });
    await swipe(124);
    await settled();
    assert.equal((await state()).i,0,"the first card cannot wrap to the last");
    const boundaryMotions=await page.evaluate(()=>cardMotion);
    assert(boundaryMotions.length<=1&&boundaryMotions.every(motion=>motion.keyframes.at(-1).transform==="none"),
      "a boundary drag may settle but cannot be a slide");
    await page.evaluate(()=>{cardMotion.length=0;});
    await swipe(-124);
    await page.waitForFunction(()=>window.__ec.LB().i===1);
    await settled();
    const motion=await page.evaluate(()=>cardMotion);
    assert.equal(motion.length,2);
    assert.match(motion[0].keyframes[1].transform,/^translate3d\(-/,"the outgoing card follows the left swipe");
    assert.match(motion[1].keyframes[0].transform,/^translate3d\([1-9]/,"the neighbor enters from the right");
    await swipe(0,126);
    await lightbox.waitFor({state:"detached"});
    assert.deepEqual(pageErrors,[]);
    console.log(device+": rapid swipe queue, delayed artwork, two-card direction, and swipe-down close passed.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
