const test=require("node:test"),assert=require("node:assert/strict"),http=require("node:http");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
test("proxy admits only one exact fixture origin and keeps all other traffic denied",async()=>{
  let hits=0;
  const fixture=http.createServer((req,res)=>{hits++;res.end("fixture:"+req.url)});
  await new Promise(r=>fixture.listen(0,"127.0.0.1",r));
  const base="http://127.0.0.1:"+fixture.address().port+"/";
  const proxy=await localDenyProxy();
  const addr=new URL(proxy.proxy.server);
  const request=(target,method="GET")=>new Promise((resolve,reject)=>{
    const req=http.request({hostname:addr.hostname,port:addr.port,path:target,method},res=>{
      let body="";res.on("data",d=>body+=d);res.on("end",()=>resolve({status:res.statusCode,body}));
    });req.on("error",reject);req.end();
  });
  try{
    assert.equal((await request(base)).status,403);
    assert.throws(()=>proxy.allowLoopback("https://example.invalid/"));
    assert.throws(()=>proxy.allowLoopback(proxy.proxy.server+"/"));
    proxy.allowLoopback(base);
    assert.throws(()=>proxy.allowLoopback(base));
    assert.deepEqual(await request(base+"index.html?qa=1"),{status:200,body:"fixture:/index.html?qa=1"});
    assert.equal((await request(base,"POST")).status,403);
    assert.equal((await request("http://localhost:"+fixture.address().port+"/")).status,403);
    assert.equal((await request("http://127.0.0.1:1/")).status,403);
    assert.equal((await request("http://example.invalid/")).status,403);
    assert.equal((await request("http://x@127.0.0.1:"+fixture.address().port+"/")).status,403);
    assert.equal(hits,1);
  }finally{await proxy.close();await new Promise(r=>{fixture.close(r);fixture.closeAllConnections()})}
});
