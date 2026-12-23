const {deflateSync,inflateSync}=require("node:zlib");
const {createHash}=require("node:crypto");
const SIDE=128,COUNT=256,RATIO=2.15;
const clamp=x=>Math.max(0,Math.min(1,x));
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function chunk(name,bytes){const type=Buffer.from(name),l=Buffer.alloc(4),c=Buffer.alloc(4);l.writeUInt32BE(bytes.length);let crc=0xffffffff;for(const v of Buffer.concat([type,bytes]))crc=crcTable[(crc^v)&255]^(crc>>>8);c.writeUInt32BE((crc^0xffffffff)>>>0);return Buffer.concat([l,type,bytes,c]);}
function source(){
 const out=[],vx=Math.sin(155*Math.PI/180),vy=-Math.cos(155*Math.PI/180),length=RATIO*vx+vy;
 const radial=(x,y,cx,cy,end,start)=>start*clamp(1-Math.hypot((x-cx)/(Math.max(cx,1-cx)*Math.SQRT2),(y-cy)/(Math.max(cy,1-cy)*Math.SQRT2))/end);
 for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
  const px=(x+.5)/SIDE,py=(y+.5)/SIDE,a=radial(px,py,.65,.10,.68,.32),b=radial(px,py,.25,.82,.72,.15),alpha=a+(1-a)*b;
  const g=31+(16-31)*clamp(((px-.5)*RATIO*vx+(py-.5)*vy+length/2)/length/.92);
  const low=g*(1-alpha),high=low+255*alpha;
  out.push([low,high]);
 }
 return out;
}
function stats(group,points){let lo=[0,0],hi=[-Infinity,-Infinity],min=[Infinity,Infinity],sumsq=0;
 for(const i of group){const p=points[i];for(let j=0;j<2;j++){lo[j]+=p[j];hi[j]=Math.max(hi[j],p[j]);min[j]=Math.min(min[j],p[j])}}
 const center=lo.map(x=>x/group.length);for(const i of group){const p=points[i];sumsq+=(p[0]-center[0])**2+(p[1]-center[1])**2}
 return {group,center,sumsq,axis:hi[0]-min[0]>hi[1]-min[1]?0:1};
}
function make(){
 const points=source(),groups=[stats(points.map((_,i)=>i),points)];
 while(groups.length<COUNT){
  let best=-1;for(let i=0;i<groups.length;i++)if(groups[i].group.length>1&&(best<0||groups[i].sumsq>groups[best].sumsq))best=i;
  if(best<0)throw Error("cannot split");const {group,axis}=groups.splice(best,1)[0];group.sort((a,b)=>points[a][axis]-points[b][axis]||a-b);
  const mid=group.length>>1;groups.push(stats(group.slice(0,mid),points),stats(group.slice(mid),points));
 }
 let centers=groups.map(g=>g.center);
 const labels=new Uint8Array(points.length);
 for(let step=0;step<=12;step++){
  const sums=Array.from({length:COUNT},()=>[0,0,0]);
  for(let i=0;i<points.length;i++){
   const p=points[i];let best=0,distance=Infinity;
   for(let j=0;j<COUNT;j++){const q=centers[j],d=(p[0]-q[0])**2+(p[1]-q[1])**2;if(d<distance){distance=d;best=j}}
   labels[i]=best;sums[best][0]+=p[0];sums[best][1]+=p[1];sums[best][2]++;
  }
  if(step<12)centers=centers.map((old,j)=>sums[j][2]?[sums[j][0]/sums[j][2],sums[j][1]/sums[j][2]]:old);
 }
 const book=Buffer.alloc(COUNT*4);
 for(let i=0;i<COUNT;i++){book.writeUInt16BE(Math.round(centers[i][0]*256),i*4);book.writeUInt16BE(Math.round(centers[i][1]*256),i*4+2)}
 const raw=Buffer.alloc((SIDE+1)*SIDE);for(let y=0;y<SIDE;y++)Buffer.from(labels.subarray(y*SIDE,(y+1)*SIDE)).copy(raw,y*(SIDE+1)+1);
 const ih=Buffer.alloc(13);ih.writeUInt32BE(SIDE);ih.writeUInt32BE(SIDE,4);ih[8]=8;ih[9]=3;
 const prefix=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ih)]);
 const suffix=Buffer.concat([chunk("IDAT",deflateSync(raw,{level:9})),chunk("IEND",Buffer.alloc(0))]);
 let max=0,sum=0,over=0,n=0;
 for(let i=0;i<points.length;i++){
  const [b,w]=points[i],j=labels[i]*4,B=book.readUInt16BE(j)/256,W=book.readUInt16BE(j+2)/256;
  for(let k=0;k<256;k++){const d=Math.abs(Math.round(b+(w-b)*k/255)-Math.round(B+(W-B)*k/255));max=Math.max(max,d);sum+=d;if(d>3)over++;n++;}
 }
 return {prefix:prefix.toString("base64"),suffix:suffix.toString("base64"),book:book.toString("base64"),metrics:{max,mean:sum/n,pctOver3:100*over/n,bytes:prefix.length+780+suffix.length}};
}
if(require.main===module){const result=make();console.log(JSON.stringify(result))}
module.exports={make,source,SIDE,COUNT};
