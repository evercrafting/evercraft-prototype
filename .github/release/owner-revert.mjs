// Exact owner-created GitHub Revert of the immediately preceding verified Pages release.
// No database, backend, broker, release infrastructure or arbitrary historical changes.
import {verifiedHistoricalRelease} from './live-baseline.mjs';
const REPO='evercrafting/evercraft-prototype',OWNER=363277990,SHA=/^[a-f0-9]{40}$/;
export function ownerRevertIntent(p,repo){
 return repo===REPO&&p?.user?.id===OWNER&&p.user.login==='evercrafting'&&p.user.type==='User'&&
  p.head?.repo?.full_name===repo&&p.base?.ref==='main'&&/^revert-[0-9]+-/.test(p.head.ref||'')&&/^Revert "/.test(p.title||'');
}
export async function exactOwnerRevert({api,repo,p,main,sensitive}){
 if(!ownerRevertIntent(p,repo)||sensitive||p.state!=='open'||p.draft||!SHA.test(main||'')||!SHA.test(p.head.sha||''))return false;
 try{
  const [bad,candidate]=await Promise.all([api('repos/'+repo+'/git/commits/'+main),api('repos/'+repo+'/git/commits/'+p.head.sha)]);
  if(bad.sha!==main||candidate.sha!==p.head.sha||bad.parents?.length!==1||candidate.parents?.length!==1||candidate.parents[0].sha!==main)return false;
  const target=bad.parents[0].sha;
  if(!SHA.test(target)||!await verifiedHistoricalRelease({api,repo,main:target}))return false;
  const previous=await api('repos/'+repo+'/git/commits/'+target);
  if(previous.sha!==target||!SHA.test(previous.tree?.sha||'')||candidate.tree?.sha!==previous.tree.sha)return false;
  const ref=await api('repos/'+repo+'/git/ref/heads/main');
  return ref?.object?.sha===main;
 }catch{return false;}
}
