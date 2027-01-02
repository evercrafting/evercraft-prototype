const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const app=fs.readFileSync(path.join(__dirname,"../../app.js"),"utf8");
const ctx=vm.createContext({});
vm.runInContext(app.slice(app.indexOf("function forgeScoreRingMarkup("),app.indexOf("function forgeDeckRow(")),ctx);

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=engine==="webkit"?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  const entries=[
   ["one","Extinction Event","kaalia-of-the-vast"],
   ["two","Endless Horde","ghoulcaller-gisa"],
   ["three","A considerably longer deck name for the contrast check","kaalia-of-the-vast"],
   ["four","Needs edits","gandalf-the-white"],
   ["five","Ready deck","gandalf-the-white"]
  ];
  const decks=Object.fromEntries(entries.map(([id,name,cmd],i)=>[id,{
   id,name,kind:"custom",cmd:[cmd],cards:{[cmd]:1,[cmd==="gandalf-the-white"?"plains":cmd==="ghoulcaller-gisa"?"swamp":"plains"]:id==="five"?99:2},
   pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]},opened:Date.now()+10000-i*1000
  }]));
  for(const desktop of [false,true]){
   const context=await browser.newContext({...(!desktop?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{}),viewport:{width:desktop?1280:390,height:desktop?900:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Forge rings QA",{decks});
    await context.route(url=>url.origin!==new URL(host.base).origin,r=>r.request().resourceType()==="image"?
     r.fulfill({status:200,contentType:"image/svg+xml",headers:{"access-control-allow-origin":"*"},body:'<svg xmlns="http://www.w3.org/2000/svg" width="626" height="457"><path fill="#fff" d="M0 0h626v457H0z"/></svg>'}):
     r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",status:404}}));
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(25000);
    await page.goto(host.base+"#/tools",{waitUntil:"domcontentloaded"});
    await page.locator("#recent-three").waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const rings=[8,79,100].map(score=>ctx.forgeScoreRingMarkup(score));
    await page.evaluate(rings=>{
     ["one","two","three"].forEach((id,i)=>{
      document.querySelector("#recent-"+id+" .forge-deck-right").innerHTML=rings[i];
     });
    },rings);
    await page.evaluate(async()=>{
     await Promise.all([...document.querySelectorAll("img.forge-deck-bg")].map(img=>{img.loading="eager";return img.decode()}));
    });
    for(const width of desktop?[1280]:[320,375,390,402,430]){
     await page.setViewportSize({width,height:desktop?900:844});
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     const data=await page.evaluate(()=>{
      const rgba=value=>{
       if(value==="transparent")return [0,0,0,0];
       const m=value.match(/rgba?\(([^)]+)\)/);
       if(!m)throw Error("Unexpected color "+value);
       const a=m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
       return [a[0],a[1],a[2],a.length>3?a[3]:1];
      };
      return [...document.querySelectorAll(".forge-deck-card")].map(row=>{
       const box=e=>e.getBoundingClientRect().toJSON();
       const ring=row.querySelector(".forge-score-ring"),mask=row.querySelector(".forge-deck-mask"),art=row.querySelector(".forge-deck-bg");
       const ms=getComputedStyle(mask),as=getComputedStyle(art);
       const stops=[...ms.backgroundImage.matchAll(/(rgba?\([^)]+\))\s+([\d.]+)%/g)].map(m=>({color:rgba(m[1]),at:Number(m[2])/100}));
       let score=null;
       if(ring){
        const span=ring.querySelector("span"),range=document.createRange();range.selectNodeContents(span);
        score={text:span.textContent,ring:box(ring),label:box(span),glyph:range.getBoundingClientRect().toJSON(),svg:box(ring.querySelector("svg")),color:getComputedStyle(span).color};
       }
       const overlays=[];
       for(const el of [row,mask,art])for(const pseudo of ["::before","::after"]){
        const s=getComputedStyle(el,pseudo);
        if(s.content!=="none"&&s.content!=="normal"&&s.display!=="none")overlays.push({pseudo,background:s.backgroundColor,image:s.backgroundImage,opacity:s.opacity});
       }
       return {id:row.id,row:box(row),mask:box(mask),art:box(art),stops,gradient:ms.backgroundImage,
        artOpacity:Number(as.opacity),artFilter:as.filter,maskOpacity:Number(ms.opacity),overlays,score,
        pips:box(row.querySelector(".dt-commander-pips")),info:box(row.querySelector(".forge-deck-info")),
        texts:[...row.querySelectorAll(".forge-deck-name,.dt-commander-name,.forge-deck-meta")].map(e=>{
         const range=document.createRange();range.selectNodeContents(e);
         return {text:e.textContent,color:rgba(getComputedStyle(e).color),box:box(e),content:range.getBoundingClientRect().toJSON()};
        }),
        pills:[...row.querySelectorAll(".forge-ready-pill")].map(e=>({bg:rgba(getComputedStyle(e).backgroundColor),color:rgba(getComputedStyle(e).color)}))
       };
      });
     });
     const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
     const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
     const over=(fg,bg)=>fg.slice(0,3).map((v,i)=>v*fg[3]+bg[i]*(1-fg[3]));
     assert.equal(data.filter(d=>d.score).length,3);
     for(const d of data){
      const label=engine+" "+width+"px "+d.id+" "+JSON.stringify({row:d.row,score:d.score});
      const sample=x=>{
       if(x<d.mask.left||x>=d.mask.right)return [0,0,0,0];
       const p=(x-d.mask.left)/d.mask.width;
       const s=d.stops;
       if(p<=s[0].at)return s[0].color;
       for(let i=1;i<s.length;i++)if(p<=s[i].at){
        const t=(p-s[i-1].at)/(s[i].at-s[i-1].at);
        const a=s[i-1].color[3]*(1-t)+s[i].color[3]*t;
        // Premultiplied interpolation, as used by CSS gradients.
        return [0,1,2].map(k=>a?(s[i-1].color[k]*s[i-1].color[3]*(1-t)+s[i].color[k]*s[i].color[3]*t)/a:0).concat(a);
       }
       return s.at(-1).color;
      };
      assert(d.stops.length>=2,d.gradient);
      assert.equal(d.artOpacity,1,label);assert.equal(d.artFilter,"none",label);
      for(const o of d.overlays)assert(o.image==="none"&&/rgba\([^)]*,\s*0\)|transparent/.test(o.background),label+" unexpected overlay "+JSON.stringify(o));
      for(let i=0;i<=20;i++){
       const x=d.art.left+d.art.width*(.6+.4*i/20);
       assert(sample(x)[3]*d.maskOpacity<=.25,label+" right artwork is darkened at "+x+": "+sample(x)[3]);
      }
      assert(sample(d.row.left+d.row.width*.3)[3]>=.9,label+" left side needs a dark background");
      for(const t of d.texts){
       const end=Math.min(t.box.right,t.content.right||t.box.right);
       for(const x of [t.box.left,(t.box.left+end)/2,end]){
        let mask=sample(x);mask=[...mask];mask[3]*=d.maskOpacity;
        const bg=x<d.art.left?[24,24,24]:over(mask,[255,255,255]);
        const ratio=contrast(over(t.color,bg),bg);
        assert(ratio>=4.5,engine+" "+width+"px "+d.id+" low contrast "+ratio.toFixed(2)+" for "+t.text+" at "+(x-d.row.left)+"/"+d.row.width);
       }
      }
      for(const pill of d.pills){
       const bg=over(pill.bg,[255,255,255]);
       assert(contrast(pill.color,bg)>=4.5,label+" pill contrast");
       assert(Math.max(...pill.bg.slice(0,3))-Math.min(...pill.bg.slice(0,3))<20,label+" pill must be neutral");
      }
      if(d.score){
       const {ring,label:inner,glyph,svg,text}=d.score;
       for(const b of [inner,glyph]){
        assert(b.left>=ring.left&&b.right<=ring.right&&b.top>=ring.top&&b.bottom<=ring.bottom,label);
       }
       assert(Math.abs((glyph.left+glyph.right)-(ring.left+ring.right))/2<=1,label+" horizontal center");
       assert(Math.abs((glyph.top+glyph.bottom)-(ring.top+ring.bottom))/2<=1.5,label+" vertical center");
       assert(Math.abs(svg.width-ring.width)<=1&&Math.abs(svg.height-ring.height)<=1,label);
       const cx=(ring.left+ring.right)/2,cy=(ring.top+ring.bottom)/2;
       const radius=ring.width*(18-3.2/2)/44;
       for(const x of [glyph.left,glyph.right])for(const y of [glyph.top,glyph.bottom])
        assert(Math.hypot(x-cx,y-cy)<=radius-2,label+" score "+text+" needs padding inside the arc");
       assert(d.pips.right<=ring.left-8,label+" mana pips need a gap before the ring");
       assert(d.pips.right<=d.info.right+1,label);
      }
     }
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
     console.log(engine,width,"Forge score rings and left-only artwork gradient PASS");
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
