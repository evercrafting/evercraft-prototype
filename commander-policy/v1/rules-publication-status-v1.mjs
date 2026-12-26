// Inactive read model. The caller must obtain the manifest and check evidence
// independently from the existing protected publisher, not from the payload.
const sha = /^[a-f0-9]{64}$/;
const version = /^[a-z][a-z0-9_-]{0,95}$/;
const iso = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const instant = v=>typeof v==='string'&&iso.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const hashable = v=>typeof v==='string'&&sha.test(v);
const fresh = (at,now,maxAge)=>instant(at)&&at<=now&&Date.parse(now)-Date.parse(at)<=maxAge;
const digest = async raw => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),
 byte=>byte.toString(16).padStart(2,'0')).join('');
const safeRead = async (bytes,expected)=>{
 if(!(bytes instanceof Uint8Array)||bytes.byteLength<1||bytes.byteLength>5*1024*1024||
     !hashable(expected?.artifactSha256)||!hashable(expected?.sourceSha256)||
     typeof expected?.effectiveLabel!=='string'||!expected.effectiveLabel.trim()) return false;
 try{
   const copy=Uint8Array.from(bytes);
   if(await digest(copy)!==expected.artifactSha256)return false;
   const p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(copy));
   return p.sha256===expected.sourceSha256&&p.effective===expected.effectiveLabel&&
      Array.isArray(p.rules)&&p.rules.length>0&&
      p.rules.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&typeof row[1]==='string')&&
      new Set(p.rules.map(row=>row[0])).size===p.rules.length;
 }catch{return false}
};
const guard=(observation,expected,now,after)=>{
 if(!['verified','failed','pending'].includes(observation?.outcome)||
    !instant(observation.attemptedAt)||!instant(observation.verifiedAt)||
    observation.attemptedAt<observation.verifiedAt||observation.attemptedAt>now||
    observation.verifiedAt<after||observation.artifactSha256!==expected||
    (observation.outcome==='verified'&&observation.attemptedAt!==observation.verifiedAt))
      return null;
 return observation;
};
const scopedState=(bound,check,now,maxAge,consumerCurrent=true)=>{
 if(!bound||!check)return 'unverified';
 if(check.outcome==='pending')return 'pending';
 if(check.outcome==='failed')return 'last-verified';
 return consumerCurrent&&fresh(check.verifiedAt,now,maxAge)?'current':'last-verified';
};

export async function resolveRulesPublicationStatus({trustedPublication, commanderConsumer, comprehensiveBytes, now, maxAgeMs}){
 if(!instant(now)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<0)throw new TypeError('Expected review time and freshness limit');
 const p=structuredClone(trustedPublication??null);
 const available=p?.schemaVersion===1&&typeof p.releaseId==='string'&&version.test(p.releaseId)&&
   instant(p.publishedAt)&&p.publishedAt<=now&&typeof p.commander?.versionId==='string'&&
   version.test(p.commander.versionId)&&hashable(p.commander.artifactSha256)&&
   instant(p.comprehensive?.publishedAt)&&p.comprehensive.publishedAt<=p.publishedAt;
 const c=commanderConsumer?.latest?structuredClone(commanderConsumer.latest):null;
 const status=commanderConsumer?.status;
 // Existing joint-release manifests use their package timestamp for Commander.
 // A later CR-only release carries the original Commander publication instant.
 const cmdPublishedAt=p?.commander&&Object.hasOwn(p.commander,'publishedAt')
   ?p.commander.publishedAt:p?.publishedAt;
 const commanderBound=Boolean(available&&instant(cmdPublishedAt)&&cmdPublishedAt<=p.publishedAt&&
   c?.versionId===p.commander.versionId&&c.artifactSha256===p.commander.artifactSha256&&
   c.publishedAt===cmdPublishedAt);
 const compBound=Boolean(available&&await safeRead(comprehensiveBytes,p.comprehensive));
 const cc=commanderBound?guard(p.commander.check,c.artifactSha256,now,c.publishedAt):null;
 const rc=compBound?guard(p.comprehensive.check,p.comprehensive.artifactSha256,now,p.comprehensive.publishedAt):null;
 const cmdCheck=cc&&c.lastVerifiedAt===cc.verifiedAt?cc:null;
 const commander=scopedState(commanderBound,cmdCheck,now,maxAgeMs,status==='verified-current');
 const comprehensive=scopedState(compBound,rc,now,maxAgeMs);
 const exactPair=commanderBound&&compBound;
 const outcome=exactPair?(commander==='current'&&comprehensive==='current'?'current':'partial'):'unverified';
 return {
  status:outcome,
  releaseId:exactPair?p.releaseId:null,
  commander:{status:commander,version:commanderBound?c.versionId:null,
   artifactSha256:commanderBound?c.artifactSha256:null,publishedAt:commanderBound?c.publishedAt:null,
   lastVerifiedAt:cmdCheck?.verifiedAt??null,lastAttemptAt:cmdCheck?.attemptedAt??null},
  comprehensive:{status:comprehensive,version:compBound?p.comprehensive.effectiveLabel:null,
   artifactSha256:compBound?p.comprehensive.artifactSha256:null,publishedAt:compBound?p.comprehensive.publishedAt:null,
   lastVerifiedAt:rc?.verifiedAt??null,lastAttemptAt:rc?.attemptedAt??null},
  // Still requires the caller's exact affected deck revision, existing privacy,
  // user preferences and idempotency safeguards before any notification.
  allowAffectedDeckNotices:outcome==='current',
 };
}
