import {createHash} from 'node:crypto';
export const sites=Object.freeze([
  'https://joinevercraft.com/',
  'https://evercrafting.github.io/evercraft-prototype/'
]);
export const criticalAssets=Object.freeze([
  'index.html','app.js','sw.js','manifest.webmanifest','styles.css',
  'installed-dock-viewport.css','data/commander-artwork.json','data/commander-artwork-rights.json'
]);
const hash=body=>createHash('sha256').update(body).digest('hex');
const encode=path=>path.split('/').map(encodeURIComponent).join('/');

// No credentials are sent to either public site or the raw artifact host.
// A missing asset, redirect, invalid response or mismatch cannot count as a pass.
export async function checkAsset({repo,sha,path,kind,attempt=0,fetcher=fetch}){
  const raw='https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+encode(path);
  const opts={headers:{'Cache-Control':'no-cache'},redirect:'error',signal:AbortSignal.timeout(15000)};
  let expected=null;
  if(kind!=='removed'){
    try{
      const res=await fetcher(raw,opts);
      if(res.status===200)expected=hash(Buffer.from(await res.arrayBuffer()));
    }catch{}
  }
  return Promise.all(sites.map(async site=>{
    try{
      const live=await fetcher(site+encode(path)+'?verify='+sha+'-'+attempt,opts);
      if(kind==='removed')return {site,ok:live.status===404,detail:'HTTP '+live.status};
      const actual=hash(Buffer.from(await live.arrayBuffer()));
      const ok=live.status===200&&expected!==null&&actual===expected;
      return {site,ok,detail:'HTTP '+live.status+' sha256 '+actual.slice(0,12)+(ok?' = ':' != ')+(expected?.slice(0,12)||'missing exact artifact')};
    }catch{ return {site,ok:false,detail:'request failed or redirected'}; }
  }));
}
