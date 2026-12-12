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
test("contain salient framing and guarantee edge-to-edge fill without excessive zoom",()=>{
  for(const [width,height] of [[296,250],[388,250],[750,250],[72,52]]){
    for(const key of ["img/ghoulcaller-gisa-art.webp","front:20094a0c-ea67-4c62-811a-5225f70d41f4","front:ab3d51a4-40f0-4606-b5f9-2686c12fd54b","front:08b2c1c8-52cd-4c7d-a15a-4703df31dd14","front:a934590b-5c70-4f07-af67-fbe817a99531"]){
      const focus=F.explicitFrame(key);
      assert(F.valid(focus),key);
      const g=F.layout(focus,626,457,width,height,{thumbnail:width===72});
      assert(g.x<=0&&g.y<=0&&g.x+g.w>=.99999&&g.y+g.h>=.99999);
      assert(g.y+focus.y*g.h>=0&&g.y+focus.y*g.h<=.80,key);
      assert(g.w<=Math.max(1,(626/457)/(width/height))*1.18);
    }
  }
});
test("reviewed frames are bound to the exact trusted artwork URL",()=>{
  const id="909e62fa-4585-495e-812b-5df56af24610";
  const key=F.artKey("https://cards.scryfall.io/art_crop/front/9/0/"+id+".jpg?1783925343");
  assert(F.explicitFrame(key));
  assert.equal(F.artKey("https://other.invalid/art_crop/front/9/0/"+id+".jpg"),null);
  assert.equal(F.artKey("img/../../profile.webp"),null);
  assert.equal(F.explicitFrame("back:"+id),null);
});
