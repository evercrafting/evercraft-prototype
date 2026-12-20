/* Browser fixtures can only receive synthetic routes; never forward a request. */
const http=require("node:http");
async function localDenyProxy(fixtureBase){
  const allowed=fixtureBase?new URL(fixtureBase):null;
  if(allowed&&(allowed.protocol!=="http:"||allowed.hostname!=="127.0.0.1"||!allowed.port))
    throw Error("Only an exact HTTP loopback fixture may use the deny proxy");
  const server=http.createServer((req,res)=>{
    let url;
    try{url=new URL(req.url)}catch{}
    if(!allowed||url?.origin!==allowed.origin||req.method!=="GET"){
      res.writeHead(403,{"Connection":"close"}).end();
      return;
    }
    const upstream=http.get({hostname:"127.0.0.1",port:allowed.port,path:url.pathname+url.search,
      headers:{...req.headers,host:allowed.host}},response=>{
      res.writeHead(response.statusCode,response.headers);
      response.pipe(res);
    });
    upstream.on("error",()=>{if(!res.headersSent)res.writeHead(502);res.end()});
    res.on("close",()=>upstream.destroy());
  });
  server.on("connect",(_,socket)=>{
    // A browser may abort a denied preflight before reading the response.
    // Treat that reset as a closed tunnel, never as permission to forward.
    socket.on("error",()=>socket.destroy());
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  });
  await new Promise((resolve,reject)=>{
    server.once("error",reject);
    server.listen(0,"127.0.0.1",resolve);
  });
  return {proxy:{server:"http://127.0.0.1:"+server.address().port},
    close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})};
}
const stripNetworkHints=html=>html.replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch|prefetch|prerender)["'][^>]*>/gi,"");
module.exports={localDenyProxy,stripNetworkHints};
