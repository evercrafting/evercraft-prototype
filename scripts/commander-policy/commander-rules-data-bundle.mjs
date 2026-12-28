// Existing rules-data publisher adapter. Builds the three Commander entries
// independently of rules.json/status.json, which the CR refresh owns.
// This module does not publish, sign, attest, or resolve moving Git refs.
import {createHash} from 'node:crypto';
import {stageRulesPublication} from './preflight-rules-publication.mjs';

export const commanderRulesDataPaths=Object.freeze({
 commander:'commander/registry.json',
 comprehensive:'commander/comprehensive.json',
 seal:'commander/seal.json',
});
const sha=/^[a-f0-9]{64}$/;
const limits={commander:512*1024,comprehensive:5*1024*1024,seal:64*1024};
const keys=Object.keys(commanderRulesDataPaths);
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const need=(ok,message)=>{if(!ok)throw new TypeError(message);};

function validateBytes(files,expectedSealSha256) {
 need(typeof expectedSealSha256==='string'&&sha.test(expectedSealSha256),'Expected separately verified seal pin');
 const bytes=Object.fromEntries(keys.map(k=>{
  const raw=files[commanderRulesDataPaths[k]];
  need(raw instanceof Uint8Array&&raw.byteLength>0&&raw.byteLength<=limits[k],'Incomplete Commander bundle');
  return [k,Buffer.from(raw)];
 }));
 need(hash(bytes.seal)===expectedSealSha256,'Commander seal differs from verified publication');
 const seal=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.seal));
 need(seal.schemaVersion===1&&seal.status?.schemaVersion===1&&
      hash(bytes.commander)===seal.status?.commander?.artifactSha256&&
      hash(bytes.comprehensive)===seal.status?.comprehensive?.artifactSha256,'Commander artifacts differ from verified seal');
 return bytes;
}

export function prepareCommanderRulesDataTree({previousFiles,previousSealSha256=null,admission=null}={}) {
 need(previousFiles instanceof Map,'Expected immutable predecessor files');
 const paths=Object.values(commanderRulesDataPaths);
 const found=paths.filter(path=>previousFiles.has(path));
 let previous=null;
 if(found.length||previousSealSha256!==null){
  need(found.length===paths.length,'Prior Commander tree is partial or missing');
  previous=validateBytes(Object.fromEntries(paths.map(p=>[p,previousFiles.get(p)])),previousSealSha256);
 }
 if(admission!==null){
  const bootstrap=admission.trustedPrior?.kind==='observed-baseline';
  need(bootstrap===!previous,'First Commander publication requires a CR-only predecessor; subsequent publication requires the existing exact bundle');
 }
 const generation=admission===null?null:stageRulesPublication(admission);
 if(generation&&previous){
  need(hash(previous.commander)===admission.trustedPrior.commanderArtifactSha256,
   'Admitted predecessor policy differs from the protected tree');
 }
 const chosen=generation??previous;
 return {
  outcome:generation?'replace':previous?'retain':'absent',
  files:new Map(chosen?keys.map(k=>[commanderRulesDataPaths[k],chosen[k]]):[]),
  // Use only as an expectation when reading back the exact immutable commit.
  expectedSealSha256:generation?.sealSha256??previousSealSha256,
 };
}

export function verifyCommanderRulesDataReadback({readbackFiles,expectedSealSha256}) {
 need(readbackFiles instanceof Map,'Expected readback from the immutable commit');
 const files=Object.fromEntries(Object.values(commanderRulesDataPaths).map(p=>[p,readbackFiles.get(p)]));
 const any=Object.values(commanderRulesDataPaths).some(p=>readbackFiles.has(p));
 if(expectedSealSha256===null){
  need(!any,'Unexpected Commander files in readback');
  return {outcome:'absent',sealSha256:null};
 }
 validateBytes(files,expectedSealSha256);
 return {outcome:'matched',sealSha256:expectedSealSha256};
}
