// Bounded screenshot-only title band candidates for the shared OCR worker.
// Coordinates are normalized. A candidate is a crop for review, never a card
// identity or a printing. No image data retained, sent or stored.
export function screenshotTitleBands({data,width,height}){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<64||width>192||
     height<width||height>640||data?.length!==width*height*4)return [];
  const regions=[[.23,.69,.145,.745],[.08,.42,.025,.46],[.58,.92,.525,.96]];
  const minimum=Math.max(3,Math.round(.018*height)),maximum=Math.round(.057*height);
  const candidates=[];
  for(const [start,end,left,right] of regions){
    const values=new Float32Array(height),delta=new Float32Array(height);
    const a=Math.floor(start*width),b=Math.floor(end*width);
    for(let y=0;y<height;y++){
      const row=[];
      for(let x=a;x<b;x++){
        const i=(y*width+x)*4;
        row.push(Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2]));
      }
      row.sort((x,y)=>x-y);
      values[y]=row[Math.floor(.65*(row.length-1))];
    }
    for(let y=2;y<height-1;y++)delta[y]=(values[y]+values[y+1]-values[y-1]-values[y-2])*.5;
    const possible=[];
    for(let y=Math.max(2,Math.round(.035*height));y<Math.round(.75*height);y++){
      const change=delta[y];
      if(Math.abs(change)<22)continue;
      for(let bottom=y+minimum;bottom<=Math.min(y+maximum,height-2);bottom++){
        const next=delta[bottom];
        if(change*next>=0||Math.abs(next)<22)continue;
        let sum=0,sq=0;
        for(let k=y;k<bottom;k++){sum+=values[k];sq+=values[k]*values[k]}
        const n=bottom-y,variance=Math.max(0,sq/n-(sum/n)**2);
        const score=.8*Math.min(Math.abs(change),Math.abs(next))+.2*Math.max(Math.abs(change),Math.abs(next))-.8*Math.sqrt(variance);
        possible.push({score,y,bottom,left,right});
      }
    }
    const chosen=[];
    for(const band of possible.sort((a,b)=>b.score-a.score)){
      if(chosen.some(x=>Math.abs(x.y+x.bottom-band.y-band.bottom)<height*.04))continue;
      chosen.push(band);
      if(chosen.length>=4)break;
    }
    candidates.push(...chosen);
  }
  // Strong opposing edges around a relatively uniform title strip rank first.
  // Inset vertically to avoid printed frame strokes. Keep two crop widths for
  // independent title reads (wide retains long titles, narrow excludes mana).
  const results=[];
  for(const band of candidates.sort((a,b)=>b.score-a.score)){
    if(band.score<35)continue;
    const top=(band.y+(band.bottom-band.y)*.30)/height;
    const bottom=(band.bottom-(band.bottom-band.y)*.04)/height;
    if(bottom-top<.009)continue;
    // Prefer the full centered band to overlapping duplicate segments.
    if(results.some(x=>Math.abs(x.top-top)<.012&&Math.abs(x.left-band.left)<.15))continue;
    results.push({left:band.left,top,right:band.right,bottom});
    if(results.length>=5)break;
  }
  return results;
}
