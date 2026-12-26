import test from 'node:test';
import assert from 'node:assert/strict';
import {changedPaths,sensitivePaths,requiresResponsiveLayout,ownerApproved,SENSITIVE_ENV} from '../.github/release/sensitive-review.mjs';
const owner={type:'User',id:123},environment={name:SENSITIVE_ENV,id:456,protection_rules:[{type:'required_reviewers',reviewers:[{type:'User',reviewer:{id:123}}]}]};
const approval={state:'approved',user:owner,environments:[{id:456,name:SENSITIVE_ENV}]};
const good={owner,environment,reviews:[approval],attempt:'1',jobResult:'success'};
test('sensitive names and rename origins are covered without gating normal work',()=>{
 assert.deepEqual(sensitivePaths([{filename:'app.js'},{filename:'x',previous_filename:'.github/workflows/a.yml'},{filename:'CNAME'},{filename:'.well-known/x'}]),['.github/workflows/a.yml','.well-known/x','CNAME']);
 assert.deepEqual(sensitivePaths([{filename:'src/main.js'},{filename:'tests/app.test.mjs'}]),[]);
});
test('tests cannot silently disappear or weaken critical release contracts',()=>{
 assert.deepEqual(sensitivePaths([
  {filename:'tests/old.test.cjs',status:'removed'},
  {filename:'archive/helper.cjs',previous_filename:'tests/support/helper.cjs',status:'renamed'},
  {filename:'tests/interaction-scroll-pacing.browser.cjs',status:'modified'},
  {filename:'tests/installed-signout-brand.browser.cjs',status:'modified'},
  {filename:'tests/ordinary.test.cjs',status:'modified'},
  {filename:'tests/new.test.cjs',status:'added'},
 ]),['tests/installed-signout-brand.browser.cjs','tests/interaction-scroll-pacing.browser.cjs','tests/old.test.cjs','tests/support/helper.cjs']);
});
test('the new motion history and artwork scheduling contracts and exact shell pins are protected',()=>{
 const critical=['tests/motion-settle.test.cjs','tests/feed-input-budget.test.cjs','tests/library-responsive.browser.cjs','tests/fullscreen-detail-return.test.cjs','tests/artwork-readiness.test.cjs','tests/shell-app-pin-compatibility.test.cjs','tests/release-generated-shell-merge.test.mjs'];
 assert.deepEqual(sensitivePaths(critical.map(filename=>({filename,status:'modified'}))),critical.slice().sort());
 assert.deepEqual(sensitivePaths(critical.map(filename=>({filename,status:'added'}))),[]);
});
test('current verified card, sheet, motion, native touch and rollback contracts cannot be changed silently',()=>{
 const critical=[
  'tests/adaptive-greeting.browser.cjs',
  'tests/adaptive-greeting.test.cjs',
  'tests/card-background-reveal.browser.cjs',
  'tests/card-browse-density.browser.cjs',
  'tests/card-browse-density.test.cjs',
  'tests/card-directory-grid-list-polish.browser.cjs',
  'tests/card-scan-corners.test.cjs',
  'tests/card-viewer-dismissal.browser.cjs',
  'tests/deck-sheet-notifications-parity.browser.cjs',
  'tests/decklist-shared-transition.test.cjs',
  'tests/decklist-viewer-backdrop.browser.cjs',
  'tests/discovery-card-open.browser.cjs',
  'tests/explore-title-motion.browser.cjs',
  'tests/floating-control-contract.test.cjs',
  'tests/home-cinematic.browser.cjs',
  'tests/home-expansion-link.browser.cjs',
  'tests/home-responsive.browser.cjs',
  'tests/native-touch-callout.test.cjs',
  'tests/non-card-sheet-pull.browser.cjs',
  'tests/non-card-sheet-pull.test.cjs',
  'tests/non-card-sheet-routes.browser.cjs',
  'tests/notification-inbox.browser.cjs',
  'tests/notification-swipe-fresh-contact.test.cjs',
  'tests/notifications-center.browser.cjs',
  'tests/owner-revert.test.mjs',
  'tests/primary-banner-captions.browser.cjs',
  'tests/primary-entry-lifecycle.test.cjs',
  'tests/support/native-touch-callout.cjs',
  'tests/support/sheet-raster-controls.cjs',
  'tests/sheet-raster-controls.test.cjs',
 ];
 assert.deepEqual(sensitivePaths(critical.map(filename=>({filename,status:'modified'}))),critical.slice().sort());
 assert.deepEqual(sensitivePaths(critical.map(filename=>({filename,status:'added'}))),[]);
 assert.deepEqual(sensitivePaths([{filename:'tests/ordinary.test.cjs',status:'modified'},{filename:'app.js',status:'modified'}]),[]);
});
test('complete paginated file list required',async()=>{
 const batch=Array.from({length:100},(_,i)=>({filename:'file'+i}));
 assert.equal((await changedPaths(async p=>p.endsWith('page=1')?batch:[{filename:'last'}],'a/b',1,101)).length,101);
 await assert.rejects(changedPaths(async()=>[{filename:'only'}],'a/b',1,2),/Incomplete/);
 await assert.rejects(changedPaths(async()=>[{filename:'dup'},{filename:'dup'}],'a/b',1,2),/Incomplete/);
 await assert.rejects(changedPaths(async()=>[],'a/b',1,3001),/bound/);
});
test('only native exact-run owner approval can admit a sensitive change',()=>{
 assert.equal(ownerApproved(good),true);
 for(const patch of [{reviews:[]},{attempt:'2'},{jobResult:'skipped'},{jobResult:'failure'},
  {reviews:[{...approval,user:{type:'User',id:124}}]},
  {reviews:[{...approval,user:{type:'Bot',id:123}}]},
  {reviews:[{...approval,state:'rejected'}]},
  {reviews:[approval,approval]},
  {reviews:[{...approval,environments:[{id:999,name:SENSITIVE_ENV}]}]},
  {environment:{...environment,protection_rules:[]}},
  {environment:{...environment,protection_rules:[{type:'required_reviewers',reviewers:[{type:'User',reviewer:{id:124}}]}]}},
  {environment:{...environment,name:'github-pages'}},{owner:{type:'Organization',id:123}}])
  assert.equal(ownerApproved({...good,...patch}),false,JSON.stringify(patch));
});

