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
test("full coverage without distortion across tile, heroic, header and thumbnail ratios",()=>{
  const ids=["img/ghoulcaller-gisa-art.webp","front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6","front:91a7f124-79af-45c2-a43d-7004bbda3045","front:c47d09a5-a6d2-4bc2-bf65-b32e3c897c49","front:a934590b-5c70-4f07-af67-fbe817a99531"];
  for(const [w,h] of [[296,250],[388,250],[750,250],[72,52],[390,540],[390,144],[1000,130]])
    for(const [iw,ih] of [[626,457],[626,320],[626,650],[1080,1350]])
      for(const focus of [...ids.map(F.explicitFrame),F.sample(paintedSubject(37,6,6)),F.sample(paintedSubject(10,32,9)),null]){
        for(const options of [{},{surface:"overview"},{surface:"decklist",nudge:[2,-2]},
          {thumbnail:true,crop:{x:-2,y:2,z:.66}},{crop:{x:2,y:-2,z:3}}]){
          const g=F.layout(focus,iw,ih,w,h,options);
          assert(!g.contain&&F.fullCoverage(g),JSON.stringify(g));
          assert(Math.abs(g.w*w/(g.h*h)-iw/ih)<1e-8,"no image stretch");
          assert(g.w<=Math.max(1,(iw/ih)/(w/h))*3+1e-8);
          if(!options.crop&&!options.nudge&&focus?.head){
            const [l,t,r,b]=focus.head;
            if((r-l)*g.w<1&&g.w>1)assert(g.x+l*g.w>=-1e-7&&g.x+r*g.w<=1+1e-7);
            if((b-t)*g.h<1&&g.h>1)assert(g.y+t*g.h>=-1e-7&&g.y+b*g.h<=1+1e-7);
          }
        }
      }
});
test("Doom art-only source starts inside the hood; preserve every available top pixel on wide covers",()=>{
  const doom=F.explicitFrame("front:91a7f124-79af-45c2-a43d-7004bbda3045");
  for(const [w,h] of [[368,248],[390,140],[390,550]]){
    const box=F.layout(doom,626,457,w,h);
    assert.equal(box.y,0);
    assert(F.fullCoverage(box));
    assert(box.x+doom.head[0]*box.w>=0&&box.x+doom.head[2]*box.w<=1);
  }
});
test("reviewed frames are bound to the exact trusted artwork URL",()=>{
  const id="909e62fa-4585-495e-812b-5df56af24610";
  const key=F.artKey("https://cards.scryfall.io/art_crop/front/9/0/"+id+".jpg?1783925343");
  assert(F.explicitFrame(key));
  assert.equal(F.artKey("https://cards.scryfall.io/art/front/9/0/"+id+".webp?1783925343"),key);
  assert.equal(F.artKey("https://cards.scryfall.io/normal/front/9/0/"+id+".jpg"),null);
  assert.equal(F.artKey("https://cards.scryfall.io/art_crop/front/1/0/"+id+".jpg"),null);
  assert.equal(F.artKey("https://other.invalid/art_crop/front/9/0/"+id+".jpg"),null);
  assert.equal(F.artKey("img/../../profile.webp"),null);
  assert.equal(F.explicitFrame("back:"+id),null);
});

test("short header, full hero and nudge keep the exact art proportional",()=>{
  const head=F.explicitFrame("front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6");
  const header=F.layout(head,626,457,390,170,{surface:"decklist"});
  const overview=F.layout(head,626,457,390,520,{surface:"overview"});
  assert(F.fullCoverage(header)&&F.fullCoverage(overview));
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
  assert.equal(F.gestureCrop(base,crop,p,p,.001).z,1);
  const pan=F.gestureCrop(base,crop,p,{x:p.x+.11,y:p.y+.07},1);
  assert(F.layout(f,...dimensions,{crop:pan}).x>zoom.x);
  assert.deepEqual(F.layout(f,...dimensions,{crop:{x:-Infinity,y:0,z:3}}),base);
});


test("pinch and drag cannot cross the minimum fill, even through a legacy below-minimum save",()=>{
  const f=F.explicitFrame("front:91a7f124-79af-45c2-a43d-7004bbda3045");
  for(const [w,h] of [[330,260],[390,145],[370,660],[50,40]]){
    const dimensions=[626,457,w,h],base=F.layout(f,...dimensions);
    let crop={x:1.8,y:-1.9,z:.71};
    for(let i=0;i<36;i++){
      const next={x:i%2?-2.5:3.5,y:i%3?-4.7:3.1};
      crop=F.gestureCrop(base,crop,{x:.18,y:.78},next,[.01,10,1][i%3]);
      assert(crop.z>=1&&F.fullCoverage(F.layout(f,...dimensions,{crop})));
    }
  }
});


