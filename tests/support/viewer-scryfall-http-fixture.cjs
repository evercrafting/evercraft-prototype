const http=require("node:http");

// The offline viewer journey uses the same synthetic catalog and status codes
// as before. A real second loopback origin exercises native browser HTTP and
// CORS instead of manufacturing an intercepted HTTPS response inside WebKit.
function viewerScryfallResponse(url,method,requestHeaders={}){
        const corsHeaders={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":requestHeaders["access-control-request-headers"]||"accept, content-type, cache-control, pragma","access-control-max-age":"0","cache-control":"no-store"};
        if(method==="OPTIONS")return ({status:204,headers:corsHeaders});
        if(url.includes("/cards/collection"))return ({status:200,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"list",data:[],not_found:[]})});
        if(url.includes("/cards/search")){
          const decoded=decodeURIComponent(url);
          const oidMatch=decoded.match(/oracleid:([0-9a-f-]+)/i);
          if(!oidMatch&&/noble[+ ]serpent/i.test(decoded)){
            return ({status:200,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"list",has_more:false,data:[{id:"a1510c0a-30d8-48b3-857f-6214f5e0efaf",oracle_id:"71112e61-a9af-47a9-9798-5bace5b2886c",games:["paper"],legalities:{commander:"legal"},color_identity:["B","G","U"],name:"The Noble Serpent",set:"nau",set_name:"Nau",collector_number:"1",lang:"en",released_at:"2027-02-05",finishes:["nonfoil"],prices:{usd:null},artist:"QA Artist",type_line:"Legendary Creature — Serpent Noble",mana_cost:"{5}{B}{G}{U}",scryfall_uri:"https://scryfall.com/card/nau/1",image_uris:{small:"https://cards.scryfall.io/small/front/a/1/a1510c0a.jpg",normal:"https://cards.scryfall.io/normal/front/a/1/a1510c0a.jpg",large:"https://cards.scryfall.io/large/front/a/1/a1510c0a.jpg"}}]})});
          }
          if(!oidMatch&&!/sol[+ ]ring/i.test(decoded))return ({status:404,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"error",code:"not_found",status:404})});
          const oid=oidMatch?oidMatch[1]:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
          const body=JSON.stringify({
            object:"list",
            has_more:false,
            data:[
              {
                id:"11111111-1111-4111-8111-111111111111",
                oracle_id:oid,games:["paper"],legalities:{commander:"legal"},color_identity:[],
                name:"Sol Ring",
                set:"cmm",
                set_name:"Commander Masters",
                collector_number:"410",
                lang:"en",
                finishes:["nonfoil","foil"],
                prices:{usd:"1.85",usd_foil:"3.20"},
                artist:"Mike Bierek",
                type_line:"Artifact",
                mana_cost:"{1}",
                scryfall_uri:"https://scryfall.com/card/cmm/410",
                image_uris:{
                  small:"https://cards.scryfall.io/small/front/e/c/ec0001.jpg",
                  normal:"https://cards.scryfall.io/normal/front/e/c/ec0001.jpg",
                  large:"https://cards.scryfall.io/large/front/e/c/ec0001.jpg",
                },
              },
              {
                id:"22222222-2222-4222-8222-222222222222",
                oracle_id:oid,games:["paper"],legalities:{commander:"legal"},color_identity:[],
                name:"Sol Ring",
                set:"sld",
                set_name:"Secret Lair Drop",
                collector_number:"999",
                lang:"en",
                finishes:["nonfoil","foil"],
                prices:{usd:"14.50",usd_foil:"22.00"},
                artist:"Rebecca Guay",
                type_line:"Artifact",
                mana_cost:"{1}",
                scryfall_uri:"https://scryfall.com/card/sld/999",
                frame_effects:["showcase"],
                image_uris:{
                  small:"https://cards.scryfall.io/small/front/e/c/ec0002.jpg",
                  normal:"https://cards.scryfall.io/normal/front/e/c/ec0002.jpg",
                  large:"https://cards.scryfall.io/large/front/e/c/ec0002.jpg",
                },
              },
            ],
          });
          return ({status:200,contentType:"application/json",headers:corsHeaders,body});
        }
        return ({status:404,contentType:"application/json",headers:corsHeaders,body:JSON.stringify({object:"error",code:"not_found",status:404})});

}

async function serveViewerScryfallFixture(){
  const active=new Set();
  let activity=0;
  const server=http.createServer((request,response)=>{
    const id={};active.add(id);activity++;
    const done=()=>{if(active.delete(id))activity++};
    response.once("finish",done);
    response.once("close",done);
    request.once("error",error=>response.destroy(error));
    request.resume();
    try{
      const url=new URL(request.url,"http://127.0.0.1").href;
      const {status,contentType,headers,body}=viewerScryfallResponse(url,request.method,request.headers);
      response.writeHead(status,{...headers,...(contentType?{"content-type":contentType}:{})});
      response.end(body);
    }catch(error){response.destroy(error)}
  });
  await new Promise((resolve,reject)=>{
    server.once("error",reject);
    server.listen(0,"127.0.0.1",resolve);
  });
  return {
    origin:"http://127.0.0.1:"+server.address().port,
    snapshot:()=>({activity,active:active.size}),
    close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}),
  };
}
module.exports={viewerScryfallResponse,serveViewerScryfallFixture};
