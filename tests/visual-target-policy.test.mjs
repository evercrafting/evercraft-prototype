import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sensitivePaths} from '../.github/release/sensitive-review.mjs';
import {runMobileRegressions,MOBILE_REGRESSION_DIR,VISUAL_TARGET_DIR} from '../.github/release/run-mobile-regressions.mjs';
const dock=VISUAL_TARGET_DIR+'/primary-dock-glass.json',notice=VISUAL_TARGET_DIR+'/notifications-center.json',newCase='tests/mobile-regressions/new-visual.browser.cjs',newFixture=VISUAL_TARGET_DIR+'/new-visual.json';
test('existing visual data targets and new paired independent cases require no native owner click',()=>{
 assert.deepEqual(sensitivePaths([{filename:'styles.css',status:'modified'},{filename:dock,status:'modified'},{filename:notice,status:'modified'}]),[]);
 assert.deepEqual(sensitivePaths([{filename:newCase,status:'added'},{filename:newFixture,status:'added'}]),[]);
});
test('protected test logic, target schema changes, removed fixtures, aliases, malformed names and unpaired additions remain sensitive',()=>{
 for(const filename of ['tests/support/visual-targets.cjs','tests/visual-targets.test.cjs','tests/visual-target-policy.test.mjs','tests/mobile-regressions/primary-dock-glass.browser.cjs','tests/notifications-center.browser.cjs','tests/deck-sheet-notifications-parity.browser.cjs','.github/release/run-mobile-regressions.mjs','.github/release/sensitive-review.mjs'])
  assert.deepEqual(sensitivePaths([{filename,status:'modified'}]),[filename]);
 for(const file of [
   {filename:dock,status:'removed'},{filename:dock,status:'renamed',previous_filename:notice},{filename:dock,status:'changed'},
   {filename:notice,status:'added'},{filename:newFixture,status:'added'},{filename:dock+'\n',status:'modified'},
   {filename:VISUAL_TARGET_DIR+'/sub/target.json',status:'modified'},{filename:VISUAL_TARGET_DIR,status:'modified'},
   {filename:VISUAL_TARGET_DIR+'/package.json',status:'added'}
 ])assert(sensitivePaths([file]).length,JSON.stringify(file));
});
const json=value=>JSON.stringify(value,null,2)+'\n';
function setup(t){
 const root=mkdtempSync(join(tmpdir(),'visual-policy-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const tests=join(root,MOBILE_REGRESSION_DIR),fixtures=join(root,VISUAL_TARGET_DIR);
 mkdirSync(tests,{recursive:true});mkdirSync(fixtures,{recursive:true});
 for(const name of ['alpha','beta','gamma'])writeFileSync(join(tests,name+'.browser.cjs'),'// case');
 const file=join(fixtures,'alpha.json');writeFileSync(file,json({glyphPx:28}));
 return {root,fixtures,file};
}
test('every mandatory shard verifies visual data inventory and detects changes before passing',t=>{
 const {root,file}=setup(t);for(const engine of ['chromium','webkit'])for(const shard of [0,1,2])
  assert.equal(runMobileRegressions(root,{engine,shard,log:()=>{},spawn:()=>({status:0})}),1);
 assert.throws(()=>runMobileRegressions(root,{engine:'webkit',shard:1,log:()=>{},spawn:()=>{writeFileSync(file,json({glyphPx:30}));return {status:0}}}),/Visual target fixture inventory changed/);
});
test('orphan, malformed, non-scalar, symlink or duplicate-key fixture stops the complete lane',t=>{
 const {root,fixtures,file}=setup(t);
 const invoke=()=>runMobileRegressions(root,{engine:'webkit',log:()=>{},spawn:()=>({status:0})});
 for(const bad of [{glyphPx:28,skip:true},{glyphPx:"28px"},{glyphPx:513},{glyphPx:{size:28}},{glyphPx:28.5}]){
  writeFileSync(file,json(bad));assert.throws(invoke,/Invalid data-only/);
 }
 writeFileSync(file,'{"glyphPx":28,"glyphPx":29}\n');assert.throws(invoke,/Invalid data-only/);
 writeFileSync(file,json({glyphPx:28}));
 const orphan=join(fixtures,'orphan.json');writeFileSync(orphan,json({glyphPx:28}));assert.throws(invoke,/Invalid visual target fixture/);rmSync(orphan);
 symlinkSync(file,join(fixtures,'beta.json'));assert.throws(invoke,/Invalid visual target fixture/);
});
