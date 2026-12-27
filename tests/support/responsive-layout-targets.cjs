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
});
function validateTargets(value){
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)throw Error("Layout targets must be a JSON object");
 const keys=Object.keys(value);
 if(keys.length!==Object.keys(schema).length||keys.some(key=>!Object.hasOwn(schema,key)))throw Error("Layout targets must contain exactly the reviewed numeric keys");
 for(const [key,[min,max]] of Object.entries(schema)){
  if(!Number.isSafeInteger(value[key])||value[key]<min||value[key]>max)throw Error("Invalid layout target "+key+" (allowed "+min+".."+max+")");
 }
 return Object.freeze({...value});
}
function loadTargets(){return validateTargets(JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/responsive-layout-targets.json"),"utf8")));}
module.exports={loadTargets,validateTargets};
