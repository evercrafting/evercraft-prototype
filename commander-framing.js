/* Local artwork framing: exact reviewed subjects, connected foreground, and crop geometry. */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.ECCommanderFraming=api;
})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  const size=40;
  const number=(n,min,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const round=n=>Math.round(n*40)/40;
  const fallback=Object.freeze({x:.5,y:.425,w:.72,h:.72,z:1});
  const reviewed=Object.freeze({
    // Exact rendered artwork, not card name. Entries are normalized source-image coordinates.
    "front:909e62fa-4585-495e-812b-5df56af24610":{x:0.4,y:0.35,w:0.62,h:0.68,z:1.04}, // Ghoulcaller Gisa FDC #6
    "front:779e3944-4342-4151-9963-87e8d41fd2ff":{x:0.44,y:0.32,w:0.64,h:0.62,z:1}, // Ghoulcaller Gisa CC2 #2
    "front:bbd9aba4-6db6-417b-8515-5617f0acdc9b":{x:0.59,y:0.31,w:0.61,h:0.64,z:1.06}, // Ghoulcaller Gisa C14 #23
    "front:20094a0c-ea67-4c62-811a-5225f70d41f4":{x:0.71,y:0.39,w:0.69,h:0.68,z:1.02}, // Kaalia of the Vast SLD #1563
    "front:0e42cd7b-8ce5-46a6-a44b-2b1dc8477d86":{x:0.51,y:0.4,w:0.8,h:0.69,z:1}, // Kaalia of the Vast MH3 #489
    "front:7782562f-cd13-4770-930c-95ad4263f24d":{x:0.53,y:0.32,w:0.65,h:0.67,z:1.02}, // Kaalia of the Vast MH3 #375
    "front:ef099f25-2b0b-4028-8490-fbc859e35f6c":{x:0.51,y:0.34,w:0.7,h:0.62,z:1.02}, // Kaalia of the Vast MH3 #343
    "front:86f670f9-c5b7-4eb0-a7d0-d16513fadf74":{x:0.52,y:0.35,w:0.81,h:0.68,z:1}, // Kaalia of the Vast 2XM #354
    "front:4b71d89b-7ba4-406f-8736-ac62b9864f21":{x:0.58,y:0.34,w:0.77,h:0.68,z:1}, // Kaalia of the Vast CMD #206
    "front:3865036d-d1cc-4f81-8f2a-a5fef4c67fa8":{x:0.49,y:0.34,w:0.74,h:0.65,z:1}, // Anti-Venom, Horrifying Healer LMAR #1
    "front:4d174223-b7d5-4c71-8a3d-8c878a5b45b7":{x:0.53,y:0.32,w:0.72,h:0.68,z:1.04}, // Eddie Brock // Venom, Lethal Protector SPM #233
    "front:1a172a40-7758-43ca-861b-8375a94d329e":{x:0.55,y:0.34,w:0.84,h:0.72,z:1}, // Eddie Brock // Venom, Lethal Protector SPM #224
    "front:ab3d51a4-40f0-4606-b5f9-2686c12fd54b":{x:0.56,y:0.39,w:0.87,h:0.7,z:1}, // Venom, Evil Unleashed SPM #71
    "front:f3455651-e643-445e-9489-51e4e24fca4c":{x:0.65,y:0.42,w:0.63,h:0.63,z:1.04}, // Eddie Brock // Venom, Lethal Protector SPM #55
    "front:f5f80d82-d64c-466f-8874-9cfb00469f02":{x:0.51,y:0.34,w:0.7,h:0.65,z:1.02}, // Agent Venom SPM #49
    "front:560384fe-7be0-4b93-a515-2fe687ab2492":{x:0.5,y:0.38,w:0.77,h:0.66,z:1}, // Anti-Venom, Horrifying Healer SPM #1
    "front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6":{x:.55,y:.24,w:.76,h:.78,z:1}, // Nahiri, Forged in Fury MAT #36
    "front:bc3c9437-a7e3-4098-992c-ffc929ee0e6e":{x:.57,y:.24,w:.76,h:.78,z:1}, // Nahiri MAT #136
    "front:85eaf5e7-77dc-4842-a70c-ce4ac7f724df":{x:.65,y:.28,w:.67,h:.78,z:1}, // Sephiroth, Fabled SOLDIER FIN #115
    "front:7f31721a-8fd4-46ca-bef9-d24ad4663a58":{x:.65,y:.28,w:.67,h:.78,z:1}, // Sephiroth PFIN #115s
    "front:c47d09a5-a6d2-4bc2-bf65-b32e3c897c49":{x:.37,y:.21,w:.85,h:.84,z:1}, // Venom, King in Black MAR #22
    "front:91a7f124-79af-45c2-a43d-7004bbda3045":{x:0.55,y:0.18,w:0.63,h:0.68,z:1}, // Doctor Doom, King of Latveria PMEI #2026-26
    "front:ee609b68-5c9c-43e0-aff4-eb1bbc8b2911":{x:0.51,y:0.33,w:0.78,h:0.65,z:1}, // Emrakul, the Exigent Doom FRA #438
    "front:b9997d93-4c6f-49dd-8ff0-76901fe78859":{x:0.56,y:0.34,w:0.79,h:0.7,z:1}, // Doctor Doom, King of Latveria LMAR #7
    "front:c4061059-9fdc-4bc2-b099-a06ddf3869f6":{x:0.54,y:0.31,w:0.82,h:0.67,z:1}, // Emrakul, the Exigent Doom FRA #403
    "front:c3ff8dd3-88a8-49dc-a59b-e2748680623c":{x:0.51,y:0.35,w:0.79,h:0.63,z:1}, // Emrakul, the Exigent Doom FRA #1
    "front:06255e9e-5395-41ed-ad89-1e7b2b5478d3":{x:0.53,y:0.59,w:0.65,h:0.6,z:1.02}, // Doctor Doom MSH #394
    "front:08b2c1c8-52cd-4c7d-a15a-4703df31dd14":{x:0.53,y:0.3,w:0.65,h:0.69,z:1.02}, // Doctor Doom MSH #365
    "front:99ad63c7-0686-4f20-bc81-7b06df2bcb4a":{x:0.72,y:0.39,w:0.85,h:0.77,z:1}, // Miirym, Sentinel Wyrm SLD #2500
    "front:96f0daf2-36c5-4b3e-ab81-7317682a406b":{x:0.45,y:0.44,w:0.88,h:0.75,z:1}, // Miirym, Sentinel Wyrm CLB #431
    "front:a934590b-5c70-4f07-af67-fbe817a99531":{x:0.53,y:0.49,w:0.84,h:0.72,z:1}, // Miirym, Sentinel Wyrm CLB #284
    "front:b0a2f99c-3ea9-4fea-8524-389959cab4d2":{x:0.5,y:0.39,w:0.75,h:0.65,z:1}, // The Gitrog Monster INR #489
    "front:f74298f2-c9f7-4c5d-9fab-8fd8d6952059":{x:0.55,y:0.39,w:0.82,h:0.69,z:1}, // The Gitrog Monster BLC #88
    "front:5f569425-465f-42a8-ae4e-7e98d70cc2af":{x:0.52,y:0.37,w:0.65,h:0.68,z:1.02}, // The Gitrog Monster SLD #1051
    "front:debd0dfa-c20d-4886-a80e-26f800cfc17b":{x:0.52,y:0.45,w:0.76,h:0.69,z:1}, // The Gitrog Monster PJ21 #5
    "front:5790dd89-2be5-4a77-9450-2d3c1422bfc9":{x:0.37,y:0.37,w:0.73,h:0.67,z:1.02}, // The Gitrog Monster SOI #245
    "front:44d7906e-8a89-4644-acb5-46fbe97ab39f":{x:0.59,y:0.31,w:0.61,h:0.64,z:1.06},
    "front:e71c8c39-3fbb-4a42-9cf6-b3224f5a56fc":{x:0.51,y:0.4,w:0.8,h:0.69,z:1},
    "front:61741337-1f9d-42f2-8e79-c7bae436ec59":{x:0.38,y:0.3,w:0.72,h:0.66,z:1.03},
    "img/ghoulcaller-gisa-art.webp":{x:0.59,y:0.31,w:0.61,h:0.64,z:1.06},
    "img/kaalia-of-the-vast-art.webp":{x:0.51,y:0.4,w:0.8,h:0.69,z:1},
    "img/tiles/kaalia-larson-cover.webp":{x:0.71,y:0.39,w:0.69,h:0.68,z:1.02},
    "img/gandalf-the-white-art.webp":{x:0.51,y:0.29,w:0.7,h:0.68,z:1.02},
    "img/tiles/gandalf-yanner-cover.webp":{x:0.38,y:0.3,w:0.72,h:0.66,z:1.03},
  });
  // Reviewed head/upper-body regions, in coordinates of that exact art crop.
  // These include silhouettes and near-edge subjects, not just human faces.
  const reviewedSubject=Object.freeze({
    "front:c930c9cc-1b64-4f36-afe2-6bf120a74ce2":[.36,.045,.67,.56], // Chippy / Scars of Mirrodin Skithiryx
    "front:909e62fa-4585-495e-812b-5df56af24610":[.28,.16,.56,.45],
    "front:20094a0c-ea67-4c62-811a-5225f70d41f4":[.65,.22,.88,.56],
    "img/tiles/kaalia-larson-cover.webp":[.65,.22,.88,.56],
    "front:61741337-1f9d-42f2-8e79-c7bae436ec59":[.23,.02,.48,.43],
    "img/tiles/gandalf-yanner-cover.webp":[.23,.02,.48,.43],
    "img/gandalf-the-white-art.webp":[.38,.03,.64,.42],
    "img/ghoulcaller-gisa-art.webp":[.44,.06,.69,.43],
    "front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6":[.42,.035,.65,.35],
    "front:bc3c9437-a7e3-4098-992c-ffc929ee0e6e":[.44,.046,.68,.39],
    "front:4891486a-9c35-4666-83b0-9fcb1da5d126":[.54,.035,.76,.41],
    "front:c47d09a5-a6d2-4bc2-bf65-b32e3c897c49":[.25,.07,.48,.43],
    "front:ab3d51a4-40f0-4606-b5f9-2686c12fd54b":[.47,.05,.82,.51],
    "front:91a7f124-79af-45c2-a43d-7004bbda3045":[.44,0,.70,.23],
    "front:08b2c1c8-52cd-4c7d-a15a-4703df31dd14":[.31,.01,.55,.43],
    "front:85eaf5e7-77dc-4842-a70c-ce4ac7f724df":[.54,.08,.73,.40],
    "front:7f31721a-8fd4-46ca-bef9-d24ad4663a58":[.54,.08,.73,.40],
    "front:a934590b-5c70-4f07-af67-fbe817a99531":[.30,.13,.88,.55],
    "front:99ad63c7-0686-4f20-bc81-7b06df2bcb4a":[.64,.10,1,.74],
    "front:b0a2f99c-3ea9-4fea-8524-389959cab4d2":[.22,.14,.86,.59],
    "front:ee609b68-5c9c-43e0-aff4-eb1bbc8b2911":[.34,.11,.68,.53],
  });
  const reviewedHead=Object.freeze({
    "front:909e62fa-4585-495e-812b-5df56af24610":[.32,.19,.50,.36],
    "front:20094a0c-ea67-4c62-811a-5225f70d41f4":[.71,.22,.86,.43],
    "img/tiles/kaalia-larson-cover.webp":[.71,.22,.86,.43],
    "front:61741337-1f9d-42f2-8e79-c7bae436ec59":[.29,.025,.46,.30],
    "img/tiles/gandalf-yanner-cover.webp":[.29,.025,.46,.30],
    "img/gandalf-the-white-art.webp":[.42,.035,.59,.28],
    "img/ghoulcaller-gisa-art.webp":[.49,.067,.66,.32],
    "front:90eb0859-d24e-4703-8930-1cd4ac1fb3b6":[.48,.035,.66,.29],
    "front:bc3c9437-a7e3-4098-992c-ffc929ee0e6e":[.48,.04,.66,.32],
    "front:c47d09a5-a6d2-4bc2-bf65-b32e3c897c49":[.28,.075,.45,.31],
    "front:c930c9cc-1b64-4f36-afe2-6bf120a74ce2":[.37,.056,.57,.27],
    "front:91a7f124-79af-45c2-a43d-7004bbda3045":[.50,0,.68,.16],
    "front:08b2c1c8-52cd-4c7d-a15a-4703df31dd14":[.34,.015,.55,.29],
    "front:85eaf5e7-77dc-4842-a70c-ce4ac7f724df":[.58,.08,.72,.29],
    "front:7f31721a-8fd4-46ca-bef9-d24ad4663a58":[.58,.08,.72,.29],
    "front:a934590b-5c70-4f07-af67-fbe817a99531":[.54,.12,.88,.39],
    "front:99ad63c7-0686-4b3e-ab81-7b06df2bcb4a":[.70,.10,.98,.45],
    "front:b0a2f99c-3ea9-4fea-8524-389959cab4d2":[.25,.20,.81,.46],
    "front:ee609b68-5c9c-43e0-aff4-eb1bbc8b2911":[.37,.12,.60,.46],
  });
  // Reviewed source windows exclude printed aliases accidentally present in
  // particular catalog art crops. Coordinates refer to the untouched source,
  // not the card scan. Do not extrapolate a title mask to another printing.
  const gitrog="b0a2f99c-3ea9-4fea-8524-389959cab4d2";
  const gitrogArt="f3a659f5-5d09-4095-9974-35277911f4ed";
  const gitrogOriginal="https://cards.scryfall.io/art/front/f/3/"+gitrogArt+".webp";
  // The art card front and INR #489 share official illustration UUID
  // fea552cd-20be-41aa-90af-61e0af115d15. The former is the full unlettered painting,
  // including the artist's signature. It is delivered rotated by the provider.
  function sameIllustrationSource(id){return id===gitrog?gitrogOriginal:null;}
  function rotation(key){return key==="front:"+gitrog+":original"?-90:0;}
  const illustrationWindows=Object.freeze({
    "front:c47d09a5-a6d2-4bc2-bf65-b32e3c897c49":Object.freeze([0,24/457,1,1]), // MAR #22: both encodings contain the printed Skithiryx alias at the top
    ["front:"+gitrog]:Object.freeze([.22,.106,.945,.77]), // exact catalog fallback, excluding poster text, cost and title
  });
  // Scryfall's 625x682 full-art crops overlay the title and rules/type text.
  // The same dimensions also occur on textless art, so callers verify metadata.
  const fullArtWindow=Object.freeze([.032,.06,.968,.672]);
  function isFullArtCrop(width,height){return width===625&&height===682;}
  function fullArtTransform(imageWidth,imageHeight,width,height){
    if(![imageWidth,imageHeight,width,height].every(n=>number(n,1e-5,1e7)))return null;
    const [left,top,right,bottom]=fullArtWindow;
    const base=Math.max(width/imageWidth,height/imageHeight);
    const scale=Math.max(width/(imageWidth*(right-left)),height/(imageHeight*(bottom-top)));
    const dw=imageWidth*scale,dh=imageHeight*scale;
    const x=clamp(width/2-(left+right)*dw/2,width-right*dw,-left*dw);
    // Wide banners favor the upper part of the illustration, where faces usually are.
    const y=-top*dh;
    const k=scale/base;
    // Move the bitmap inside the image as well as transforming the image itself.
    // Translating only the image can expose an empty area because object-fit
    // does not paint source pixels outside the image element's bounds.
    const axis=(origin,length,source)=>{
      const min=length-source*base;
      const lower=Math.max(length-k*length,origin);
      const upper=Math.min(0,origin-k*min);
      const preferred=origin-k*min/2;
      const t=lower<=upper?clamp(preferred,lower,upper):clamp(preferred,Math.min(0,length-k*length),0);
      return [t,clamp((origin-t)/k,min,0)];
    };
    const [tx,ox]=axis(x,width,imageWidth),[ty,oy]=axis(y,height,imageHeight);
    const clipLeft=-tx/k,clipTop=-ty/k;
    const clipRight=(width-tx)/k,clipBottom=(height-ty)/k;
    return {k,tx,ty,ox,oy,x,y,dw,dh,clip:[
      clamp(clipTop/height,0,1)*100,clamp(1-clipRight/width,0,1)*100,
      clamp(1-clipBottom/height,0,1)*100,clamp(clipLeft/width,0,1)*100]};
  }

  function sourceWindow(key,imageWidth,imageHeight){
    if(rotation(key))return null;
    if(imageWidth&&imageHeight&&Math.abs(imageWidth/imageHeight-626/457)>.035)return null;
    return illustrationWindows[key?.split(":").slice(0,2).join(":")]||null;
  }
  function illustrationFrame(frame,window){
    if(!valid(frame)||!validBox(window))return frame;
    const [left,top,right,bottom]=window,w=right-left,h=bottom-top;
    const region=box=>{
      if(!validBox(box))return undefined;
      const local=[clamp((box[0]-left)/w,0,1),clamp((box[1]-top)/h,0,1),
        clamp((box[2]-left)/w,0,1),clamp((box[3]-top)/h,0,1)];
      return validBox(local)?local:undefined;
    };
    return {...frame,x:clamp((frame.x-left)/w,.025,.975),y:clamp((frame.y-top)/h,.025,.975),
      w:clamp(frame.w/w,.15,1),h:clamp(frame.h/h,.15,1),subject:region(frame.subject),head:region(frame.head)};
  }
  function imageBox(box,window){
    if(!box||!validBox(window))return box;
    const [left,top,right,bottom]=window;
    const w=box.w/(right-left),h=box.h/(bottom-top);
    return {w,h,x:box.x-left*w,y:box.y-top*h};
  }
  function validBox(box){
    return Array.isArray(box)&&box.length===4&&box.every(n=>number(n,0,1))&&box[0]<box[2]&&box[1]<box[3];
  }
  function valid(frame){
    return !!frame&&number(frame.x,.025,.975)&&number(frame.y,.025,.975)&&
      number(frame.w,.15,1)&&number(frame.h,.15,1)&&number(frame.z,1,1.18)&&(!frame.subject||validBox(frame.subject))&&(!frame.head||validBox(frame.head));
  }
  function artKey(source){
    if(typeof source!=="string")return null;
    if(source===gitrogOriginal||(source.startsWith(gitrogOriginal+"?")&&/^\d{1,15}$/.test(source.slice(gitrogOriginal.length+1))))
      return "front:"+gitrog+":original";
    const asset=/^(img\/[\w./-]+\.webp)$/.exec(source);
    if(asset&&!asset[1].split("/").includes(".."))return asset[1];
    const match=/^https:\/\/cards\.scryfall\.io\/(art_crop|art)\/(front|back)\/([0-9a-f])\/([0-9a-f])\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(jpg|webp)(?:\?(\d{1,15}))?$/i.exec(source);
    if(!match)return null;
    const [,kind,face,first,second,uuid,ext,version]=match;
    if(uuid.slice(0,2).toLowerCase()!==(first+second).toLowerCase()||
      (kind==="art_crop"?ext!=="jpg":ext!=="webp"))return null;
    return face+":"+uuid.toLowerCase()+(version?":"+version:"");
  }
  function explicitFrame(key){
    if(rotation(key))return {x:.55,y:.30,w:.72,h:.57,z:1,head:[.23,.16,.86,.43],subject:[.14,.15,.92,.59]};
    const art=key?.split(":").slice(0,2).join(":");
    const frame=reviewed[art];
    if(!frame&&!reviewedSubject[art])return null;
    const subject=reviewedSubject[art],head=reviewedHead[art];
    return subject?{...(frame||fallback),subject,head}:frame;
  }
  // Browser canvas resizers use different filters. Box-average original pixels in software
  // so the low-resolution input does not change between Chromium and WebKit.
  function raster(rgba,width,height){
    if(width<size||height<size||rgba.length!==width*height*4)return null;
    const out=new Uint8ClampedArray(size*size*4);
    for(let y=0;y<size;y++){
      const y0=Math.floor(y*height/size),y1=Math.floor((y+1)*height/size);
      for(let x=0;x<size;x++){
        const x0=Math.floor(x*width/size),x1=Math.floor((x+1)*width/size);
        const count=(y1-y0)*(x1-x0),target=(y*size+x)*4;
        let r=0,g=0,b=0;
        for(let iy=y0;iy<y1;iy++)for(let ix=x0;ix<x1;ix++){
          const k=(iy*width+ix)*4;
          r+=rgba[k];g+=rgba[k+1];b+=rgba[k+2];
        }
        out[target]=Math.round(r/count/4)*4;out[target+1]=Math.round(g/count/4)*4;
        out[target+2]=Math.round(b/count/4)*4;out[target+3]=255;
      }
    }
    return out;
  }
  // Use foreground connectivity as a second, independent signal. Dark creatures, pale
  // faces and stylized outlines can all be distinguished from their local border palette.
  // Favor a connected compact head and its support beneath over a distant sharp accent.
  function foreground(L,C,D){
    const palette=[];
    const p=(x,y)=>y*size+x;
    for(let i=1;i<size-1;i+=3)for(const [x,y] of [[1,i],[i,1],[size-2,i],[i,size-2]]){
      const j=p(x,y);palette.push([L[j],C[j],D[j]]);
    }
    const scores=new Float32Array(size*size),mask=new Uint8Array(size*size),parts=[];
    for(let i=0;i<scores.length;i++){
      let near=Infinity;
      for(const [l,c,d] of palette)near=Math.min(near,Math.abs(L[i]-l)+.55*Math.abs(C[i]-c)+.55*Math.abs(D[i]-d));
      scores[i]=near;
    }
    for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
      const i=p(x,y);
      const neighbors=scores[i-1]+scores[i+1]+scores[i-size]+scores[i+size];
      if(scores[i]>14&&neighbors>53)mask[i]=1;
    }
    for(let start=0;start<mask.length;start++){
      if(mask[start]!==1)continue;
      mask[start]=2;
      const cells=[start],rows=new Uint8Array(size);
      let x0=size,y0=size,x1=0,y1=0,total=0,mx=0;
      for(let j=0;j<cells.length;j++){
        const i=cells[j],x=i%size,y=Math.floor(i/size);
        rows[y]++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        total+=scores[i];mx+=x*scores[i];
        for(const k of [i-1,i+1,i-size,i+size])if(mask[k]===1){mask[k]=2;cells.push(k);}
      }
      const w=x1-x0+1,h=y1-y0+1,area=cells.length;
      if(area<18||area>size*size*.62||w<4||h<4||area/(w*h)<.27)continue;
      const centre=mx/total,central=.80+.20*(1-Math.abs(centre/size-.5)*2);
      const edge=(x0===1||x1===size-2)&&h<6?.46:1;
      parts.push({cells,rows,w,h,x0,y0,x1,y1,centre,rank:Math.sqrt(area)*Math.min(70,total/area)*central*edge});
    }
    parts.sort((a,b)=>b.rank-a.rank);
    const main=parts[0],rival=parts[1];
    if(!main||main.rank<98||rival&&(rival.rank/main.rank>.68&&Math.abs(main.centre-rival.centre)>size*.22))return null;
    const {cells,rows,w,h,x0,y0,x1,y1,centre}=main;
    const crownEnd=y0+Math.max(3,Math.round(h*.36));
    const shoulderEnd=y0+Math.max(5,Math.round(h*.58));
    const crown=Array.from(rows.slice(y0,crownEnd+1)),shoulder=Array.from(rows.slice(crownEnd+1,shoulderEnd+1));
    const headWidth=Math.max(...crown),shoulders=Math.max(0,...shoulder);
    // An upper lobe above a broader body is useful but never required for nonhumanoids.
    const head=shoulders>=headWidth*1.12&&h>=10&&headWidth>=3;
    const upper=cells.filter(i=>Math.floor(i/size)<=crownEnd);
    const hx=head?upper.reduce((sum,i)=>sum+i%size,0)/upper.length:centre;
    const hy=head?y0+h*.28:y0+h*.46;
    const subject=[x0/size,y0/size,(x1+1)/size,(head?Math.min(y1+1,shoulderEnd+3):y1+1)/size];
    const landmark=head?[Math.min(...upper.map(i=>i%size))/size,y0/size,(Math.max(...upper.map(i=>i%size))+1)/size,(crownEnd+1)/size]:undefined;
    return {x:(hx+.5)/size,y:(hy+.5)/size,subject,head:landmark};
  }
  function sample(rgba){
    if(!rgba||rgba.length!==size*size*4)return null;
    const n=size*size,L=new Float32Array(n),C=new Float32Array(n),D=new Float32Array(n);
    const background=[0,0,0,0];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=y*size+x,k=i*4,r=rgba[k],g=rgba[k+1],b=rgba[k+2];
      L[i]=.2126*r+.7152*g+.0722*b;C[i]=r-g;D[i]=b-(r+g)/2;
      if(y<3||y>=size-3||x<3||x>=size-3){
        background[0]+=L[i];background[1]+=C[i];background[2]+=D[i];background[3]++;
      }
    }
    const shape=foreground(L,C,D);
    const [l0,c0,d0]=background.slice(0,3).map(v=>v/background[3]);
    const points=new Float32Array(n);
    let peak=0,mean=0;
    for(let y=3;y<size-3;y++)for(let x=3;x<size-3;x++){
      const i=y*size+x;
      // Regional contrast favors shapes, edges and distinct colors, including dark silhouettes.
      let near=0,far=0,k=0;
      for(const dy of [-3,0,3])for(const dx of [-3,0,3]){
        if(!dx&&!dy)continue;
        const j=i+dy*size+dx;
        near+=Math.abs(L[i]-L[j])+.36*Math.abs(C[i]-C[j])+.31*Math.abs(D[i]-D[j]);k++;
      }
      far=.54*Math.abs(L[i]-l0)+.21*Math.abs(C[i]-c0)+.22*Math.abs(D[i]-d0);
      // Soft portrait prior only: a strong off-center or lower subject can still win.
      const prior=.76+.24*(1-Math.min(1,Math.hypot((x-19.5)/24,(y-16)/25)));
      points[i]=(near/k*.60+far*.40)*prior;
      mean+=points[i];
    }
    mean/=(size-6)**2;
    const smooth=new Float32Array(n);
    for(let y=5;y<size-5;y++)for(let x=5;x<size-5;x++){
      const i=y*size+x;
      let sum=0;
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)sum+=points[i+dy*size+dx];
      smooth[i]=sum/25;
      if(smooth[i]>peak)peak=smooth[i];
    }
    if(peak<13||peak<mean*1.23)return shapedFrame(shape);
    let lead=0;
    for(let i=1;i<n;i++)if(smooth[i]>smooth[lead])lead=i;
    const lx=lead%size,ly=Math.floor(lead/size);
    let rivals=0,local=0;
    for(let y=5;y<size-5;y++)for(let x=5;x<size-5;x++){
      const confidence=Math.max(0,smooth[y*size+x]-peak*.76);
      const d=(x-lx)**2+(y-ly)**2;
      if(d<100)local+=confidence;
      else if(d>260)rivals+=confidence;
    }
    if(rivals>local*.87)return shapedFrame(shape);
    // Blend near-tied salient areas instead of jumping between competing subjects.
    let rx=0,ry=0,peaks=0;
    for(let y=5;y<size-5;y++)for(let x=5;x<size-5;x++){
      const weight=Math.max(0,smooth[y*size+x]-peak*.78)**2;
      rx+=x*weight;ry+=y*weight;peaks+=weight;
    }
    rx/=peaks;ry/=peaks;
    const xMass=new Float32Array(size),yMass=new Float32Array(size);
    let total=0;
    for(let y=5;y<size-5;y++)for(let x=5;x<size-5;x++){
      const score=smooth[y*size+x];
      const weight=Math.max(0,score-Math.max(mean*1.05,peak*.37))*
        Math.exp(-((x-rx)**2+(y-ry)**2)/250);
      xMass[x]+=weight;yMass[y]+=weight;total+=weight;
    }
    if(total<100)return shapedFrame(shape);
    function quantile(hist,q){
      let sum=0;
      for(let i=0;i<hist.length;i++){sum+=hist[i];if(sum>=total*q)return (i+.5)/size}
      return 1;
    }
    const x0=quantile(xMass,.08),x1=quantile(xMass,.92),y0=quantile(yMass,.08),y1=quantile(yMass,.92);
    const w=clamp(x1-x0+.20,.30,.90),h=clamp(y1-y0+.22,.33,.90);
    const frame={x:round(clamp(.68*quantile(xMass,.5)+.32*(rx+.5)/size,.15,.85)),
      y:round(clamp(.72*quantile(yMass,.43)+.28*(ry+.5)/size,.15,.81)),
      w:round(w),h:round(h),z:w<.48&&h<.53?1.12:w<.58&&h<.60?1.06:1};
    if(shape){
      if(Math.hypot(frame.x-shape.x,frame.y-shape.y)>.29)return null;
      return shapedFrame(shape);
    }
    // A point of contrast alone is not enough to zoom in; keep the wider art.
    return valid(frame)?{...frame,z:1}:null;
  }
  function shapedFrame(shape){
    if(!shape)return null;
    const [l,t,r,b]=shape.subject;
    const frame={x:round(clamp(shape.x,.025,.975)),y:round(clamp(shape.y,.025,.975)),
      w:clamp(r-l+.18,.22,1),h:clamp(b-t+.20,.22,1),z:1,subject:shape.subject,head:shape.head};
    return valid(frame)?frame:null;
  }
  // Frame placement is solved in viewport units. For a filled axis only
  // [1-span,0] is legal. Fit a face and its margins first, then the silhouette
  // where possible. When both cannot fit, keep the more important landmark.
  function placeAxis(span,point,target,head,padding,body){
    const min=1-span,max=0;
    const preference=target-point*span;
    if(!head)return clamp(preference,min,max);
    const safe=(region,pad)=>{
      const a=Math.max(min,pad-region[0]*span),b=Math.min(max,1-pad-region[1]*span);
      return a<=b+1e-10?[a,Math.max(a,b)]:null;
    };
    const face=safe(head,padding)||safe(head,0);
    if(!face)return clamp(.48-(head[0]+head[1])*span/2,min,max);
    const torso=body&&safe(body,0);
    const lower=torso?Math.max(torso[0],face[0]):face[0];
    const upper=torso?Math.min(torso[1],face[1]):face[1];
    return lower<=upper?clamp(preference,lower,upper):clamp(preference,face[0],face[1]);
  }
  function layout(frame,imageWidth,imageHeight,width,height,{thumbnail=false,surface="tile",nudge,crop,window}={}){
    if(![imageWidth,imageHeight,width,height].every(n=>number(n,1e-5,1e7)))return null;
    if(validBox(window)){
      imageWidth*=window[2]-window[0];imageHeight*=window[3]-window[1];
      frame=illustrationFrame(frame,window);
    }
    const ratio=(imageWidth/imageHeight)/(width/height);
    const w=Math.max(1,ratio),h=Math.max(1,1/ratio);
    const known=valid(frame),focus=known?frame:fallback;
    const body=known&&validBox(focus.subject)?focus.subject:null;
    // Exact head boxes are reviewed per illustration; otherwise a connected
    // upper lobe or the prominent silhouette keeps the same broad placement.
    const suggestion=known&&focus.y<=.56?[clamp(focus.x-.105,0,1),clamp(focus.y-.16,0,1),
      clamp(focus.x+.105,0,1),clamp(focus.y+.055,0,1)]:null;
    const head=known&&validBox(focus.head)?focus.head:body?
      [body[0],body[1],body[2],body[1]+(body[3]-body[1])*.56]:suggestion;
    const headX=head?(head[0]+head[2])/2:focus.x;
    const headY=head?(head[1]+head[3])/2:focus.y;
    const header=surface==="decklist",overview=surface==="overview";
    const x=placeAxis(w,headX,thumbnail?.50:header?.55:.53,head&&[head[0],head[2]],.055,body&&[body[0],body[2]]);
    const y=placeAxis(h,headY,header?.32:overview?.29:.25,head&&[head[1],head[3]],header?.044:.06,
      body&&[body[1],body[3]]);
    // The cover is always filled with the single exact source. Existing
    // fit-mode saves are read in their original coordinates, then constrained
    // to the smallest valid cover without changing the saved record.
    if(validCrop(crop)&&crop.a===true){
      const scale=Math.min(1/w,1/h),fw=w*scale,fh=h*scale;
      const fit={w:fw,h:fh,x:clamp(.5-headX*fw,0,1-fw),
        y:clamp((overview?.10:header?.32:.40)-headY*fh,0,1-fh),adaptive:true};
      const old=manualBox(fit,crop),z=zoom(old.w/w),nw=w*z,nh=h*z;
      const nx=boundAxis(.5-(.5-old.x)*nw/old.w,nw);
      const ny=boundAxis(.5-(.5-old.y)*nh/old.h,nh);
      const coverCrop={x:(nx-x-(w-nw)/2)/w,y:(ny-y-(h-nh)/2)/h,z};
      return {w:nw,h:nh,x:nx,y:ny,coverCrop,contain:false,
        px:nw>1?clamp(nx/(1-nw),0,1):.5,py:nh>1?clamp(ny/(1-nh),0,1):0};
    }
    let box={w,h,x,y};
    if(Array.isArray(nudge)&&nudge.length===2&&nudge.every(n=>Number.isInteger(n)&&Math.abs(n)<=2)){
      box.x=clamp(x+nudge[0]*.042,1-w,0);
      box.y=clamp(y+nudge[1]*.042,1-h,0);
    }
    if(validCrop(crop))box=manualBox(box,crop);
    return {...box,contain:false,px:Math.abs(1-box.w)>1e-8?clamp(box.x/(1-box.w),0,1):.5,
      py:Math.abs(1-box.h)>1e-8?clamp(box.y/(1-box.h),0,1):0};
  }
  function validCrop(crop){
    // Read previously saved pre-edge-to-edge values without deleting them.
    // Render and save use the new minimum cover scale of 1.
    return !!crop&&number(crop.x,-2,2)&&number(crop.y,-2,2)&&number(crop.z,.66,3);
  }
  function fullCoverage(box){
    return !!box&&[box.x,box.y,box.w,box.h].every(Number.isFinite)&&
      box.x<=1e-7&&box.y<=1e-7&&box.x+box.w>=1-1e-7&&box.y+box.h>=1-1e-7;
  }
  const zoom=z=>clamp(z,1,3);
  function boundAxis(position,span){
    return clamp(position,Math.min(0,1-span),Math.max(0,1-span));
  }
  function manualBox(base,crop){
    const z=zoom(crop.z),w=base.w*z,h=base.h*z;
    const left=base.x+(base.w-w)/2+crop.x*(base.adaptive?1:base.w),top=base.y+(base.h-h)/2+crop.y*(base.adaptive?1:base.h);
    return {w,h,x:boundAxis(left,w),y:boundAxis(top,h)};
  }
  function gestureCrop(base,crop,before,after,factor){
    const old=manualBox(base,crop),z=zoom(zoom(crop.z)*factor),w=base.w*z,h=base.h*z;
    const x=boundAxis(after.x-(before.x-old.x)*w/old.w,w);
    const y=boundAxis(after.y-(before.y-old.y)*h/old.h,h);
    return {x:clamp((x-base.x-(base.w-w)/2)/(base.adaptive?1:base.w),-2,2),y:clamp((y-base.y-(base.h-h)/2)/(base.adaptive?1:base.h),-2,2),z,...(base.adaptive?{a:true}:{})};
  }
  function verticalEndpoint(base,crop,which){
    const current=manualBox(base,crop),z=zoom(crop.z);
    const y=which==="top"?0:1-current.h;
    return {x:clamp((current.x-base.x-(base.w-current.w)/2)/(base.adaptive?1:base.w),-2,2),
      y:clamp((y-base.y-(base.h-current.h)/2)/(base.adaptive?1:base.h),-2,2),z,...(base.adaptive?{a:true}:{})};
  }
  return {size,artKey,fullArtWindow,isFullArtCrop,fullArtTransform,explicitFrame,raster,sample,layout,valid,validCrop,fullCoverage,gestureCrop,sourceWindow,imageBox,verticalEndpoint,sameIllustrationSource,rotation};
});
