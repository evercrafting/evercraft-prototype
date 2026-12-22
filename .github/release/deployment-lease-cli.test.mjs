import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initialState} from './deployment-lease.mjs';
import {leaseCommand,apiClient,COORDINATOR} from './deployment-lease-cli.mjs';
const store=()=>{
 let state={...initialState(),frozen:false},n=1;const rev=()=>n.toString(16).padStart(40,'0');
 return {read:async()=>({revision:rev(),state:structuredClone(state)}),compareAndSwap:async(expected,next)=>{
  assert.equal(expected,rev());state=structuredClone(next);n++;return {revision:rev(),state:structuredClone(state)};
 }};
};
test('runner admission, assertion and release persist one job-bound lease',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'lease-test-')),s=store(),env={RUNNER_TEMP:dir,GITHUB_RUN_ID:'1',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'production'};
 const cmd=command=>leaseCommand({command,env,store:s});
 try{
  await cmd('acquire');await cmd('assert');assert((await s.read()).state.holder);
  await assert.rejects(cmd('acquire'),/already exists/);
  await assert.rejects(leaseCommand({command:'release',env:{...env,GITHUB_RUN_ATTEMPT:'2'},store:s}),/another runner/);
  await cmd('release');assert.equal((await s.read()).state.holder,null);
  await assert.rejects(readFile(join(dir,'evercraft-deployment-lease-production.json')),/ENOENT/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('a cancelled or failed job that never calls release retains the holder',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'lease-test-')),s=store(),env={RUNNER_TEMP:dir,GITHUB_RUN_ID:'1',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'production'};
 try{await leaseCommand({command:'acquire',env,store:s});assert((await s.read()).state.holder);}
 finally{await rm(dir,{recursive:true,force:true})}
 assert((await s.read()).state.holder);
});
test('credential missing and non-runner calls fail before state changes',async()=>{
 assert.throws(()=>apiClient(''),/credential unavailable/);
 const s=store();
 await assert.rejects(leaseCommand({command:'acquire',env:{},store:s}),/runner identity/);
 assert.equal((await s.read()).state.holder,null);
 assert.deepEqual(COORDINATOR,{repository:'evercrafting/evercraft-prototype',branch:'release-coordinator',path:'release/lease.json'});
});
