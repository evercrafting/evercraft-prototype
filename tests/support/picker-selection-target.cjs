// Browser-evaluated predicate: distinguish a tap on an actual option from a
// tap on the original anchor, which intentionally dismisses the moving menu.
// No sleeps, retries of the selection, or application behavior overrides.
function pickerSelectionTarget({row,anchor}){
  if(!row?.isConnected||row.disabled)return false;
  const panel=row.closest('.ec-instant-picker-menu.is-open');
  if(!panel||panel.inert||panel.getAnimations().some(a=>a.pending||a.playState==='running'))return false;
  const rect=row.getBoundingClientRect();
  if(rect.width<=0||rect.height<=0)return false;
  const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  if(x>=anchor.x&&x<=anchor.x+anchor.width&&y>=anchor.y&&y<=anchor.y+anchor.height)return false;
  const hit=row.ownerDocument.elementFromPoint(x,y);
  return !!hit&&row.contains(hit);
}
module.exports={pickerSelectionTarget};
