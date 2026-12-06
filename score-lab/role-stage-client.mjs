import {sampleRoleFromAnalysis,reserveRoleSample,validRoleSample} from "./role-evidence.mjs";
export async function submitStageRole({deck,run,oracleCardLookup,randomIndex,storage,globalPrivacyControl,send,enabled=false,now=Date.now()}) {
  if (!enabled || globalPrivacyControl===true || typeof send!=="function" || !deck ||
      run?.manual!==true || run.incomplete || ["sample","showcase"].includes(deck.kind) ||
      !run.evidence?.cards || !Array.isArray(deck.cmd) || !deck.cards) return false;
  const excluded=new Set(deck.cmd), cards=[];
  for (const [key,count] of Object.entries(deck.cards)) {
    if (!Number.isInteger(count) || count<1 || excluded.has(key)) continue;
    const card=oracleCardLookup(key);
    if (card) cards.push({key,oracleId:card.oracle_id ?? card.oid,basic:card.basic===true ||
      /\bBasic\s+Land\b/i.test(card.type_line ?? card.tl ?? "")});
  }
  const sample=sampleRoleFromAnalysis({cards,evidence:run.evidence.cards,
    model:run.engine?.scoreEvidence?.version,plan:run.engine?.plan?.id,manual:true,incomplete:false},randomIndex);
  if (!sample || !validRoleSample(sample) || !reserveRoleSample(storage,{now,globalPrivacyControl})) return false;
  try {return await send(sample)===true;} catch {return false;}
}
