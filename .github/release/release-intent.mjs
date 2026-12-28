// A ready same-repository PR from the verified EverCraft owner identity
// is the standing release authorization. A draft or explicit hold is never
// authorization. This does not satisfy, alter or bypass any required check,
// independent review, sensitive-policy approval or prior-live verification.
const REPO='evercrafting/evercraft-prototype', OWNER=363277990;
const HOLD=/review[ -]only|no[ -]deploy|no deployment|held integration|rehears|\bdrill\b|disposable|do not (merge|publish|deploy|release)|never merge|qa[ -]only|not for (merge|release|deploy)/i;
const isOwner=(p,repo)=>repo===REPO&&p?.user?.id===OWNER&&p.user.type==='User'&&p.user.login==='evercrafting';
export function ownerExplicitHold(p,repo){
  return isOwner(p,repo)&&HOLD.test([p.title,p.body||'',...(p.labels||[]).map(l=>l.name)].join('\n'));
}
export function ownerReleaseIntent(p,repo){
  return isOwner(p,repo)&&p.state==='open'&&p.draft===false&&
    p.base?.ref==='main'&&p.head?.repo?.full_name===repo&&
    typeof p.head.ref==='string'&&!p.head.ref.startsWith('qa/')&&p.number!==504&&
    !ownerExplicitHold(p,repo);
}
