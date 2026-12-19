/* Browser fixtures can receive synthetic routes and one explicitly admitted
 * loopback fixture origin. Never forward any public or other local request.
 * Some Chromium runners ignore the browser's loopback proxy bypass list. */
const http=require("node:http");
async function localDenyProxy(){
  let allowed=null;
  const reject=res=>res.writeHead(403,{"Connection":"close"}).end();
  const server=http.createServer((req,res)=>{
    let target;
    try{target=new URL(req.url)}catch{return reject(res)}
    if(!allowed||req.method!=="GET"||target.origin!==allowed.origin||
       target.username||target.password||target.protocol!=="http:"||target.hostname!=="127.0.0.1")
      return reject(res);
    // Never use incoming Host, proxy authorization or other headers. Only
    // forward an asset read to the exact disposable fixture server.
    const upstream=http.request({hostname:"127.0.0.1",port:allowed.port,method:"GET",
      path:target.pathname+target.search,headers:{accept:req.headers.accept||"*/*"}},out=>{
        res.writeHead(out.statusCode,out.headers);out.pipe(res);
      });
    upstream.setTimeout(10000,()=>upstream.destroy());
    upstream.on("error",()=>{if(!res.headersSent)res.writeHead(502).end();else res.destroy()});
    res.on("close",()=>upstream.destroy());
    upstream.end();
  });
  server.on("connect",(_,socket)=>{
    socket.on("error",()=>socket.destroy());
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  });
  await new Promise((resolve,reject)=>{
    server.once("error",reject);
    server.listen(0,"127.0.0.1",resolve);
  });
  return {proxy:{server:"http://127.0.0.1:"+server.address().port},
    allowLoopback(origin){
      const u=new URL(origin);
      if(allowed||u.protocol!=="http:"||u.hostname!=="127.0.0.1"||!u.port||
        u.username||u.password||u.pathname!=="/"||u.search||u.hash||Number(u.port)===server.address().port)
        throw Error("invalid or duplicate loopback fixture origin");
      allowed=u;
    },
    close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})};
}
const stripNetworkHints=html=>html.replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch|prefetch|prerender)["'][^>]*>/gi,"");
module.exports={localDenyProxy,stripNetworkHints};
