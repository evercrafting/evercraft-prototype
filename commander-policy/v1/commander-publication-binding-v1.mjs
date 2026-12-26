// Consumer boot only. The existing protected release channel must independently
// validate the ref and supply the exact seal digest and executing revision.
// Provider data and cache entries cannot mint or repair those trusted pins.
import {resolveFormatConsumer} from './format-consumer-v1.mjs';
import {resolveRulesPublicationStatus} from './rules-publication-status-v1.mjs';
import {preparePagesCommanderReader} from './pages-commander-reader-v1.mjs';
import {prepareHostedCommanderAdapter} from './hosted-commander-adapter-v1.mjs';

const sha=/^[a-f0-9]{64}$/;
const git=/^[a-f0-9]{40}$/;
const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const bytes=(v,max)=>v instanceof Uint8Array&&v.byteLength>0&&v.byteLength<=max?Uint8Array.from(v):null;
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v)),b=>b.toString(16).padStart(2,'0')).join('');
const validSha=v=>typeof v==='string'&&sha.test(v);
const validRevision=v=>typeof v==='string'&&git.test(v);
const clean=(reason)=>({status:'unavailable',reason,policy:null,reader:null,canApplyCurrent:false});

export async function bindCommanderPublication({trustedPointer, payload, surface, consumerRevision, now, maxAgeMs}={}) {
 if(!['pages','hosted'].includes(surface)||!validRevision(consumerRevision)||!stamp(now)
    ||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<0)throw new TypeError('Expected exact running revision and clock');
 const pointer=structuredClone(trustedPointer??null);
 if(!pointer||!validRevision(pointer.publicationRevision)||!validRevision(pointer.producerRevision)||
   typeof pointer.producerRunId!=='string'||!/^\d+$/.test(pointer.producerRunId)||!validSha(pointer.sealSha256))
   return clean('no-verified-release-pointer');
 if(payload?.publicationRevision!==pointer.publicationRevision)return clean('different-publication-ref');
 const sealBytes=bytes(payload.seal,64*1024), commander=bytes(payload.commander,512*1024), comprehensive=bytes(payload.comprehensive,5*1024*1024);
 if(!sealBytes||!commander||!comprehensive)return clean('incomplete-release');
 try{
  if(await hash(sealBytes)!==pointer.sealSha256)return clean('seal-pin-mismatch');
  const {schemaVersion,status,proof}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(sealBytes));
  if(schemaVersion!==1||proof?.producerRevision!==pointer.producerRevision||proof.producerRunId!==pointer.producerRunId||
      !validRevision(proof.predecessor)||!validSha(proof.observationSha256)||
      !validSha(status?.commander?.artifactSha256)||!validSha(status?.comprehensive?.artifactSha256))
    return clean('wrong-publisher-proof');
  const commandSha=status.commander.artifactSha256, rulesSha=status.comprehensive.artifactSha256;
  const target=proof.consumers?.[surface];
  if(Object.keys(proof.consumers??{}).length!==2||
    !['pages','hosted'].every(s=>{
     const c=proof.consumers?.[s];
     return c?.outcome==='verified'&&validRevision(c.revision)&&
       c.compatiblePolicySha256===commandSha&&c.comprehensiveArtifactSha256===rulesSha;
    })||target.revision!==consumerRevision)
    return clean('incompatible-running-version');
  const receipt={formatId:'commander',artifactSha256:commandSha,
   publishedAt:status.commander.publishedAt??status.publishedAt,
   verifiedAt:status.commander.check?.verifiedAt};
  if(!stamp(receipt.publishedAt)||!stamp(receipt.verifiedAt))return clean('missing-verification-time');
  const consumer=await resolveFormatConsumer({published:{bytes:commander,trustedReceipt:receipt},formatId:'commander',now,maxAgeMs});
  const coverage=await resolveRulesPublicationStatus({trustedPublication:status,commanderConsumer:consumer,comprehensiveBytes:comprehensive,now,maxAgeMs});
  if(coverage.status!=='current'||coverage.commander.version!==status.commander.versionId)
    return clean('publication-not-current');
  const reader=surface==='pages'
    ?await preparePagesCommanderReader({published:{bytes:commander,activation:{...receipt,versionId:coverage.commander.version}},now,maxAgeMs})
    :prepareHostedCommanderAdapter(consumer,now);
  if(reader.status!==(surface==='pages'?'current':'verified-current'))return clean('consumer-refused-release');
  return {status:'current',reason:null,canApplyCurrent:true,
    policy:{versionId:coverage.commander.version,artifactSha256:commandSha,
      publicationRevision:pointer.publicationRevision,lastVerifiedAt:receipt.verifiedAt},
    reader};
 }catch{return clean('invalid-protected-release');}
}
