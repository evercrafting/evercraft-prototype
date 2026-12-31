// Inactive Pages adapter. Only the protected release boot layer may supply
// publication bindings; never construct them from provider/cache JSON.
import { resolveFormatConsumer } from './format-consumer-v1.mjs';
import { prepareCommanderDeckPolicy } from './commander-deck-policy-v1.mjs';
import { supplementVerifiedPolicyCatalog } from './policy-catalog-supplement-v1.mjs';

export async function preparePagesCommanderReader({
  published=null, retained=null, now, maxAgeMs,
}={}) {
  const verify = async candidate => {
    if (!candidate || candidate.activation?.formatId!=='commander') return null;
    const activation=structuredClone(candidate.activation);
    if (!(candidate.bytes instanceof Uint8Array)||candidate.bytes.byteLength>512*1024) return null;
    const payload={bytes:Uint8Array.from(candidate.bytes),trustedReceipt:activation};
    // Confirm the effective policy, not just the hash of an artifact that can
    // also contain future versions. Freeze time at last successful verification.
    const at=activation.verifiedAt;
    if(typeof at!=='string'||at>now) return null;
    try {
      const anchor=await resolveFormatConsumer({published:payload,formatId:'commander',now:at,maxAgeMs});
      return anchor.latest?.versionId===activation.versionId
        && anchor.latest.artifactSha256===activation.artifactSha256
        && anchor.status==='verified-current' ? payload : null;
    } catch { return null; }
  };
  const [incoming, previous]=await Promise.all([verify(published),verify(retained)]);
  const consumer=await resolveFormatConsumer({
    published:incoming,retained:previous??(retained==null?null:{}),
    formatId:'commander',now,maxAgeMs,
  });
  const selected=[incoming,previous].find(x=>x
    && x.trustedReceipt.publishedAt===consumer.latest?.publishedAt
    && x.trustedReceipt.artifactSha256===consumer.latest?.artifactSha256
    && x.trustedReceipt.verifiedAt===consumer.latest?.lastVerifiedAt);
  const a=selected?.trustedReceipt;
  const view=a?consumer.versionAt(a.verifiedAt):null;
  const current=Boolean(view&&consumer.status==='verified-current'
    && consumer.latest.versionId===view.versionId);
  const status=current?'current':view?'last-verified':'unavailable';
  const deckPolicy=current?prepareCommanderDeckPolicy(consumer,now):null;
  return Object.freeze({
    status,
    versionId:view?.versionId??null,
    lastVerifiedAt:a?.verifiedAt??null,
    brackets:()=>view?.listBrackets()??null,
    policyHistory:()=>current?consumer.policyHistory():[],
    guide:()=>current?view.listBrackets().map(row=>({...row,checks:view.evaluateRestrictions(new Map(),row.id).results.filter(check=>check.scope==='bracket')})):null,
    supplementCatalog:options=>supplementVerifiedPolicyCatalog({...options,policy:current?consumer:null}),
    card:(oracleId,role,providerStatus)=>{
      const gameChanger=view?.inspectCard(oracleId,role)?.gameChanger?.listed??null;
      const disposition=current?consumer.catalogBanFilter({oracleId,role,providerStatus}).disposition:null;
      return {status,gameChanger,disposition,providerStatus};
    },
    assess:(input)=>current?consumer.assessBracket(input):null,
    assessDeck:(input)=>deckPolicy?.assessDeck(input)??null,
    evaluateReplacement:(input)=>deckPolicy?.evaluateReplacement(input)??null,
    // Read-only access to older policy for displaying a historical assessment.
    // The stored result, preference, and proprietary score remain untouched.
    history:(at)=>a&&at<=a.verifiedAt?consumer.versionAt(at):null,
  });
}