test("MAR #22 source window excludes only the catalog title, keeps Venom and never exposes a gap",()=>{
  const key="front:c47d09a5-a6d2-4bc2-bf65-b32e3c897c49",frame=F.explicitFrame(key);
  const window=F.sourceWindow(key+":1789011222",626,457);
  assert(window[1]*457>=22&&window[1]*457<35,"remove subtitle without trimming the crown");
  assert.equal(F.sourceWindow("back:"+key.slice(6),626,457),null);
  assert.equal(F.sourceWindow(key,1080,1350),null,"do not cut a differently composed source");
  for(const [w,h] of [[320,250],[368,248],[390,544],[390,140],[96,70]]){
    const d=[626,457,w,h],base=F.layout(frame,...d,{window});
    for(const state of [{x:0,y:0,z:1},{x:-2,y:2,z:.66},{x:1,y:-2,z:3}]){
      for(const edge of ["top","bottom"]){
        const crop=F.verticalEndpoint(base,state,edge);
        const effective=F.layout(frame,...d,{window,crop});
        const img=F.imageBox(effective,window);
        assert(F.fullCoverage(effective));
        assert(Math.abs(img.w*w/(img.h*h)-626/457)<1e-8,"preserve source image proportions");
        assert(img.y+window[1]*img.h<=1e-7,"top title pixels are always outside the viewport");
        assert(Math.abs((edge==="top"?img.y+window[1]*img.h:img.y+img.h-1))<1e-7);
      }
    }
  }
});
test("free drag reaches both legal limits even after reversing at a bound",()=>{
  const d=[626,457,390,250],base=F.layout(null,...d);
  const pt={x:.4,y:.5},atTop={x:.4,y:5},atBottom={x:.4,y:-4.5};
  const start={x:0,y:0,z:2.75};
  const top=F.gestureCrop(base,start,pt,atTop,1);
  const bottom=F.gestureCrop(base,top,atTop,atBottom,1);
  const topAgain=F.gestureCrop(base,bottom,atBottom,atTop,1);
  assert.equal(F.layout(null,...d,{crop:top}).y,0);
  const g=F.layout(null,...d,{crop:bottom});
  assert.equal(g.y+g.h,1);
  assert.equal(F.layout(null,...d,{crop:topAgain}).y,0);
});


test("shared Gitrog illustration is exact-identity artwork, not a general card face",()=>{
  const id="b0a2f99c-3ea9-4fea-8524-389959cab4d2";
  const clean=F.sameIllustrationSource(id);
  assert.equal(F.artKey(clean),"front:"+id+":original");
  assert.equal(F.rotation(F.artKey(clean)),-90);
  assert.equal(F.sourceWindow(F.artKey(clean),972,677),null);
  assert.equal(F.artKey(clean.replace("/art/","/normal/").replace(/webp$/,"jpg")),null);
  assert.equal(F.sameIllustrationSource("unreviewed"),null);
  const fallback=F.sourceWindow("front:"+id,626,457);
  assert(fallback[0]>.19&&fallback[1]>.10&&fallback[3]<.78);
});

test("adaptive art fits the entire illustration with full-coverage blending",()=>{
  const framing=require("../commander-framing.js");
  for(const [iw,ih] of [[1400,450],[460,920],[800,800],[160,2000]]){
    for(const [width,height] of [[390,650],[390,140],[390,270]]){
      const initial=framing.layout(null,iw,ih,width,height,{adaptive:true,surface:"overview"});
      assert(initial.w<=1+1e-8&&initial.h<=1+1e-8);
      assert(Math.abs(initial.w*width/(initial.h*height)-iw/ih)<1e-8);
      assert(framing.coverageLayers(initial));
      let crop={x:0,y:0,z:1,a:true};
      for(const factor of [1.7,1.9,.18,1]){
        crop=framing.gestureCrop(initial,crop,{x:.5,y:.5},{x:.85,y:-.2},factor);
        assert.equal(crop.a,true);
        assert(framing.coverageLayers(framing.layout(null,iw,ih,width,height,{adaptive:true,surface:"overview",crop})));
      }
      const legacy={x:.1,y:-.1,z:1.17};
      assert.deepEqual(framing.layout(null,iw,ih,width,height,{adaptive:true,crop:legacy}),
        framing.layout(null,iw,ih,width,height,{crop:legacy}));
    }
  }
});
