const assert=require("node:assert/strict");
const test=require("node:test");
const F=require("../commander-framing.js");
const n=F.size;
function paintedSubject(x0,y0,radius,{silhouette=false}={}){
  const data=new Uint8ClampedArray(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const inside=(x-x0)**2+(y-y0)**2<radius**2;
    const c=inside?(silhouette?22+(x+y)%4:155+(x*7+y*9)%90):silhouette?170:35;
    const i=(y*n+x)*4;
    data.set([c,inside&&!silhouette?c*.55:c,inside&&!silhouette?c*.40:c,255],i);
  }
  return data;
}
test("off-center subject and nonhuman dark silhouette are located deterministically",()=>{
  const right=F.sample(paintedSubject(28,14,6)),left=F.sample(paintedSubject(10,24,9,{silhouette:true}));
  assert(F.valid(right)&&F.valid(left));
  assert(right.x>.60&&right.y<.46,JSON.stringify(right));
  assert(left.x<.43&&left.y>.46,JSON.stringify(left));
  assert.deepEqual(right,F.sample(paintedSubject(28,14,6)));
  const flat=new Uint8ClampedArray(n*n*4).fill(128);
  assert.equal(F.sample(flat),null,"do not assert a subject in a featureless image");
});
test("protect the top edge, aspect ratio and salient bounds on narrow and wide covers",()=>{
  const ids=["img/ghoulcaller-gisa-art.webp","front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6","front:91a7f124-79af-45c2-a43d-7004bbda3045","front:c47d09a5-a6d2-4bc2-bf65-b32e3c897c49","front:a934590b-5c70-4f07-af67-fbe817a99531"];
  for(const [width,height] of [[296,250],[388,250],[750,250],[72,52]]){
    for(const focus of [...ids.map(F.explicitFrame),F.sample(paintedSubject(37,6,6)),F.sample(paintedSubject(10,32,9)),null]){
      const g=F.layout(focus,626,457,width,height,{thumbnail:width===72});
      assert(g.y>=0,"source top pixels should not be cut off");
      assert(Math.abs(g.w*width/(g.h*height)-626/457)<1e-8,"no stretch");
      assert(g.w<=Math.max(1,(626/457)/(width/height))*1.13+1e-8,"automatic zoom is tightly bounded");
      if(g.contain)assert(g.w<1||g.h<1);
      else assert(g.x<=0&&g.x+g.w>=.99999&&g.y+g.h>=.99999);
      if(focus){
        const y1=focus.subject?Math.min(1,Math.max(.66,focus.subject[3]+.22)):Math.min(1,Math.max(.68,focus.y+focus.h*.52+.055));
        const x0=Math.max(0,focus.subject?focus.subject[0]-.065:focus.x-focus.w*.52-.05);
        const x1=Math.min(1,focus.subject?focus.subject[2]+.065:focus.x+focus.w*.52+.05);
        assert(g.y+y1*g.h<=1.00001);
        assert(g.x+x0*g.w>=-.00001&&g.x+x1*g.w<=1.00001);
      }
    }
  }
});
test("wide tile fits the source when saliency is unavailable",()=>{
  const g=F.layout(null,626,457,720,250);
  assert(g.contain&&g.x>0&&g.y===0);
});
test("reviewed frames are bound to the exact trusted artwork URL",()=>{
  const id="909e62fa-4585-495e-812b-5df56af24610";
  const key=F.artKey("https://cards.scryfall.io/art_crop/front/9/0/"+id+".jpg?1783925343");
  assert(F.explicitFrame(key));
  assert.equal(F.artKey("https://other.invalid/art_crop/front/9/0/"+id+".jpg"),null);
  assert.equal(F.artKey("img/../../profile.webp"),null);
  assert.equal(F.explicitFrame("back:"+id),null);
});

test("short header, full hero and nudge keep the exact art proportional",()=>{
  const head=F.explicitFrame("front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6");
  const header=F.layout(head,626,457,390,170,{surface:"decklist"});
  const overview=F.layout(head,626,457,390,520,{surface:"overview"});
  assert(!header.contain&&header.y===0&&overview.contain);
  assert(header.y+head.subject[3]*header.h<1);
  assert(overview.y+head.subject[3]*overview.h<1);
  const nudge=F.layout(head,626,457,390,170,{surface:"decklist",nudge:[0,-1]});
  assert(nudge.y<header.y&&nudge.y+head.subject[3]*nudge.h<1);
  assert.deepEqual(F.layout(head,626,457,390,170,{surface:"decklist",nudge:[99,-4]}),header);
});


test("connected upper silhouette is selected over an isolated accent",()=>{
  const pixels=new Uint8ClampedArray(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const head=(x-12)**2+(y-10)**2<18;
    const body=(x-12)**2/70+(y-22)**2/105<1;
    const accent=x>30&&x<34&&y>8&&y<13;
    const shade=head||body?36:accent?255:157;
    pixels.set([shade,shade,head?55:shade,255],(y*n+x)*4);
  }
  const subject=F.sample(pixels);
  assert(subject?.subject&&subject.x<.4&&subject.subject[1]<.3,JSON.stringify(subject));
});
test("crop holds a pinch anchor and clamps zoom, position and invalid records",()=>{
  const f=F.explicitFrame("front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6");
  const dimensions=[626,457,368,250];
  const base=F.layout(f,...dimensions);
  const p={x:.45,y:.48};
  const crop=F.gestureCrop(base,{x:0,y:0,z:1},p,p,2);
  const zoom=F.layout(f,...dimensions,{crop});
  assert(Math.abs((p.x-base.x)/base.w-(p.x-zoom.x)/zoom.w)<1e-8);
  assert(Math.abs((p.y-base.y)/base.h-(p.y-zoom.y)/zoom.h)<1e-8);
  assert.equal(F.gestureCrop(base,crop,p,p,20).z,3);
  assert.equal(F.gestureCrop(base,crop,p,p,.001).z,.66);
  const pan=F.gestureCrop(base,crop,p,{x:p.x+.11,y:p.y+.07},1);
  assert(F.layout(f,...dimensions,{crop:pan}).x>zoom.x);
  assert.deepEqual(F.layout(f,...dimensions,{crop:{x:-Infinity,y:0,z:3}}),base);
});
