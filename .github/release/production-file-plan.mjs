// Enumerate the whole changed public asset set; never silently truncate a diff.
import {criticalAssets} from './verify-assets.mjs';

const publicPath=path=>typeof path==='string'&&path.length>0&&!/^(\.|tests\/|_)/.test(path);
export async function productionFilePlan({api,repo,sha}){
  const want=new Map(criticalAssets.map(path=>[path,'present']));
  let complete=false;
  for(let page=1;page<=31;page++){
    const commit=await api('repos/'+repo+'/commits/'+sha+'?per_page=100&page='+page);
    if(commit?.sha!==sha||!Array.isArray(commit.files))throw Error('cannot enumerate the pinned commit files');
    for(const f of commit.files){
      if(publicPath(f.filename))want.set(f.filename,f.status==='removed'?'removed':'present');
      if(f.status==='renamed'&&publicPath(f.previous_filename))want.set(f.previous_filename,'removed');
    }
    if(commit.files.length<100){complete=true;break;}
    if(page===30)break; // GitHub commits API caps its changed-file listing at 3000.
  }
  if(!complete)throw Error('changed asset list reached API limit; cannot certify partial coverage');
  for(const path of criticalAssets)if(want.get(path)!=='present')throw Error('critical asset removed: '+path);
  return want;
}
