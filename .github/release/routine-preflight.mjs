import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sensitivePaths} from './sensitive-review.mjs';

// Read-only worker guidance, never an authorization receipt. The trusted
// gate independently resolves the exact PR/head/base and all changed paths.
export function parseNameStatus(text){
  if(!text)return [];
  const fields=text.split('\0');
  if(fields.pop()!=='')throw Error('Invalid NUL-terminated git diff');
  const files=[];
  while(fields.length){
    const code=fields.shift(),filename=fields.shift();
    if(!filename)throw Error('Incomplete git diff');
    if(/^R\d+$/.test(code)||/^C\d+$/.test(code)){
      const destination=fields.shift();
      if(!destination)throw Error('Incomplete rename/copy');
      files.push({filename:destination,previous_filename:filename,status:code[0]==='R'?'renamed':'changed'});
    }else{
      const status={A:'added',M:'modified',D:'removed',T:'changed',U:'changed',X:'changed',B:'changed'}[code];
      if(!status)throw Error('Unknown git diff status '+code);
      files.push({filename,status});
    }
  }
  return files;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const base=process.argv[2]||'origin/main';
    const result=spawnSync('git',['diff','--name-status','-z','--find-renames',base+'...HEAD','--'],{encoding:'utf8'});
    if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||'Git diff failed');
    const paths=sensitivePaths(parseNameStatus(result.stdout));
    if(paths.length){
      console.log('SENSITIVE — native exact-run owner review required for:\n'+paths.join('\n'));
      console.log('For routine work, use independent append-only mobile cases or the approved bounded layout and cinematic target fixtures. Never remove or weaken existing assertions to avoid review.');
      process.exitCode=2;
    }else console.log('ROUTINE — automatic protected release lane; all mandatory checks still apply.');
  }catch(error){console.error(error);process.exitCode=1}
}
