// Real retained compact print IDs and stored provider rows keep the visual
// fixture independent of the calendar and external CORS/price availability.
// Dates are relative to the test clock solely to keep the sample visible in
// New Printings; no production catalog is changed.
const live=require('../fixtures/card-directory-live-releases.json');
const viewer=require('../fixtures/viewer-printings.json');
const quality=require('../fixtures/card-source-quality.json');
const day=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
const doom=live.prints.find(row=>row[0]==='Doctor Doom, King of Latveria');
const sol=live.prints.find(row=>row[0]==='Sol Ring'&&row[2]==='sld');
const prints=[doom,sol].map(row=>row.map((value,index)=>index===4?day(-1):value));
const reveal=live.previews[0];
const preview={...reveal,released:day(30),rel_state:'confirmed',pv:{previewed_at:day(-1)},
  card:{...reveal.card,s:'directory-detail-preview',reprint:false}};
const images=id=>Object.fromEntries(['small','normal','large','art_crop'].map(size=>[size,'https://cards.scryfall.io/'+size+'/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg']));
const ringTemplate=viewer.find(card=>card.name==='Sol Ring');
function printRow(row,base){
 const [name,oid,set,cn,released,finishes,promo,uri,id,,lang]=row;
 return {...base,object:'card',id,name,oracle_id:oid,set,collector_number:cn,set_name:set.toUpperCase(),lang,
  released_at:released,finishes,promo:!!promo.length,promo_types:promo,scryfall_uri:uri,games:['paper'],digital:false,
  image_uris:images(id),prices:{usd:finishes.includes('nonfoil')?'3.00':null,usd_foil:finishes.includes('foil')?'5.00':null}};
}
const doomDetail=printRow(prints[0],{layout:'normal',type_line:'Legendary Creature',mana_cost:'',cmc:0,oracle_text:'',
  color_identity:[],legalities:{commander:'legal'},rarity:'rare'});
const ringDetail=printRow(prints[1],ringTemplate);
const previewDetail=printRow([preview.card.n,preview.card.oid,preview.set.code,preview.card.cn,preview.released,['nonfoil'],[],preview.card.uri,preview.card.sid,preview.card.sid,'en'],{
 layout:preview.card.layout,type_line:preview.card.tl,mana_cost:preview.card.mc,cmc:preview.card.mv,oracle_text:preview.card.ot,
 color_identity:preview.card.ci,legalities:{commander:'not_legal'},rarity:'rare'});
const rows=[doomDetail,ringDetail,previewDetail,...viewer,...quality].map(row=>({...row,lang:row.lang||'en'}));
const shared={schema:1,asOf:day(0),printingCoverageDays:45,previews:[preview],prints};
function directoryDetailFeed(name,bytes){
 if(name!=='/feed5.json')return bytes;
 const feed=JSON.parse(bytes);
 return JSON.stringify({...feed,previews:[preview,...feed.previews.filter(row=>row.card.oid!==preview.card.oid)],prints});
}
async function installDirectoryDetailFixture(context,base){
 const origin=new URL(base).origin;
 await context.route(url=>url.origin!==origin,async route=>{
  const req=route.request(),url=new URL(req.url());
  const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS',
   'access-control-allow-headers':req.headers()['access-control-request-headers']||'accept, content-type, cache-control, pragma',
   'vary':'Origin, Access-Control-Request-Headers','cache-control':'no-store'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(url.pathname.endsWith('/card-data/releases.json'))return route.fulfill({json:shared,headers});
  if(url.hostname==='cards.scryfall.io')return route.fulfill({path:'img/sol-ring-lg.webp',contentType:'image/webp',headers});
  if(url.hostname==='api.scryfall.com'){
   const result=list=>route.fulfill({json:{object:'list',data:list,has_more:false,total_cards:list.length,not_found:[]},headers});
   if(url.pathname==='/cards/collection'&&req.method()==='POST'){
    const asked=req.postDataJSON().identifiers||[];
    const match=query=>rows.find(row=>query.id===row.id||query.oracle_id===row.oracle_id||
      query.set===row.set&&String(query.collector_number)===String(row.collector_number)||query.name?.toLowerCase()===row.name.toLowerCase());
    return route.fulfill({json:{object:'list',data:asked.map(match).filter(Boolean),has_more:false,not_found:asked.filter(query=>!match(query))},headers});
   }
   if(url.pathname==='/cards/search'){
    const q=(url.searchParams.get('q')||'').toLowerCase();
    const matches=rows.filter(row=>q.includes(row.oracle_id)||q.includes(row.name.toLowerCase()));
    return result(matches);
   }
   const path=decodeURIComponent(url.pathname);
   const exact=rows.find(row=>path==='/cards/'+row.id||path==='/cards/'+row.set+'/'+row.collector_number||
      path==='/cards/'+row.set+'/'+row.collector_number+'/'+row.lang||path==='/cards/named'&&(url.searchParams.get('exact')||'').toLowerCase()===row.name.toLowerCase());
   if(exact)return route.fulfill({json:exact,headers});
   if(url.pathname==='/cards/autocomplete')return route.fulfill({json:{object:'catalog',data:[]},headers});
  }
  return route.fulfill({status:404,json:{object:'error',code:'not_found'},headers});
 });
}
module.exports={directoryDetailFeed,installDirectoryDetailFixture};
