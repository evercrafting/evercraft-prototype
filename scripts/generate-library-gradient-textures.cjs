/* Reproduce the approved CSS fade and tint material as technical textures.
 * No artwork is rasterized here. Output is linear RGBA, filter 0 PNG rows,
 * and is embedded in the shell so it never requires a network request.
 */
const {deflateSync,inflateSync}=require("node:zlib");
const {createHash}=require("node:crypto");
const N=256, crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
 return n>>>0;
});
const clamp=x=>Math.max(0,Math.min(1,x));
function chunk(name,bytes){
 const type=Buffer.from(name),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(bytes.length);
 let c=0xffffffff;for(const v of Buffer.concat([type,bytes]))c=crcTable[(c^v)&255]^(c>>>8);
 crc.writeUInt32BE((c^0xffffffff)>>>0);return Buffer.concat([len,type,bytes,crc]);
}
function interp(t,points){
 for(let i=1;i<points.length;i++)if(t<=points[i][0]){
  const [a,x]=points[i-1],[b,y]=points[i];return x+(y-x)*clamp((t-a)/(b-a));
 }
 return points.at(-1)[1];
}
function radial(x,y,cx,cy,end,start){
 const rx=Math.max(cx,1-cx)*Math.SQRT2,ry=Math.max(cy,1-cy)*Math.SQRT2;
 return start*clamp(1-Math.hypot((x-cx)/rx,(y-cy)/ry)/end);
}
function raster(color,alpha){
 const raw=Buffer.alloc((N*4+1)*N);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=y*(N*4+1)+1+x*4;raw[i]=raw[i+1]=raw[i+2]=color;
  raw[i+3]=Math.round(255*clamp(alpha((x+.5)/N,(y+.5)/N)));
 }
 return raw;
}
function materials(){
 const over=(a,b)=>a+(1-a)*b;
 return {
  deck:raster(24,(x,y)=>over(interp(y,[[0,.04],[.33,.18],[.76,.70],[1,1]]),interp(x,[[0,.28],[.7,0],[1,0]]))),
  header:raster(16,(x,y)=>over(interp(1-y,[[0,1],[.10,.77],[.34,.20],[.62,0],[1,0]]),interp(x,[[0,.4],[.70,0],[1,0]]))),
  tint:raster(255,(x,y)=>over(radial(x,y,.65,.10,.68,.32),radial(x,y,.25,.82,.72,.15)))
 };
}
function encode(raw){
 const ih=Buffer.alloc(13);ih.writeUInt32BE(N);ih.writeUInt32BE(N,4);ih[8]=8;ih[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ih),chunk("IDAT",deflateSync(raw,{level:9})),chunk("IEND",Buffer.alloc(0))]);
}
function decode(bytes){
 if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error("not PNG");
 const pieces=[];
 for(let p=8;p<bytes.length;){
  const len=bytes.readUInt32BE(p),name=bytes.toString("ascii",p+4,p+8),data=bytes.subarray(p+8,p+8+len);
  if(name==="IHDR"&&(data.readUInt32BE(0)!==N||data.readUInt32BE(4)!==N||data[8]!==8||data[9]!==6))throw Error("unexpected texture geometry");
  if(name==="IDAT")pieces.push(data);p+=12+len;
 }
 return inflateSync(Buffer.concat(pieces));
}
module.exports={materials,encode,decode};
if(require.main===module)for(const [name,raw] of Object.entries(materials())){
 const bytes=encode(raw);
 console.log(JSON.stringify({name,sha256:createHash("sha256").update(bytes).digest("hex"),base64:bytes.toString("base64")}));
}
