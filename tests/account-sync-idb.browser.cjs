// Isolated local browser only: no account service or real user data.
const http=require('node:http');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const moduleBytes=readFileSync(resolve(__dirname,'../account-sync/outbox.mjs'));
const server=http.createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/outbox.mjs'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(moduleBytes);}
  else if(path==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Isolated account sync IDB</title>');}
  else {res.writeHead(404);res.end();}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const engine=process.env.BROWSER==='webkit'?webkit:chromium;
  let browser;
  try{
    browser=await engine.launch({headless:true,...process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}});
    const ctx=await browser.newContext();
    await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const page=await ctx.newPage(), other=await ctx.newPage();
    await page.goto(origin);await other.goto(origin);
    const seed=await page.evaluate(async()=>{
      const {openAccountOutbox,createAccountOutbox}=await import('/outbox.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const storage=await openAccountOutbox(indexedDB);
      const subject=id(1),deckId=id(3);
      const queue=createAccountOutbox({storage,currentSession:()=>({subject,generation:1}),send:async()=>{throw Error('offline');},newId:()=>id(10)});
      const saved=await queue.enqueue(deckId,'1'.repeat(64),{kind:'save',snapshot:{name:'private fixture',notes:null,prefs:{},organization:{},details:{},cards:[],versions:[]}});
      if((await queue.flush(deckId)).state!=='queued')throw Error('lost offline save');
      storage.close();return saved.pending.id;
    });
    await page.reload();
    const observed=await other.evaluate(async()=>{
      const {openAccountOutbox}=await import('/outbox.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const storage=await openAccountOutbox(indexedDB);
      const a=await storage.read(id(1),id(3)), b=await storage.read(id(2),id(3));
      // Throwing within the mutation aborts the native IDB transaction.
      let aborted=false;
      try{await storage.change(id(1),id(3),row=>{row.pending=null;throw Error('simulated quota/write failure');});}catch{aborted=true;}
      const unchanged=await storage.read(id(1),id(3));
      const ids=await storage.deckIds(id(1)),otherIds=await storage.deckIds(id(2));
      storage.close();return {id:a.pending.id,other:b,aborted,unchanged:unchanged.pending.id,ids,otherIds};
    });
    assert.deepEqual(observed,{id:seed,other:null,aborted:true,unchanged:seed,ids:['00000000-0000-4000-8000-000000000003'],otherIds:[]});
    const ack=await page.evaluate(async()=>{
      const {openAccountOutbox,createAccountOutbox}=await import('/outbox.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const storage=await openAccountOutbox(indexedDB);
      const subject=id(1),deckId=id(3);
      const queue=createAccountOutbox({storage,currentSession:()=>({subject,generation:1}),send:async input=>({subject,deckId,mutationId:input.mutation.id,status:'applied',revision:'2'.repeat(64)})});
      const status=await queue.flush(deckId);const row=await storage.read(subject,deckId);storage.close();
      return {status,row};
    });
    assert.equal(ack.status.state,'synced');assert.equal(ack.row.pending,null);assert.equal(ack.row.revision,'2'.repeat(64));
    console.log('PASS persistent IDB: offline write, reload, second tab, account isolation, transaction rollback, acknowledgement');
  } finally {await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
