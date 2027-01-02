// Protected executable geometry contract. Routine changes belong only in the numeric fixture.
// Exact targets can move within the reviewed safe envelope; tolerances and all
// no-overlap, readable-content, touch, identity, navigation and data checks remain fixed.
const path=require("node:path");
const fs=require("node:fs");
const schema=Object.freeze({
 homeRecentTimeTop:[3,14],
 homeRecentTimeRight:[3,14],
 compactCreditBottom:[8,18],
 compactLastOpenedLift:[2,8],
 homeWorkspaceInset:[12,24],
 homeActionGap:[8,20],
 homeRecentHeadingGap:[8,20],
 homeRecentColumnGap:[6,16],
 homeRecentRowGap:[8,24],
 homeSectionGap:[16,32],
 homeDesktopWorkspaceGap:[16,32],
 libraryGalleryGap:[8,20],
 libraryCompactGap:[6,16],
 libraryInset:[12,24],
 homeRecentCreditRight:[6,12],
 homeRecentCreditBottom:[6,12],
 homeRecentCreditFontPx:[12,13],
 homeRecentTitleFontPx:[17,20],
 homeRecentCommanderFontPx:[15,17],
 coverRadiusPx:[16,24],
 libraryGalleryTitleFontPx:[20,22],
 libraryCompactTitleFontPx:[17,20],
 libraryNarrowSearchInset:[6,10],
 libraryNarrowSortInset:[4,8],
 libraryNarrowControlsGap:[4,8],
 libraryCreateIconPx:[18,24],
});
// Font targets may only choose existing reviewed typography roles. The current
// 12px artist-credit exception is retained; no new one-off font sizes.
const fontChoices=Object.freeze({
 homeRecentCreditFontPx:[12,13],
 homeRecentTitleFontPx:[17,20],
 homeRecentCommanderFontPx:[15,17],
 libraryGalleryTitleFontPx:[20,22],
 libraryCompactTitleFontPx:[17,20],
});
function validateTargets(value){
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)throw Error("Layout targets must be a JSON object");
 const keys=Object.keys(value);
 if(keys.length!==Object.keys(schema).length||keys.some(key=>!Object.hasOwn(schema,key)))throw Error("Layout targets must contain exactly the reviewed numeric keys");
 for(const [key,[min,max]] of Object.entries(schema)){
  if(!Number.isSafeInteger(value[key])||value[key]<min||value[key]>max)throw Error("Invalid layout target "+key+" (allowed "+min+".."+max+")");
  if(Object.hasOwn(fontChoices,key)&&!fontChoices[key].includes(value[key]))throw Error("Layout target must use a reviewed typography token: "+key);
 }
 return Object.freeze({...value});
}
function loadTargets(file=path.join(__dirname,"../fixtures/responsive-layout-targets.json")){
 const info=fs.lstatSync(file);
 if(!info.isFile()||info.size>8192)throw Error("Layout targets must be a bounded regular file");
 const raw=fs.readFileSync(file,"utf8"),parsed=JSON.parse(raw);
 if(JSON.stringify(parsed,null,2)+"\n"!==raw)throw Error("Layout targets must use canonical JSON (no duplicate keys)");
 return validateTargets(parsed);
}
module.exports={loadTargets,validateTargets};
