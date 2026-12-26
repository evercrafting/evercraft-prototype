import {readStagedCommanderCandidate} from '../../commander-policy/v1/commander-candidate-source-v1.mjs';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [directory,expectedTip,mode]=process.argv.slice(2);
if(process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='schedule')throw Error('Protected scheduled reader only');
const candidate=await readStagedCommanderCandidate({allowActive:mode==='--active'});
if(!candidate||candidate.tip!==expectedTip||candidate.active!==(mode==='--active'))throw Error('Exact staged candidate no longer current');
for(const [name,data] of Object.entries({'prior-registry.json':candidate.priorBytes,'registry.json':candidate.candidateBytes,'candidate-receipt.json':candidate.receiptBytes,'comprehensive.json':candidate.comprehensiveBytes,'successor-anchor.json':candidate.anchorBytes,'exact-oracle-identities.json':candidate.identityBytes,'origin.json':Buffer.from(JSON.stringify({revision:candidate.originRevision,tip:candidate.tip,active:candidate.active,activeQuarantined:candidate.activeQuarantined,activeConsumerRevisions:candidate.activeConsumerRevisions,stagedAt:candidate.stagedAt}))}))writeFileSync(join(directory,name),data,{flag:'wx'});
