/* Browser fixtures can only receive synthetic routes; never forward a request. */
const http=require("node:http");
async function localDenyProxy(){
  const server=http.createServer((_,res)=>res.writeHead(403,{"Connection":"close"}).end());
  server.on("connect",(_,socket)=>{
    // The browser may reset a denied connection; that must not crash the test process.
    socket.on("error",error=>{if(error.code!=="ECONNRESET"&&error.code!=="EPIPE")throw error;socket.destroy();});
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
