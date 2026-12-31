// Candidate public-browse admission policy. Deliberately separate from exact
// identity, prices, ownership, imports, printing selection, and direct lookup.
// Only verified complete, fresh, set-scoped exclusion shards can hide rows.
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const SET = /^[a-z0-9]{2,12}$/;
const SHA = /^[0-9a-f]{64}$/;
const LANG = /^[a-z]{2,8}$/;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_AGE = 48 * 60 * 60 * 1000;
const FUTURE_TOLERANCE = 5 * 60 * 1000;
const verified = new WeakMap();
const strictlySorted = values => Array.isArray(values) &&
  values.every((id,i)=>typeof id==="string" && UUID.test(id) && (!i || values[i-1]<id));
function fresh(source, now) {
  const time = Date.parse(source?.updatedAt);
  return Number.isFinite(now) && Number.isFinite(time) && now-time<=MAX_AGE &&
    time-now<=FUTURE_TOLERANCE && SHA.test(source?.sha256||"");
}
export async function verifyArtworkDiscoveryShard(index, set, bytes, {
  now=Date.now(), subtle=globalThis.crypto?.subtle
}={}) {
  if(index?.schema!==1 || !SET.test(set) || !fresh(index.source,now) ||
      !Object.hasOwn(index.sets||{},set) || !subtle ||
      !(bytes instanceof Uint8Array)) return null;
  const entry=index.sets[set];
  if(!Number.isSafeInteger(entry?.count) || entry.count<1 ||
     !Number.isSafeInteger(entry.bytes) || entry.bytes!==bytes.length ||
     bytes.length>MAX_BYTES || !SHA.test(entry.sha256||"")) return null;
  try {
    const snapshot=new Uint8Array(bytes);
    const digest=Array.from(new Uint8Array(await subtle.digest("SHA-256",snapshot)),
      n=>n.toString(16).padStart(2,"0")).join("");
    if(digest!==entry.sha256) return null;
    const shard=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(snapshot));
    if(shard?.schema!==1 || shard.set!==set || shard.sourceSha256!==index.source.sha256 ||
      !strictlySorted(shard.exclude) || shard.exclude.length!==entry.count ||
      !strictlySorted(shard.deferInReleased)) return null;
    const exclude=new Set(shard.exclude), defer=new Set(shard.deferInReleased);
    if([...defer].some(id=>!exclude.has(id))) return null;
    const token=Object.freeze({set,sourceSha256:index.source.sha256,updatedAt:index.source.updatedAt});
    verified.set(token,{exclude,defer});
    return token;
  } catch { return null; }
}
export function admitArtworkBrowseRow(row, token, {scope="all-art",now=Date.now()}={}) {
  const state=verified.get(token);
  // Fail open with an honest unresolved row, not a wrong print or false
  // exclusivity claim. Explicit exact-print surfaces never use this filter.
  if(!state || !fresh({updatedAt:token.updatedAt,sha256:token.sourceSha256},now) || !["all-art","released-art"].includes(scope) ||
     row?.set!==token.set || typeof row?.lang!=="string" || !LANG.test(row.lang) ||
     row.lang==="en" || !UUID.test(row?.id||"")) return true;
  return !state.exclude.has(row.id) || (scope==="released-art" && state.defer.has(row.id));
}
