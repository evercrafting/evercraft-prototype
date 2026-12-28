const test=require("node:test");
const assert=require("node:assert/strict");
const {loadTargets,validateTargets}=require("./support/responsive-layout-targets.cjs");
const live=loadTargets();
test("bounded numeric fixture is complete and immutable",()=>{
 assert(Object.isFrozen(live));
 assert.deepEqual(Object.keys(live).sort(),["compactCreditBottom","compactLastOpenedLift","homeActionGap","homeDesktopWorkspaceGap","homeRecentColumnGap","homeRecentHeadingGap","homeRecentRowGap","homeRecentTimeRight","homeRecentTimeTop","homeSectionGap","homeWorkspaceInset","libraryCompactGap","libraryGalleryGap","libraryInset"]);
 assert.doesNotThrow(()=>validateTargets({...live,homeRecentTimeTop:8,compactCreditBottom:14}));
});
test("no skip, tolerance, unbounded value, missing or executable setting",()=>{
 for(const bad of [null,[],{...live,skip:true},{...live,tolerance:100},{...live,homeRecentTimeTop:0},{...live,homeWorkspaceInset:0},{...live,libraryCompactGap:-1},{...live,libraryInset:100},{...live,homeRecentTimeRight:99},{...live,compactCreditBottom:0},{...live,compactLastOpenedLift:99},{...live,compactLastOpenedLift:4.5},{...live,homeRecentTimeTop:"6"},{...live,compactCreditBottom:NaN},Object.fromEntries(Object.entries(live).slice(1))]){
  assert.throws(()=>validateTargets(bad));
 }
});
