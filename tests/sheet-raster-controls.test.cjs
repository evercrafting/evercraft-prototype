const test=require("node:test"),assert=require("node:assert/strict");
const {validateSheetRasterControls}=require("./support/sheet-raster-controls.cjs");
const exact={exactChanged:0,exactBounds:[390,844,-1,-1]};
const drift={exactChanged:20790,exactBounds:[0,0,389,62]};
const calibration={cold:exact,unmodifiedRepeat:exact,restoredRepeat:exact,header:{left:0,top:0,right:390,bottom:63},protectedTop:67,sheetPaintContained:true};
test("stable full viewport controls admit the original exact raster experiment",()=>{
  assert.equal(validateSheetRasterControls(calibration),false);
});
test("cold header-only difference may not change the held sheet or face region",()=>{
  assert.equal(validateSheetRasterControls({...calibration,cold:drift}),true);
  for(const cold of [{...drift,exactBounds:[0,0,389,67]},{...drift,exactBounds:[0,0,389,63]},{...drift,exactBounds:[0,1,390,62]}]){
    assert.throws(()=>validateSheetRasterControls({...calibration,cold}),/not confined/);
  }
  for(const bad of [{header:null},{protectedTop:62},{sheetPaintContained:false}]){
    assert.throws(()=>validateSheetRasterControls({...calibration,cold:drift,...bad}),/not confined/);
  }
});
test("any later unmodified or restored pixel disagreement fails closed even in the header",()=>{
  assert.throws(()=>validateSheetRasterControls({...calibration,cold:drift,unmodifiedRepeat:drift}),/unmodified/);
  assert.throws(()=>validateSheetRasterControls({...calibration,cold:drift,restoredRepeat:drift}),/restored/);
});
