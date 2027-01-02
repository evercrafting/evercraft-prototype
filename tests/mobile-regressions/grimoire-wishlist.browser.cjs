const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=path.resolve(__dirname,'../..');
const engine=process.env.EVERCRAFT_QA_ENGINE||'chromium';
const assets=new Set(['grimoire-wishlist.mjs','wishlist-account.mjs','wishlist-view-session.mjs','binder-preview.mjs','collection-store.mjs','binder-preview.css']);
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/binder-preview.css"><div id="collections-preview"></div>');}
  const file=req.url.slice(1);
  if(!assets.has(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');
  fs.createReadStream(path.join(root,'collections',file)).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844}});
   const page=await ctx.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
   await page.evaluate(async()=>{
    const {mountGrimoireWishlist}=await import('/grimoire-wishlist.mjs');
    const {mountSessionBinderPreview}=await import('/binder-preview.mjs');
    const host=document.querySelector('#collections-preview');
    const subject='20000000-0000-4000-8000-000000000001';
    const card={name:'Fixture Card',id:'20000000-0000-4000-8000-000000000002',oracle_id:'20000000-0000-4000-8000-000000000003',set:'qa',collector_number:'1',games:['paper'],finishes:['foil']};
    let version=0,items=[];
    const client={async action(name,cmd){
     if(name==='accountDecks.wishlistRead')return {subject,data:{version,items}};
     items=cmd.saved?[cmd.target]:[];
     return {subject,data:{mutationId:cmd.mutationId,status:'applied',version:++version}};
    }};
    const view=mountSessionBinderPreview(host,{mount:mountGrimoireWishlist,account:{syncScope:()=>({subject,generation:1})},client,catalog:{resolveExactPrinting:async()=>card}});
    for(const type of ['input','click','submit'])host.addEventListener(type,e=>{if(!view.allowsEvent(e)){e.preventDefault();e.stopImmediatePropagation();}},true);
    await view.replaceSession({read:async()=>({version:0,cards:[],binders:[]}),describe:()=>null,search:async()=>[card],prepare:async()=>{throw Error('Unexpected inventory write');}});
    window.dismissWishlist=()=>view.close();
   });
   await page.getByText('Wish List',{exact:true}).click();
   await page.getByText('Your Wish List is empty.').waitFor();
   await page.getByRole('searchbox',{name:'Find exact printing',exact:true}).fill('Fixture Card');
   await page.getByRole('button',{name:'Find printings',exact:true}).click();
   const printing=page.getByLabel('Exact printing',{exact:true});
   await printing.selectOption({index:0});
   await page.getByLabel('Wish List printing preference').selectOption('exact');
   await page.getByRole('button',{name:'Add to Wish List',exact:true}).click();
   await page.getByText('Saved to Wish List.',{exact:true}).waitFor();
   await page.getByText('Selected printing · foil',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Remove',exact:true}).click();
   await page.getByText('Your Wish List is empty.',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.evaluate(()=>window.dismissWishlist());
   assert.equal(await page.getByText('Wish List',{exact:true}).count(),0);
   await ctx.close();
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
