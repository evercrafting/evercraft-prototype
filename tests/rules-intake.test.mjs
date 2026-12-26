import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {findings,issuePlan} from '../scripts/live-monitor/rules-intake.mjs';
const now='2026-12-21T12:00:00.000Z', old='2026-12-19T12:00:00.000Z';
const hash='a'.repeat(64),changed='b'.repeat(64),revision='e'.repeat(40);
const article='https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026';
const unrelated='https://magic.wizards.com/en/news/announcements/secret-lair-announces-doomsdrop';
const novel='https://magic.wizards.com/en/news/announcements/commander-banned-and-restricted-january-2027';
function fixture(){
 const registryBytes=Buffer.from('{}');
 const artifactSha256=createHash('sha256').update(registryBytes).digest('hex');
 const sources=Object.fromEntries(Object.entries({announcements:'/en/news/announcements',commander:'/en/formats/commander',bannedRestricted:'/en/banned-restricted-list',rulesIndex:'/en/rules'}).map(([k,v])=>[k,{url:'https://magic.wizards.com'+v,sha256:hash,lastVerifiedAt:now}]));
 sources.announcements.links=[article,novel,unrelated].sort();
 const row=url=>({url,observedAt:now,receiptSha256:hash,listingSha256:hash});
 const checked={outcome:'verified',verifiedAt:now};
 return {now,registryBytes,observation:{schemaVersion:1,checkedAt:now,sources,failedSources:[],pendingAnnouncements:[row(article),row(unrelated)]},seal:{schemaVersion:1,status:{schemaVersion:1,commander:{artifactSha256,check:{...checked}},comprehensive:{artifactSha256:hash,sourceSha256:hash,check:{...checked}}},proof:{monitoring:{checkedAt:now,acceptedAnnouncements:[article],sourceHashes:{commander:hash,bannedRestricted:hash,rulesIndex:hash}}}},status:{sha256:hash,artifactSha256:hash,checkedAt:now,interactionReviewNeeded:false},row};
}
test('current accepted source and unrelated product news do not open review',()=>assert.deepEqual(findings(fixture()),[]));
test('new official pending rules announcement yields durable intake',()=>{
 const f=fixture();f.observation.pendingAnnouncements.push(f.row(novel));
 assert.deepEqual(findings(f),['Unreviewed official announcement: '+novel]);
});
test('format change without news and new CR bytes require review',()=>{
 const f=fixture();f.observation.sources.commander.sha256=changed;f.status.sha256=changed;f.status.interactionReviewNeeded=true;
 assert.deepEqual(findings(f),['New Comprehensive Rules require interaction compatibility review','New Comprehensive Rules source differs from sealed policy','Official format source fingerprints differ from admitted policy']);
});
test('stale seal cannot be hidden by fresh observation or CR',()=>{
 const f=fixture();f.seal.status.commander.check.verifiedAt=old;
 assert.deepEqual(findings(f),['Commander policy has not been re-verified within 24 hours']);
});
test('invalid registry and failed observer are not healthy',()=>{
 const f=fixture();f.registryBytes=Buffer.from('altered');f.observation.failedSources=['commander'];
 assert.deepEqual(findings(f),['Commander policy seal or registry cannot be verified','Official source observation unavailable, invalid or older than 24 hours']);
});
test('future or stale verification clock fails closed',()=>{
 const f=fixture();f.status.checkedAt='2026-12-22T12:00:00.000Z';f.observation.checkedAt=old;
 assert.equal(findings(f).length,2);
});
test('one issue, no churn from unchanged findings, new findings update and reopen',()=>{
 const p=['Unreviewed official announcement: '+novel];
 const create=issuePlan(null,p,revision);assert.equal(create.method,'POST');
 const existing={number:42,state:'open',body:create.payload.body};
 assert.equal(issuePlan(existing,p,'f'.repeat(40)),null);
 assert.equal(issuePlan({...existing,state:'closed'},p,revision).payload.state,'open');
 assert.equal(issuePlan(existing,['different evidence'],revision).path,'/issues/42');
 const recovered=issuePlan(existing,[],revision);
 assert.equal(recovered.method,'PATCH');assert.equal(recovered.payload.state,undefined);
 assert.equal(issuePlan({...existing,body:recovered.payload.body},[],revision),null);
 assert.equal(issuePlan(null,[],revision),null);
});
