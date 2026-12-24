'use strict';
// Conservative diagnostic qualification, never release acceptance. Unknown devices,
// unreadable fdinfo and virtual drivers cannot be treated as hardware evidence.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const read=p=>{try{return fs.readFileSync(p,'utf8')}catch{return null}};
const entries=p=>{try{return fs.readdirSync(p)}catch{return null}};
const link=p=>{try{return fs.readlinkSync(p)}catch{return null}};
const directDriver=/^(?:amdgpu|radeon|i915|xe|nouveau|nvidia|msm|panfrost|panthor|v3d|vc4|etnaviv)$/;
const softwareRenderer=/llvmpipe|softpipe|swrast|software raster|swiftshader|lavapipe|software renderer/i;
const knownRenderer=/AMD|Radeon|Intel|NVIDIA|nouveau|Adreno|Mali|V3D|VC4|Vivante/i;
const devicePattern=/^\/dev\/dri\/renderD\d+$/;
function inspectNodes(){
 return (entries('/dev/dri')||[]).filter(n=>/^renderD\d+$/.test(n)).map(n=>{
  const device='/dev/dri/'+n;
  let character=false;try{character=fs.statSync(device).isCharacterDevice()}catch{}
  const driver=link('/sys/class/drm/'+n+'/device/driver');
  return {device,character,driver:driver?path.basename(driver):null};
 });
}
function nativeContrast(nodes,normal,forced){
 const trusted=nodes.filter(n=>n.character===true&&devicePattern.test(n.device)&&directDriver.test(n.driver||''));
 const devices=new Set(trusted.map(n=>n.device));
 const reasons=[];
 const draw=p=>p?.context===true&&p?.drawReadback===true&&p?.glError===0;
 if(!trusted.length)reasons.push('no-direct-render-device');
 if(!draw(normal)||normal.forcedSoftware!==false||!knownRenderer.test(normal.glRenderer||'')||softwareRenderer.test(normal.glRenderer||'')||!(normal.renderFds||[]).some(d=>devices.has(d)))reasons.push('native-default-not-proven-hardware');
 if(!draw(forced)||forced.forcedSoftware!==true||!softwareRenderer.test(forced.glRenderer||'')||!Array.isArray(forced.renderFds)||forced.renderFds.length)reasons.push('native-forced-not-proven-software');
 return {qualified:reasons.length===0,reasons,trustedDevices:[...devices].sort()};
}
function invokeEgl(probe,forced){
 const env={...process.env}; delete env.LIBGL_ALWAYS_SOFTWARE;
 if(forced)env.LIBGL_ALWAYS_SOFTWARE='1';
 const raw=execFileSync('python3',[probe],{env,encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']});
 const lines=raw.split('\n').filter(l=>l.startsWith('EC_LINUX_EGL '));
 if(lines.length!==1)throw Error('missing/ambiguous native EGL receipt');
 return JSON.parse(lines[0].slice('EC_LINUX_EGL '.length));
}
function qualifyNative(probe){
 const nodes=inspectNodes(),normal=invokeEgl(probe,false),forced=invokeEgl(probe,true);
 return {nodes,normal,forced,...nativeContrast(nodes,normal,forced)};
}
function isDescendant(pid,root=process.pid){
 let n=Number(pid);const seen=new Set();
 while(Number.isInteger(n)&&n>1&&!seen.has(n)){
  if(n===root)return true;
  seen.add(n);const stat=read('/proc/'+n+'/stat');
  if(!stat||stat.lastIndexOf(')')<0)return false;
  n=Number(stat.slice(stat.lastIndexOf(')')+2).split(/\s+/)[1]);
 }
 return false;
}
function parseFdInfo(raw){
 if(!raw)return null;
 const driver=raw.match(/^drm-driver:\s*(\S+)\s*$/m)?.[1];
 const client=raw.match(/^drm-client-id:\s*(\d+)\s*$/m)?.[1];
 const engines={};
 for(const line of raw.split('\n')){
  const m=line.match(/^drm-engine-((?:render|gfx|graphics)[\w-]*):\s*(\d+)\s+ns\s*$/i);
  if(m){const value=Number(m[2]);if(Number.isSafeInteger(value))engines[m[1]]=value}
 }
 return driver&&client!==undefined?{driver,client,engines}:null;
}
function processRenderActivity(pid){
 const root='/proc/'+pid,fdNames=entries(root+'/fd');
 if(fdNames===null)return null;
 const rows=[]; let unknown=false;
 for(const fd of fdNames){
  const device=link(root+'/fd/'+fd);
  if(device===null){unknown=true;continue}
  if(!devicePattern.test(device))continue;
  rows.push({device,info:parseFdInfo(read(root+'/fdinfo/'+fd))});
 }
 // Racy/unreadable links cannot prove absence of a hardware fd.
 return {readable:!unknown,rows};
}
function engineGrowth(before,after,trusted){
 const devices=new Set(trusted);
 const clients=new Map();
 for(const p of before.filter(p=>p.owned&&p.renderActivity?.readable)){
  for(const row of p.renderActivity.rows){
   if(!devices.has(row.device)||!row.info||!directDriver.test(row.info.driver))continue;
   for(const [engine,count] of Object.entries(row.info.engines))clients.set(JSON.stringify([p.id,row.device,row.info.driver,row.info.client,engine]),count);
  }
 }
 const evidence=[];
 for(const p of after.filter(p=>p.owned&&p.renderActivity?.readable)){
  for(const row of p.renderActivity.rows){
   if(!devices.has(row.device)||!row.info||!directDriver.test(row.info.driver))continue;
   for(const [engine,count] of Object.entries(row.info.engines)){
    const old=clients.get(JSON.stringify([p.id,row.device,row.info.driver,row.info.client,engine]));
    if(Number.isSafeInteger(old)&&Number.isSafeInteger(count)&&count>old)evidence.push({pid:p.id,device:row.device,driver:row.info.driver,client:row.info.client,engine,beforeNs:old,afterNs:count});
   }
  }
 }
 return evidence;
}
function browserContrast(before,after,trusted,arm){
 const owned=[before,after].map(rows=>rows.filter(p=>p.owned));
 if(arm==='default'){
  const evidence=engineGrowth(before,after,trusted);
  return {qualified:evidence.length>0,reason:'requires-increasing-owned-WebKit-render-engine-counter',evidence};
 }
 if(arm!=='forced-software')return {qualified:false,reason:'unknown-arm'};
 const noDevice=owned.every(rows=>rows.length>0&&rows.every(p=>p.renderActivity?.readable&&p.renderActivity.rows.length===0));
 return {qualified:noDevice,reason:'requires-readable-owned-WebKit-processes-with-no-render-node',ownedProcessCounts:owned.map(rows=>rows.length),renderNodeCounts:owned.map(rows=>rows.reduce((n,p)=>n+(p.renderActivity?.rows?.length||0),0))};
}
module.exports={inspectNodes,nativeContrast,qualifyNative,isDescendant,parseFdInfo,processRenderActivity,engineGrowth,browserContrast};
