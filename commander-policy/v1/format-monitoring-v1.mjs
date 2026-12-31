// Read-only shared format observation boundary. The caller must authenticate
// these exact bytes from the protected publisher's immutable Git tree.
const sha=/^[a-f0-9]{64}$/;
const urls=Object.freeze({announcements:'/en/news/announcements',commander:'/en/formats/commander',
 bannedRestricted:'/en/banned-restricted-list',rulesIndex:'/en/rules'});
const origin='https://magic.wizards.com';
const announcement=/^https:\/\/magic\.wizards\.com\/en\/news\/(?:announcements|feature)\/[a-z0-9-]+$/;
const concerning=/commander|game-changers?|brackets?|banned|restricted|(?:^|-)rules(?:-|$)|format-update/i;
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const valid=(x,now,maxAge)=>instant(x)&&Date.parse(x)<=Date.parse(now)&&Date.parse(now)-Date.parse(x)<=maxAge;
export function inspectFormatMonitoring(observation,acceptedAnnouncements,now,maxAgeMs=24*60*60*1000){
 const unavailable=()=>({status:'unavailable',proof:null});
 const p=observation,rows=p?.sources;
 if(!instant(now)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<0||
  p?.schemaVersion!==1||!Array.isArray(p.failedSources)||p.failedSources.length||
  !valid(p.checkedAt,now,maxAgeMs)||!rows||
  !Object.entries(urls).every(([key,path])=>rows[key]?.url===origin+path&&sha.test(rows[key].sha256??'')&&rows[key].lastVerifiedAt===p.checkedAt)||
  !Array.isArray(rows.announcements.links)||rows.announcements.links.length<3||
  !rows.announcements.links.every((url,i)=>announcement.test(url)&&(!i||rows.announcements.links[i-1]<url))||
  !Array.isArray(p.pendingAnnouncements)||!Array.isArray(acceptedAnnouncements)||
  !acceptedAnnouncements.every(url=>announcement.test(url)))return unavailable();
 const accepted=new Set(acceptedAnnouncements);
 let pending=false;
 for(const row of p.pendingAnnouncements){
  if(!announcement.test(row?.url??'')||!sha.test(row.listingSha256??'')||
   !sha.test(row.receiptSha256??'')||!instant(row.observedAt)||Date.parse(row.observedAt)>Date.parse(p.checkedAt))
   return unavailable();
  if(concerning.test(row.url.split('/').at(-1))&&!accepted.has(row.url))pending=true;
 }
 if(pending)return {status:'pending-review',proof:null};
 return {status:'verified',proof:{checkedAt:p.checkedAt,acceptedAnnouncements:[...accepted].sort(),
  sourceHashes:Object.fromEntries(['commander','bannedRestricted','rulesIndex'].map(key=>[key,rows[key].sha256]))}};
}

export function compatibleFormatMonitoring(expected,observed){
 return Boolean(expected&&observed&&instant(expected.checkedAt)&&instant(observed.checkedAt)&&
  Date.parse(observed.checkedAt)>=Date.parse(expected.checkedAt)&&
  Array.isArray(expected.acceptedAnnouncements)&&
  ['commander','bannedRestricted','rulesIndex'].every(key=>sha.test(expected.sourceHashes?.[key]??'')&&
  expected.sourceHashes[key]===observed.sourceHashes?.[key]));
}
