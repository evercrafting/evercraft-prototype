const test=require("node:test");
const assert=require("node:assert/strict");
const {loadTargets,validateTargets}=require("./support/responsive-layout-targets.cjs");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const live=loadTargets();
test("bounded numeric fixture is complete and immutable",()=>{
 assert(Object.isFrozen(live));
 assert.deepEqual(Object.keys(live).sort(),["compactCreditBottom","compactLastOpenedLift","coverRadiusPx","homeActionGap","homeDesktopWorkspaceGap","homeRecentColumnGap","homeRecentCommanderFontPx","homeRecentCreditBottom","homeRecentCreditFontPx","homeRecentCreditRight","homeRecentHeadingGap","homeRecentRowGap","homeRecentTimeRight","homeRecentTimeTop","homeRecentTitleFontPx","homeSectionGap","homeWorkspaceInset","libraryCompactGap","libraryCompactTitleFontPx","libraryCreateIconPx","libraryGalleryGap","libraryGalleryTitleFontPx","libraryInset","libraryNarrowControlsGap","libraryNarrowSearchInset","libraryNarrowSortInset"]);
 assert.doesNotThrow(()=>validateTargets({...live,homeRecentTimeTop:8,compactCreditBottom:14}));
});
test("no skip, tolerance, unbounded value, missing or executable setting",()=>{
 for(const bad of [null,[],{...live,skip:true},{...live,tolerance:100},{...live,homeRecentTimeTop:0},{...live,homeWorkspaceInset:0},{...live,libraryCompactGap:-1},{...live,libraryInset:100},{...live,homeRecentTimeRight:99},{...live,compactCreditBottom:0},{...live,compactLastOpenedLift:99},{...live,compactLastOpenedLift:4.5},{...live,homeRecentTimeTop:"6"},{...live,compactCreditBottom:NaN},Object.fromEntries(Object.entries(live).slice(1))]){
  assert.throws(()=>validateTargets(bad));
 }
});

test("routine appearance values remain bounded to safe geometry and existing type tokens",()=>{
 const approved={homeRecentCreditRight:12,homeRecentCreditBottom:12,homeRecentCreditFontPx:13,homeRecentTitleFontPx:20,homeRecentCommanderFontPx:17,coverRadiusPx:24,libraryGalleryTitleFontPx:22,libraryCompactTitleFontPx:20,libraryNarrowSearchInset:10,libraryNarrowSortInset:8,libraryNarrowControlsGap:8,libraryCreateIconPx:24};
 assert.doesNotThrow(()=>validateTargets({...live,...approved}));
 for(const [key,value] of Object.entries(approved)){
  for(const bad of [-1,0,513,value+.5,String(value),null,true,{},[]])assert.throws(()=>validateTargets({...live,[key]:bad}));
 }
 for(const [key,value] of Object.entries({homeRecentCreditRight:5,homeRecentCreditBottom:5,homeRecentCreditFontPx:11,homeRecentTitleFontPx:18,homeRecentCommanderFontPx:16,coverRadiusPx:15,libraryGalleryTitleFontPx:21,libraryCompactTitleFontPx:18,libraryNarrowSearchInset:11,libraryNarrowSortInset:9,libraryNarrowControlsGap:9,libraryCreateIconPx:17}))assert.throws(()=>validateTargets({...live,[key]:value}));
});
test("responsive targets reject duplicate keys, noncanonical data, symlinks and oversized files",t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"responsive-layout-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const fixture=path.join(dir,"targets.json"),canonical=JSON.stringify(live,null,2)+"\n";
 fs.writeFileSync(fixture,canonical);assert.deepEqual(loadTargets(fixture),live);
 for(const bytes of [canonical.replace(/\{\n/,"{\n  \"homeRecentTimeTop\": 6,\n"),JSON.stringify(live),canonical+" ".repeat(8192)]){
  fs.writeFileSync(fixture,bytes);assert.throws(()=>loadTargets(fixture));
 }
 fs.writeFileSync(fixture,canonical);const link=path.join(dir,"link.json");fs.symlinkSync(fixture,link);assert.throws(()=>loadTargets(link));
});
