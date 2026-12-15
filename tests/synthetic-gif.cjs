// Test-only synthetic GIF encoder (dummy fixtures; not loaded by the app).
// syntheticGif({width,height,palette:[[r,g,b]...],frames:[{pixels:Uint8Array(w*h),delay,x,y,w,h}],loop})
const word=n=>[n&255,(n>>8)&255];
function lzw(indexes,min=8){
  const clear=1<<min,end=clear+1,width=min+1,limit=(1<<width)-end-1,out=[];let acc=0,bits=0,n=0;
  const put=code=>{acc|=code<<bits;bits+=width;while(bits>=8){out.push(acc&255);acc>>>=8;bits-=8;}};
  put(clear);for(const i of indexes){if(n===limit){put(clear);n=0;}put(i);n++;}
  put(end);if(bits)out.push(acc&255);
  const blocks=[min];for(let i=0;i<out.length;i+=255){const k=Math.min(255,out.length-i);blocks.push(k);for(let j=0;j<k;j++)blocks.push(out[i+j]);}
  blocks.push(0);return blocks;
}
function syntheticGif({width,height,palette,frames,loop=true}){
  const size=Math.max(1,Math.ceil(Math.log2(palette.length))-1),table=2<<size,bytes=[...Buffer.from('GIF89a')];
  bytes.push(...word(width),...word(height),0x80|(size<<4)|size,0,0);
  for(let i=0;i<table;i++)bytes.push(...(palette[i]||[0,0,0]));
  if(loop)bytes.push(0x21,0xff,11,...Buffer.from('NETSCAPE2.0'),3,1,0,0,0);
  for(const f of frames){
    const w=f.w||width,h=f.h||height;
    bytes.push(0x21,0xf9,4,1<<2,...word(f.delay??20),0,0,0x2c,...word(f.x||0),...word(f.y||0),...word(w),...word(h),0);
    for(const b of lzw(f.pixels))bytes.push(b);
  }
  bytes.push(0x3b);return Buffer.from(bytes);
}
const fill=(w,h,fn)=>{const p=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)p[y*w+x]=fn(x,y);return p;};
// A visibly animated square: frames alternate between two colors.
const blinking=({edge=64,frames=4,delay=20}={})=>syntheticGif({width:edge,height:edge,palette:[[220,40,40],[40,90,220]],
  frames:Array.from({length:frames},(_,k)=>({pixels:fill(edge,edge,()=>k&1),delay}))});
module.exports={syntheticGif,fill,blinking};
