const assert=require("node:assert/strict");
const net=require("node:net");
const {test}=require("node:test");
const {localDenyProxy}=require("./support/local-deny-proxy.cjs");

test("local deny proxy still denies connections after a browser resets one",async()=>{
 const p=await localDenyProxy();
 const port=Number(new URL(p.proxy.server).port);
 try{
  for(let i=0;i<2;i++){
   const response=await new Promise((resolve,reject)=>{
    const c=net.connect(port,"127.0.0.1",()=>c.write("CONNECT example.invalid:443 HTTP/1.1\r\nHost: example.invalid:443\r\n\r\n"));
    c.once("error",reject);
    c.once("data",d=>{c.resetAndDestroy();resolve(d.toString());});
   });
   assert.match(response,/^HTTP\/1\.1 403 Forbidden/);
   await new Promise(r=>setTimeout(r,150));
  }
 }finally{await p.close();}
});
