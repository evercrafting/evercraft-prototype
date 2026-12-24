const assert=require("node:assert/strict");
// A fixed five-exposure experiment: cold, reference, identical unmodified
// control, clipped sheet, restored control. No capture loops, exclusions in
// the final full-viewport comparison, or acceptance of a moving card pose.
function validateSheetRasterControls({cold,unmodifiedRepeat,restoredRepeat,header,protectedTop,sheetPaintContained}){
  assert.equal(unmodifiedRepeat.exactChanged,0,"unmodified raster control must repeat exactly");
  assert.equal(restoredRepeat.exactChanged,0,"restored raster control must repeat exactly");
  if(cold.exactChanged===0)return false;
  const [left,top,right,bottom]=cold.exactBounds;
  assert(sheetPaintContained&&header&&Number.isFinite(protectedTop)&&
    Number.isFinite(left)&&Number.isFinite(top)&&Number.isFinite(right)&&Number.isFinite(bottom)&&
    left>=header.left&&right<header.right&&top>=header.top&&bottom<header.bottom&&
    bottom<protectedTop,
    "cold raster drift is not confined to the separately measured header outside the sheet/artwork: "+
    JSON.stringify({cold,header,protectedTop,sheetPaintContained}));
  return true;
}
module.exports={validateSheetRasterControls};
