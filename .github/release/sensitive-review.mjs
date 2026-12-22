// Trusted helpers: classify every changed path and require a genuine, run-bound
// GitHub deployment approval for sensitive repository changes. No PR labels,
// comments, actor name, or candidate-controlled file can authorize this path.
export const SENSITIVE_ENV='sensitive-release';
const SENSITIVE=[/^\.github\//,/^CNAME$/,/^\.nojekyll$/,/^\.well-known\//];
export async function changedPaths(api,repo,pr,expected){
  if(!Number.isSafeInteger(expected)||expected<0||expected>3000)throw Error('PR file list exceeds verification bound');
  const files=[];
  for(let page=1;page<=30;page++){
    const batch=await api('repos/'+repo+'/pulls/'+pr+'/files?per_page=100&page='+page);
    if(!Array.isArray(batch)||batch.some(f=>typeof f?.filename!=='string'||!f.filename))throw Error('Invalid PR file list');
    files.push(...batch);
    if(batch.length<100)break;
  }
  if(files.length!==expected||new Set(files.map(f=>f.filename)).size!==expected)throw Error('Incomplete or unstable PR file list');
  return files;
}
export function sensitivePaths(files){
  return [...new Set(files.flatMap(f=>[f.filename,f.previous_filename]).filter(n=>typeof n==='string'&&SENSITIVE.some(r=>r.test(n))))].sort();
}
export function ownerApproved({reviews,owner,environment,attempt,jobResult}){
  if(attempt!=='1'||jobResult!=='success'||!Array.isArray(reviews)||owner?.type!=='User'||
    !Number.isSafeInteger(owner.id)||environment?.name!==SENSITIVE_ENV||!Number.isSafeInteger(environment.id))return false;
  const configured=environment.protection_rules?.find(r=>r.type==='required_reviewers');
  if(!configured||!Array.isArray(configured.reviewers)||configured.reviewers.length!==1||
     configured.reviewers[0].type!=='User'||configured.reviewers[0].reviewer?.id!==owner.id)return false;
  const relevant=reviews.filter(r=>Array.isArray(r.environments)&&r.environments.some(e=>e.id===environment.id&&e.name===SENSITIVE_ENV));
  return relevant.length===1&&relevant[0].state==='approved'&&relevant[0].user?.id===owner.id&&relevant[0].user?.type==='User';
}
