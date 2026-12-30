// Owner's compact Explore standard. Render the real chooser and its real CSS;
// only clone destination markup in the isolated browser to exercise future counts.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const silver='rgb(236, 236, 238)';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  for(const [width,height,top,bottom] of [[320,568,20,0],[390,844,47,34],[430,932,59,34],[844,390,0,21]]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await useLocalLibrary(ctx,'Explore grid QA');
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(host.base).origin?r.continue():r.abort());
    await ctx.addInitScript(({top,bottom})=>document.addEventListener('DOMContentLoaded',()=>{
     document.documentElement.style.setProperty('--sat',top+'px');document.documentElement.style.setProperty('--sab',bottom+'px');
    }),{top,bottom});
    const page=await ctx.newPage();page.setDefaultTimeout(20000);
    await page.goto(host.base+'#/home',{waitUntil:'domcontentloaded'});
    await page.locator('#capnav').getByRole('button',{name:'Explore',exact:true}).tap();
    const modal=page.locator('#explore-layer.explore-open');await modal.waitFor();
    const real=modal.locator('.explore-destination-art');
    assert.equal(await real.count(),5);
    for(const img of await real.all())await img.evaluate(async e=>{await e.decode();if(!e.naturalWidth)throw Error('Explore glyph did not decode')});
    for(const count of [4,5,6,9]){
     const g=await modal.evaluate((node,count)=>{
      const field=node.querySelector('.explore-field'),grid=node.querySelector('.explore-options');
      grid.querySelectorAll('[data-qa-layout-probe]').forEach(el=>el.remove());
      const tools=grid.querySelector('a[href="#/utilities"]')?.closest('.explore-choice-origin');
      if(count===4&&tools){tools.setAttribute('data-qa-original-tools','');tools.remove();grid._qaTools=tools;}
      else if(grid._qaTools){grid.append(grid._qaTools);grid._qaTools=null;}
      const seeds=[...grid.children];
      while(grid.children.length<count){
       const clone=seeds[grid.children.length%seeds.length].cloneNode(true);
       clone.setAttribute('data-qa-layout-probe','');grid.append(clone);
      }
      field.scrollTop=0;
      const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
      const rows=[];
      const cells=[...grid.children].map(el=>{
       const r=rect(el),tile=el.querySelector('.explore-choice'),icon=el.querySelector('.explore-destination-icon'),label=el.querySelector('b');
       let row=rows.find(row=>Math.abs(row.top-r.top)<1);
       if(!row){row={top:r.top,items:[]};rows.push(row);}
       row.items.push(r);
       return {r,tile:rect(tile),icon:rect(icon),ink:getComputedStyle(icon).color,label:getComputedStyle(label).color,size:parseFloat(getComputedStyle(label).fontSize)};
      });
      const gridRect=rect(grid),viewport=rect(field),exit=rect(node.querySelector('.explore-exit'));
      const title=getComputedStyle(node.querySelector('.explore-header h2')).color;
      field.scrollTop=field.scrollHeight;
      const last=rect(grid.lastElementChild);
      return {cells,rows,gridRect,viewport,exit,last,title,scrollWidth:field.scrollWidth,clientWidth:field.clientWidth};
     },count);
     const target=height<=410?52:Math.min(62,Math.max(54,width*.154));
     assert.equal(g.title,silver);
     assert(g.scrollWidth<=g.clientWidth+1,'No horizontal overflow');
     assert.equal(g.cells.length,count);
     assert.equal(g.rows[0].items.length,height<=410&&width>=540&&count<=5?count:3);
     assert.equal(g.rows.length,Math.ceil(count/g.rows[0].items.length));
     for(const row of g.rows){
      const {items}=row,center=(items[0].left+items.at(-1).right)/2;
      assert(Math.abs(center-(g.gridRect.left+g.gridRect.right)/2)<1.5,'Every row centered');
     }
     for(const cell of g.cells){
      assert(Math.abs(cell.icon.width-target)<.5&&Math.abs(cell.icon.height-target)<.5,JSON.stringify(cell));
      assert(cell.tile.width>=44&&cell.tile.height>=44,'Full-size tap target');
      assert.equal(cell.ink,silver);assert.equal(cell.label,silver);
      assert.equal(cell.size,17,"Explore choice labels use the 17px body token");
     }
     assert(g.last.top>=g.viewport.top-1&&g.last.bottom<=g.viewport.bottom+1,'Last row scrolls completely into view');
     assert(g.last.bottom<=g.exit.top+1,'Last row does not overlap fixed Close');
    }
    await modal.locator('.explore-exit').tap();await modal.waitFor({state:'detached'});
    console.log(engine,width,height,'Explore compact Silver White 4/5/6/9 grid PASS');
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
