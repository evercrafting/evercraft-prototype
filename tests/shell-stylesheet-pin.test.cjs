const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {spawnSync}=require("node:child_process");
const {runInNewContext}=require("node:vm");
const root=path.join(__dirname,"..");
const pin=html=>html.match(/href="(styles\.css\?v=[^"]+)"/)[1];
const expected=css=>"styles.css?v=release-"+createHash("sha256").update(css).digest("hex").slice(0,20);

test("main stylesheet URL follows its content for first visits and service workers",()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"evercraft-css-pin-"));
 try{
  const worker=fs.readFileSync(path.join(root,"sw.js"),"utf8");
  const assets=runInNewContext(worker+"\nArray.from(SHELL)",{self:{addEventListener(){}}});
  for(const file of new Set(["index.html","sw.js","scripts/update-shell-integrity.cjs",...assets.map(a=>a.split("?")[0]).filter(a=>a!=="./")])){
   const src=path.join(root,file);
   if(!fs.existsSync(src)||!fs.statSync(src).isFile())continue;
   fs.mkdirSync(path.dirname(path.join(temp,file)),{recursive:true});
   fs.copyFileSync(src,path.join(temp,file));
  }
  const read=f=>fs.readFileSync(path.join(temp,f));
  const run=(...args)=>spawnSync(process.execPath,[path.join(temp,"scripts/update-shell-integrity.cjs"),...args],{encoding:"utf8"});
  const initial=pin(String(read("index.html")));
  assert.equal(initial,expected(read("styles.css")));
  assert.equal(run("--check").status,0);
  fs.appendFileSync(path.join(temp,"styles.css"),"\n/* stylesheet revision */\n");
  assert.notEqual(run("--check").status,0,"a stylesheet change must reject the previous URL");
  const updated=run();
  assert.equal(updated.status,0,updated.stderr);
  const next=pin(String(read("index.html")));
  assert.notEqual(next,initial);
  assert.equal(next,expected(read("styles.css")));
  const env={self:{addEventListener(){}}};
  const [precache,integrity]=runInNewContext(String(read("sw.js"))+"\n[Array.from(SHELL),SHELL_INTEGRITY]",env);
  assert.deepEqual(Array.from(precache.filter(a=>a.startsWith("styles.css?"))),[next]);
  assert.equal(integrity[initial],undefined);
  assert.equal(integrity[next],"sha256-"+createHash("sha256").update(read("styles.css")).digest("base64"));
  assert.equal(run("--check").status,0);
  const before=String(read("index.html"))+String(read("sw.js"));
  assert.equal(run().status,0);
  assert.equal(String(read("index.html"))+String(read("sw.js")),before,"unchanged styles keep the same URL");
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
