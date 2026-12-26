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

const digest=body=>'sha256-'+createHash('sha256').update(body).digest('base64');
const validPin=pin=>pin==='./'||(
  /^[A-Za-z0-9_./-]+(?:\?v=[A-Za-z0-9_.-]+)?$/.test(pin)&&
  !pin.startsWith('/')&&!pin.includes('//')&&
  !pin.split('?')[0].split('/').some(part=>part==='.'||part==='..')
);

// The deployed worker supplies the exact browser request keys. Read the
// reviewed source, not an untrusted or possibly stale live worker, and do not
// evaluate JavaScript. Invalid/absent metadata cannot certify production.
export function ordinaryShellPlan(worker){
  const source=Buffer.from(worker);
  const match=source.toString('utf8').match(/\bconst SHELL_INTEGRITY = (\{[\s\S]*?\});/);
  if(!match)throw Error('candidate has no pinned shell integrity map');
  const pins=JSON.parse(match[1]);
  if(!pins||typeof pins!=='object'||Array.isArray(pins))throw Error('invalid shell integrity map');
  const rows=Object.entries(pins);
  if(!pins['./']||!pins['index.html']||pins['./']!==pins['index.html']||
     !rows.some(([key])=>key.startsWith('styles.css?v='))||
     !rows.some(([key])=>key.startsWith('app.js?v=')))throw Error('critical shell pin missing');
  for(const [key,value] of rows){
    if(!validPin(key)||key==='sw.js'||typeof value!=='string'||!/^sha256-[A-Za-z0-9+/]{43}=$/.test(value))
      throw Error('invalid shell integrity entry');
  }
  return new Map([['sw.js',digest(source)],...rows]);
}

export async function loadOrdinaryShellPlan({repo,sha,fetcher=fetch}){
  if(repo!=='evercrafting/evercraft-prototype'||!/^[0-9a-f]{40}$/.test(sha))throw Error('missing exact candidate pin');
  const raw=await fetcher('https://raw.githubusercontent.com/'+repo+'/'+sha+'/sw.js',
    {redirect:'error',signal:AbortSignal.timeout(15000)});
  if(raw.status!==200)throw Error('missing pinned worker source');
  return ordinaryShellPlan(await raw.arrayBuffer());
}

// The browser installs using the exact query key from SHELL_INTEGRITY. A
// cache-busting verifier query (or forced revalidation) can hide a stale
// normal edge response. These requests must retain the actual query/URL.
export async function checkOrdinaryShellPin({path,expected,fetcher=fetch}){
  if(!validPin(path)||!/^sha256-[A-Za-z0-9+/]{43}=$/.test(expected))
    throw Error('invalid ordinary shell check');
  return Promise.all(sites.map(async site=>{
    try{
      const live=await fetcher(new URL(path,site).href,{redirect:'error',signal:AbortSignal.timeout(15000)});
      const actual=digest(Buffer.from(await live.arrayBuffer()));
      const ok=live.status===200&&actual===expected;
      return {site,ok,detail:'HTTP '+live.status+' '+actual+(ok?' = ':' != ')+expected};
    }catch{return {site,ok:false,detail:'normal request failed or redirected'};}
  }));
}