test('routine application fixes, independent regression additions and PR description edits need no native review',()=>{
 const routine=[{filename:'app.js',status:'modified'},{filename:'assets/new.svg',status:'added'},{filename:'tests/new-regression.test.cjs',status:'added'},{filename:'tests/ordinary.test.cjs',status:'modified'},{filename:'.github/pull_request_template.md',status:'modified'}];
 assert.deepEqual(sensitivePaths(routine),[]);
});
test('routine metadata exception cannot cover deletion, renames, configuration or protected regression edits',()=>{
 const template='.github/pull_request_template.md';
 for(const change of [{filename:template,status:'removed'},{filename:template,status:'added'},{filename:template,status:'renamed',previous_filename:'.github/workflows/release-gate.yml'},{filename:'docs/template.md',status:'renamed',previous_filename:template},{filename:template},{filename:'.github/workflows/release-gate.yml',status:'modified'},{filename:'tests/home-responsive.browser.cjs',status:'modified'},{filename:'tests/old.test.cjs',status:'removed'}]) assert.ok(sensitivePaths([change]).length,JSON.stringify(change));
});

test('bounded visual target edits are ordinary but protected executable contracts remain sensitive',()=>{
 const target='tests/fixtures/responsive-layout-targets.json';
 const routine=[{filename:'styles.css',status:'modified'},{filename:target,status:'modified'}];
 assert.deepEqual(sensitivePaths(routine),[]);
 assert.equal(requiresResponsiveLayout(routine),true);
 assert.equal(requiresResponsiveLayout([{filename:'app.js',status:'modified'}]),false);
 for(const filename of ['tests/support/responsive-layout-targets.cjs','tests/responsive-layout-targets.test.cjs','tests/home-responsive.browser.cjs','tests/library-responsive.browser.cjs']){
  assert.deepEqual(sensitivePaths([{filename,status:'modified'}]),[filename]);
  assert.equal(requiresResponsiveLayout([{filename,status:'modified'}]),true);
 }
 for(const status of ['removed','renamed','added','changed',undefined])assert.ok(sensitivePaths([{filename:target,status}]).includes(target));
 assert.equal(requiresResponsiveLayout([{filename:'archive.json',previous_filename:target,status:'renamed'}]),true);
});

test('cinematic data-only target changes are ordinary; every executable contract remains protected',()=>{
 const target='tests/fixtures/cinematic-visual-targets.json';
 assert.deepEqual(sensitivePaths([{filename:'styles.css',status:'modified'},{filename:'app.js',status:'modified'},{filename:target,status:'modified'}]),[]);
 for(const filename of ['tests/support/cinematic-visual-targets.cjs','tests/cinematic-visual-targets.test.cjs','tests/mobile-regressions/cinematic-caption-palette.browser.cjs','tests/artwork-profile-readiness.browser.cjs'])
  assert.deepEqual(sensitivePaths([{filename,status:'modified'}]),[filename]);
 for(const status of ['removed','renamed','added','changed',undefined])assert.ok(sensitivePaths([{filename:target,status}]).includes(target));
 assert.ok(sensitivePaths([{filename:'tests/fixtures/other.json',previous_filename:target,status:'renamed'}]).includes(target));
 assert.ok(sensitivePaths([{filename:target,previous_filename:'tests/fixtures/other.json',status:'renamed'}]).includes(target));
});
