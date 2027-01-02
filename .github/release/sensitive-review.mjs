// Trusted helpers: classify every changed path and require a genuine, run-bound
// GitHub deployment approval for sensitive repository changes. No PR labels,
// comments, actor name, or candidate-controlled file can authorize this path.
import {isMobileRegressionPath,touchesMobileRegression,isVisualTargetPath,touchesVisualTargets} from './run-mobile-regressions.mjs';
export const SENSITIVE_ENV='sensitive-release';
const PROTECTED_REGRESSION=/^tests\/(?:installed-(?:signout-brand|social-full-screen)\.browser\.cjs|interaction-scroll-pacing\.browser\.cjs|scroll-pacing-(?:metrics|fixture)\.test\.cjs|support\/scroll-pacing-(?:metrics|fixture)\.cjs|overlay-interruption\.browser\.cjs|shared-sheet-exit-lifecycle\.browser\.cjs|fullscreen-detail-roundtrip\.browser\.cjs|viewer-shared-transition\.browser\.cjs|deck-library-navigation\.browser\.cjs|artwork-profile-readiness\.browser\.cjs|static-browse-rim\.browser\.cjs|static-library-material\.browser\.cjs|library-responsive\.browser\.cjs|feed-input-budget\.test\.cjs|scroll-indicator-work\.browser\.cjs|motion-settle\.test\.cjs|fullscreen-detail-return\.test\.cjs|artwork-readiness\.test\.cjs|shell-app-pin-compatibility\.test\.cjs|release-generated-shell-merge\.test\.mjs)$/;
// Existing reviewed motion, raster, touch-input and release/rollback contracts
// added or extended by the subsequent independently verified releases.
const LIVE_REGRESSION_CONTRACTS=new Set([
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
  'tests/support/responsive-layout-targets.cjs',
  'tests/responsive-layout-targets.test.cjs',
  'tests/support/cinematic-visual-targets.cjs',
  'tests/cinematic-visual-targets.test.cjs',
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
  'tests/support/local-home-screen.cjs',
  'tests/mobile-regression-lane.test.mjs',
  'tests/sensitive-release-approval.test.mjs',
  'tests/card-chrome-handoff.test.cjs',
  'tests/support/sheet-raster-controls.cjs',
  'tests/support/card-density-calibration-retry.cjs',
  'tests/support/visual-targets.cjs',
  'tests/visual-targets.test.cjs',
  'tests/visual-target-policy.test.mjs',
  'tests/sheet-raster-controls.test.cjs',
]);
// Only the exact, non-executable PR description template can receive routine
// edits without native review. All other GitHub configuration stays sensitive.
const ROUTINE_METADATA='.github/pull_request_template.md';
function routineMetadata(file,path){
  return path===ROUTINE_METADATA&&file.filename===path&&file.status==='modified'&&!file.previous_filename;
}
// The standing owner-approved EverCraft Blue target (#3E6AE1) changes
// exactly one selected-state literal; it must never change the executable
// notification geometry, inactive/track paint, event coverage or other checks.
// GitHub supplies the authoritative complete one-line diff. Local name-only
// preflight remains conservative where no patch evidence is available.
const NOTIFICATION_ASSERTION=" assert.equal(skin.track,'rgb(31, 31, 31)');assert(skin.buttons.every(b=>b.w>=64&&b.h>=44&&b.border==='0px'&&b.bg===(b.selected?'rgb(44, 44, 44)':'rgba(0, 0, 0, 0)')),JSON.stringify(skin));";
function routineApprovedVisualTarget(file,path){
  if(path!=='tests/notifications-center.browser.cjs'||file.filename!==path||file.status!=='modified'||file.previous_filename||
     file.additions!==1||file.deletions!==1||typeof file.patch!=='string')return false;
  const lines=file.patch.split('\n').filter(line=>/^[+-]/.test(line));
  const next=NOTIFICATION_ASSERTION.replace('rgb(44, 44, 44)','rgb(62, 106, 225)');
  return lines.length===2&&lines[0]==='-'+NOTIFICATION_ASSERTION&&lines[1]==='+'+next;
}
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
const RESPONSIVE_LAYOUT_PATHS=new Set([
  'tests/fixtures/responsive-layout-targets.json',
  'tests/support/responsive-layout-targets.cjs',
  'tests/responsive-layout-targets.test.cjs',
  'tests/home-responsive.browser.cjs',
  'tests/library-responsive.browser.cjs',
]);
// The trusted gate, not a PR label or worker, decides when the geometry checks are mandatory.
export function requiresResponsiveLayout(files){
  return files.some(f=>RESPONSIVE_LAYOUT_PATHS.has(f.filename)||RESPONSIVE_LAYOUT_PATHS.has(f.previous_filename));
}
function routineVisualFixture(f,n,files){
  if(!isVisualTargetPath(n)||f.filename!==n||f.previous_filename)return false;
  if(f.status==='modified')return true;
  if(f.status!=='added')return false;
  const name=n.slice('tests/fixtures/visual-targets/'.length,-5);
  return files.some(x=>x.filename==='tests/mobile-regressions/'+name+'.browser.cjs'&&x.status==='added'&&!x.previous_filename);
}
export function sensitivePaths(files){
  // Preserve the normal release lane for additions and ordinary test fixes.
  // Removing/renaming any test or fixture, or modifying a critical gate
  // contract, requires the same exact-run owner review as the release gate.
  // Deliberate retirement and rollback can still use that existing path.
  return [...new Set(files.flatMap(f=>[f.filename,f.previous_filename].filter(n=>
    typeof n==='string'&&((SENSITIVE.some(r=>r.test(n))&&!routineMetadata(f,n))||
      (/^tests\//.test(n)&&(['removed','renamed','changed'].includes(f.status)||!!f.previous_filename))||
      (touchesVisualTargets(n)&&!routineVisualFixture(f,n,files))||
      (touchesMobileRegression(n)&&!(isMobileRegressionPath(n)&&f.filename===n&&f.status==='added'&&!f.previous_filename))||
      (f.status!=='added'&&(PROTECTED_REGRESSION.test(n)||LIVE_REGRESSION_CONTRACTS.has(n))&&!routineApprovedVisualTarget(f,n))||
      (['tests/fixtures/responsive-layout-targets.json','tests/fixtures/cinematic-visual-targets.json'].includes(n)&&(f.status!=='modified'||!!f.previous_filename))))))].sort();
}
export function ownerApproved(args){
  return args.attempt==='1'&&ownerApprovalMatches(args);
}
// Shared exact native identity/environment/decision validation. An attempt-two
// result additionally requires the trusted pre-review and post-review proof.
export function ownerApprovalMatches({reviews,owner,environment,jobResult}){
  if(jobResult!=='success'||!Array.isArray(reviews)||owner?.type!=='User'||
    !Number.isSafeInteger(owner.id)||environment?.name!==SENSITIVE_ENV||!Number.isSafeInteger(environment.id))return false;
  const configured=environment.protection_rules?.find(r=>r.type==='required_reviewers');
  if(!configured||!Array.isArray(configured.reviewers)||configured.reviewers.length!==1||
     configured.reviewers[0].type!=='User'||configured.reviewers[0].reviewer?.id!==owner.id)return false;
  const relevant=reviews.filter(r=>Array.isArray(r.environments)&&r.environments.some(e=>e.id===environment.id&&e.name===SENSITIVE_ENV));
  return relevant.length===1&&relevant[0].state==='approved'&&relevant[0].user?.id===owner.id&&relevant[0].user?.type==='User';
}
