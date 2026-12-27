import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('replay Commander triggers and rejected admissions against a disposable Git remote',{skip:process.platform==='win32'},()=>{
 const result=spawnSync('python3',['tests/rules-sync-publication.test.py'],{
   cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',timeout:60000
 });
 assert.equal(result.status,0,result.stderr+result.stdout);
});
