// Browser-evaluated, read-only geometry. Do not confuse the one token "none"
// with one rendered column or use the selected density as a readiness target.
function readDensitySnapshot(grid){
  const css=getComputedStyle(grid),results=grid.closest("#cres");
  const bounds=grid.getBoundingClientRect();
  const items=[...grid.children].filter(el=>el.matches(".directory-card")||el.querySelector(".directory-card"))
    .map(el=>el.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
  const top=items[0]?.top,first=items.filter(r=>Math.abs(r.top-top)<=1);
  const left=[];
  for(const r of first)if(!left.some(x=>Math.abs(x-r.left)<=1))left.push(r.left);
  return {
    columns:css.gridTemplateColumns.split(" ").length,
    rawTracks:css.gridTemplateColumns,
    actualColumns:left.length,
    itemCount:items.length,
    display:css.display,
    width:bounds.width,
    height:bounds.height,
    viewport:innerWidth,
    busy:results?.getAttribute("aria-busy")??null,
    ready:document.readyState,
    saved:JSON.parse(localStorage.ec5).prefs?.cxGridColumns??null,
    rendered:results?.dataset.directoryGridColumns??null,
  };
}

// A committed visible layout that is genuinely wrong must fail immediately,
// even if a later sample happens to recover. Only an unsettled initial mount
// may wait for the independent route-ready signal and paint boundary.
function hasCommittedDensity(snapshot){
  return snapshot.ready==="complete"&&snapshot.busy==="false"&&snapshot.display==="grid"&&
    snapshot.width>0&&snapshot.height>0&&snapshot.itemCount>=3&&snapshot.actualColumns>0;
}
module.exports={readDensitySnapshot,hasCommittedDensity};
