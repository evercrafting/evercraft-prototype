#!/usr/bin/env node
// Read-only planning helper; the existing exact committed preflight and trusted gate
// remain authoritative. This never approves or dispatches a release.
import {sensitivePaths} from '../.github/release/sensitive-review.mjs';

const usage='Usage: node scripts/release-path-plan.mjs --modify app.js --add tests/mobile-regressions/example.browser.cjs [--remove path] [--rename old new]';
const operations=new Map([['--add','added'],['--modify','modified'],['--remove','removed'],['--rename','renamed']]);
function validPath(path){
  return typeof path==='string'&&path.length>0&&!path.startsWith('/')&&!path.startsWith('-')&&
    !path.includes('\\')&&!/[\x00-\x1f\x7f]/.test(path)&&!path.split('/').some(part=>!part||part==='.'||part==='..');
}
try{
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help'){console.log(usage);process.exit(0)}
  const files=[],seen=new Set();
  const addPath=path=>{
    if(!validPath(path)||seen.has(path))throw Error('Invalid or duplicate repository-relative path: '+String(path));
    seen.add(path);
  };
  while(args.length){
    const flag=args.shift(),status=operations.get(flag);
    if(!status)throw Error('Unknown operation: '+flag);
    const first=args.shift();addPath(first);
    if(status==='renamed'){
      const destination=args.shift();addPath(destination);
      files.push({filename:destination,previous_filename:first,status});
    }else files.push({filename:first,status});
  }
  if(!files.length)throw Error('Provide at least one planned changed path.');
  const paths=sensitivePaths(files);
  if(paths.length){
    console.log('PLANNED SENSITIVE — inspect before editing; preserve the protected contract and choose a legitimate routine approach if possible.');
    paths.forEach(path=>console.log('  '+path));
    console.log('A planned sensitivity result does not authorize a release. Only the committed preflight and trusted gate decide exact sensitivity.');
    process.exitCode=2;
  }else{
    console.log('PLANNED ROUTINE — no owner prompt expected for these paths. Exact committed preflight and mandatory protected checks still required.');
  }
}catch(error){
  console.error(error.message+'\n'+usage);
  process.exitCode=1;
}
