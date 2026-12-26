'use strict';
// A small QR Code (model 2) reader for still images: ISO/IEC 18004 versions 1-40,
// every error-correction level and mask, numeric, alphanumeric and byte data.
// It reads a grayscale buffer, has no dependencies and never touches the network.
const MAXIMUM_CODES=5;
const ECC_PER_BLOCK={
 L:[7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
 M:[10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28],
 Q:[13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
 H:[17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30]
};
const BLOCKS={
 L:[1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
 M:[1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49],
 Q:[1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68],
 H:[1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81]
};
const LEVELS=['M','L','H','Q'];
const EXP=new Uint8Array(512),LOG=new Uint8Array(256);
for(let i=0,value=1;i<255;i++){EXP[i]=EXP[i+255]=value;LOG[value]=i;value<<=1;if(value&256)value^=0x11d;}
const multiply=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;

// Reed-Solomon over GF(256): corrects `block` in place, or returns false.
function correct(block,parity){
 const syndromes=new Uint8Array(parity);let damaged=false;
 for(let i=0;i<parity;i++){let sum=0;for(const value of block)sum=multiply(sum,EXP[i])^value;syndromes[i]=sum;damaged||=sum!==0;}
 if(!damaged)return true;
 let locator=[1],previous=[1],length=0,shift=1,last=1;
 for(let n=0;n<parity;n++){
  let delta=syndromes[n];for(let i=1;i<=length;i++)delta^=multiply(locator[i]||0,syndromes[n-i]);
  if(!delta){shift++;continue;}
  const before=locator.slice(),factor=EXP[LOG[delta]+255-LOG[last]];
  for(let i=0;i<previous.length;i++)locator[i+shift]=(locator[i+shift]||0)^multiply(factor,previous[i]);
  for(let i=0;i<locator.length;i++)locator[i]||=0;
  if(2*length<=n){length=n+1-length;previous=before;last=delta;shift=1;}else shift++;
 }
 if(length*2>parity)return false;
 const evaluator=new Array(parity).fill(0);
 for(let i=0;i<parity;i++)for(let j=0;j<=length&&j<=i;j++)evaluator[i]^=multiply(syndromes[i-j],locator[j]||0);
 let found=0;
 for(let position=0;position<block.length;position++){
  const power=block.length-1-position,inverse=(255-power%255)%255;
  let value=0,derivative=0,error=0;
  for(let i=0;i<=length;i++)value^=multiply(locator[i]||0,EXP[inverse*i%255]);
  if(value)continue;
  for(let i=1;i<=length;i+=2)derivative^=multiply(locator[i]||0,EXP[inverse*(i-1)%255]);
  if(!derivative)return false;
  for(let i=0;i<parity;i++)error^=multiply(evaluator[i],EXP[inverse*i%255]);
  block[position]^=multiply(EXP[power%255],EXP[LOG[error]+255-LOG[derivative]]*(error?1:0));found++;
 }
 if(found!==length)return false;
 for(let i=0;i<parity;i++){let sum=0;for(const value of block)sum=multiply(sum,EXP[i])^value;if(sum)return false;}
 return true;
}

function alignmentPositions(version){
 if(version===1)return[];
 const count=Math.floor(version/7)+2,step=version===32?26:Math.ceil((version*4+4)/(count*2-2))*2,result=[6];
 for(let at=version*4+10;result.length<count;at-=step)result.splice(1,0,at);
 return result;
}
const reserved=new Map();
function functionModules(version){
 if(reserved.has(version))return reserved.get(version);
 const size=version*4+17,used=new Uint8Array(size*size),fill=(x,y,w,h)=>{for(let row=y;row<y+h;row++)for(let column=x;column<x+w;column++)used[row*size+column]=1;};
 fill(0,0,9,9);fill(size-8,0,8,9);fill(0,size-8,9,8);fill(6,0,1,size);fill(0,6,size,1);
 const centers=alignmentPositions(version),last=centers.length-1;
 centers.forEach((y,row)=>centers.forEach((x,column)=>{if(!(row===0&&column===0||row===0&&column===last||row===last&&column===0))fill(x-2,y-2,5,5);}));
 if(version>=7){fill(size-11,0,3,6);fill(0,size-11,6,3);}
 reserved.set(version,used);return used;
}
const MASKS=[(x,y)=>(x+y)%2===0,(_x,y)=>y%2===0,x=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
const FORMATS=Array.from({length:32},(_,data)=>{let rest=data;for(let i=0;i<10;i++)rest=rest<<1^(rest>>>9)*0x537;return(data<<10|rest)^0x5412;});
const bits=value=>{let count=0;for(;value;value&=value-1)count++;return count;};
function format(at,size){
 let first=0,second=0;
 for(let i=0;i<=5;i++)first|=at(8,i)<<i;first|=at(8,7)<<6|at(8,8)<<7|at(7,8)<<8;for(let i=9;i<15;i++)first|=at(14-i,8)<<i;
 for(let i=0;i<8;i++)second|=at(size-1-i,8)<<i;for(let i=8;i<15;i++)second|=at(8,size-15+i)<<i;
 let best=null,distance=4;
 FORMATS.forEach((value,data)=>{const error=Math.min(bits(value^first),bits(value^second));if(error<distance){distance=error;best={level:LEVELS[data>>>3],mask:MASKS[data&7]};}});
 return best;
}

/** Text of a sampled module matrix (`at(x,y)` is 1 for dark), or null. */
function decodeMatrix(at,size){
 const version=(size-17)/4;if(!Number.isInteger(version)||version<1||version>40)return null;
 const info=format(at,size);if(!info)return null;
 const used=functionModules(version),codewords=[];let current=0,filled=0;
 for(let right=size-1;right>=1;right-=2){
  if(right===6)right=5;
  for(let step=0;step<size;step++)for(let side=0;side<2;side++){
   const x=right-side,y=(right+1&2)===0?size-1-step:step;if(used[y*size+x])continue;
   current=current<<1|(at(x,y)^(info.mask(x,y)?1:0));if(++filled===8){codewords.push(current);current=filled=0;}
  }
 }
 const parity=ECC_PER_BLOCK[info.level][version-1],count=BLOCKS[info.level][version-1],total=codewords.length,short=Math.floor(total/count),shortBlocks=count-total%count,shortData=short-parity;
 if(shortData<1)return null;
 const blocks=Array.from({length:count},()=>[]);let index=0;
 for(let i=0;i<=shortData;i++)for(let j=0;j<count;j++)if(i<shortData||j>=shortBlocks)blocks[j].push(codewords[index++]);
 for(let i=0;i<parity;i++)for(let j=0;j<count;j++)blocks[j].push(codewords[index++]);
 const data=[];
 for(const block of blocks){if(!correct(block,parity))return null;data.push(...block.slice(0,block.length-parity));}
 return segments(Uint8Array.from(data),version);
}
const ALPHANUMERIC='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
function segments(data,version){
 let position=0;const length=data.length*8,size=version<10?0:version<27?1:2,bytes=[];
 const read=count=>{let value=0;if(position+count>length)throw new RangeError();for(let i=0;i<count;i++,position++)value=value<<1|data[position>>>3]>>>7-(position&7)&1;return value;};
 const push=text=>bytes.push(...Buffer.from(text,'latin1'));
 try{
  while(length-position>=4){
   const mode=read(4);if(mode===0)break;
   if(mode===1){let count=read([10,12,14][size]);for(;count>=3;count-=3)push(String(read(10)).padStart(3,'0'));if(count===2)push(String(read(7)).padStart(2,'0'));else if(count===1)push(String(read(4)));}
   else if(mode===2){let count=read([9,11,13][size]);for(;count>=2;count-=2){const pair=read(11);if(pair>=2025)return null;push(ALPHANUMERIC[Math.floor(pair/45)]+ALPHANUMERIC[pair%45]);}if(count){const one=read(6);if(one>=45)return null;push(ALPHANUMERIC[one]);}}
   else if(mode===4){let count=read([8,16,16][size]);while(count--)bytes.push(read(8));}
   else if(mode===7){const first=read(8);if(first&128)read(first&64?16:8);}
   else return null; // Kanji, structured append and FNC1 codes do not carry one web address.
  }
 }catch{return null;}
 const buffer=Buffer.from(bytes);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(buffer);}catch{return buffer.toString('latin1');}
}

// Dark modules are darker than their neighborhood; `window` has to be wider than a finder pattern.
function binarize({data,width,height},window,inverted){
 const stride=width+1,sums=new Float64Array(stride*(height+1));
 for(let y=0;y<height;y++){let row=0;for(let x=0;x<width;x++){row+=data[y*width+x];sums[(y+1)*stride+x+1]=sums[y*stride+x+1]+row;}}
 const dark=new Uint8Array(width*height),half=window>>1;
 for(let y=0;y<height;y++){const top=Math.max(0,y-half),bottom=Math.min(height,y+half+1);for(let x=0;x<width;x++){
  const left=Math.max(0,x-half),right=Math.min(width,x+half+1);
  const mean=(sums[bottom*stride+right]-sums[top*stride+right]-sums[bottom*stride+left]+sums[top*stride+left])/((bottom-top)*(right-left)),value=data[y*width+x];
  dark[y*width+x]=(inverted?value>mean+8:value<mean-8)?1:0;
 }}
 return{dark,width,height};
}
const near=(runs,unit,tolerance)=>Math.abs(runs[0]-unit)<unit*tolerance&&Math.abs(runs[1]-unit)<unit*tolerance&&Math.abs(runs[2]-3*unit)<3*unit*tolerance&&Math.abs(runs[3]-unit)<unit*tolerance&&Math.abs(runs[4]-unit)<unit*tolerance;
// The 1:1:3:1:1 profile through a point; returns its center and module size.
function profile({dark,width,height},x,y,dx,dy,limit){
 const get=distance=>{const px=x+dx*distance,py=y+dy*distance;return px<0||py<0||px>=width||py>=height?-1:dark[py*width+px];};
 if(get(0)!==1)return null;
 const reach=direction=>{const ends=[];let distance=0;for(const color of [1,0,1]){while(get(distance*direction)===color){distance++;if(distance>limit)return null;}ends.push(distance);}return ends;};
 const back=reach(-1),forward=reach(1);if(!back||!forward)return null;
 const runs=[back[2]-back[1],back[1]-back[0],back[0]+forward[0]-1,forward[1]-forward[0],forward[2]-forward[1]],total=runs.reduce((a,b)=>a+b);
 return runs.every(Boolean)&&near(runs,total/7,.6)?{center:(forward[0]-back[0])/2,unit:total/7}:null;
}
function finders(image){
 const {dark,width,height}=image,found=[];
 for(let y=0;y<height;y++){
  const runs=[0,0,0,0,0];let color=0,run=0;
  for(let x=0;x<=width;x++){
   const value=x<width?dark[y*width+x]:-1;if(value===color){run++;continue;}
   runs.shift();runs.push(run);
   if(color===1&&runs.every(Boolean)){
    const total=runs[0]+runs[1]+runs[2]+runs[3]+runs[4],unit=total/7;
    if(total>=7&&near(runs,unit,.6)){
     const cx=Math.round(x-runs[4]-runs[3]-runs[2]/2-.5),vertical=profile(image,cx,y,0,1,Math.ceil(unit*8));
     if(vertical&&vertical.unit<unit*2&&unit<vertical.unit*2){
      const cy=Math.round(y+vertical.center),horizontal=profile(image,cx,cy,1,0,Math.ceil(unit*8));
      if(horizontal){
       const px=cx+horizontal.center,py=y+vertical.center,size=(horizontal.unit+vertical.unit)/2;
       const known=found.find(value=>Math.hypot(value.x-px,value.y-py)<Math.max(value.unit,size)*2);
       if(known){const n=known.count++;known.x=(known.x*n+px)/(n+1);known.y=(known.y*n+py)/(n+1);known.unit=(known.unit*n+size)/(n+1);}
       else found.push({x:px,y:py,unit:size,count:1});
      }
     }
    }
   }
   color=value;run=1;
  }
 }
 return found.sort((a,b)=>b.count-a.count).slice(0,24);
}
// Maps the unit square's corners to four points; then module coordinates are divided out.
function perspective(from,to){
 const rows=[];
 from.forEach(([x,y],i)=>{const [u,v]=to[i];rows.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);});
 for(let column=0;column<8;column++){
  let pivot=column;for(let row=column+1;row<8;row++)if(Math.abs(rows[row][column])>Math.abs(rows[pivot][column]))pivot=row;
  if(Math.abs(rows[pivot][column])<1e-9)return null;[rows[column],rows[pivot]]=[rows[pivot],rows[column]];
  for(let row=0;row<8;row++)if(row!==column){const factor=rows[row][column]/rows[column][column];if(factor)for(let i=column;i<9;i++)rows[row][i]-=factor*rows[column][i];}
 }
 const h=rows.map((row,i)=>row[8]/row[i]);
 return(x,y)=>{const w=h[6]*x+h[7]*y+1;return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w];};
}
function sample({dark,width,height},map,size){
 const modules=new Uint8Array(size*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const [px,py]=map(x+.5,y+.5),column=Math.floor(px),row=Math.floor(py);if(!(column>=0&&row>=0&&column<width&&row<height))return null;modules[y*size+x]=dark[row*width+column];}
 return modules;
}
function timing(modules,size){let good=0;for(let i=8;i<size-8;i++){const wanted=i%2?0:1;good+=(modules[6*size+i]===wanted)+(modules[i*size+6]===wanted);}return good/(2*(size-16));}
// The bottom-right alignment pattern, searched around where a flat code would have it.
function alignment(image,map,size){
 const center=size-6.5,point=(x,y)=>{const [px,py]=map(x,y),column=Math.floor(px),row=Math.floor(py);return column>=0&&row>=0&&column<image.width&&row<image.height?image.dark[row*image.width+column]:-1;};
 let best=null,score=21,ties=0;const reach=Math.min(8,3+size/20);
 for(let dy=-reach;dy<=reach;dy+=.25)for(let dx=-reach;dx<=reach;dx+=.25){
  let good=0;for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)good+=point(center+dx+x,center+dy+y)===(Math.max(Math.abs(x),Math.abs(y))===1?0:1);
  if(good>score){score=good;best=[dx,dy];ties=1;}else if(best&&good===score&&Math.hypot(dx-best[0]/1,dy-best[1]/1)<1){best=[(best[0]*ties+dx)/(ties+1),(best[1]*ties+dy)/(ties+1)];ties++;}
 }
 return best&&map(center+best[0],center+best[1]);
}
function decodeTriple(image,corner,a,b){
 // Keep the order top-left, top-right, bottom-left in image coordinates (y grows down).
 const [right,down]=(a.x-corner.x)*(b.y-corner.y)-(a.y-corner.y)*(b.x-corner.x)>0?[a,b]:[b,a];
 // A tilted finder's scan lines cross it at an angle, so its measured unit is too large by up to 1/cos 45°.
 const across=Math.hypot(right.x-corner.x,right.y-corner.y),along=Math.hypot(down.x-corner.x,down.y-corner.y),angle=Math.atan2(right.y-corner.y,right.x-corner.x);
 const tilt=Math.max(Math.abs(Math.cos(angle)),Math.abs(Math.sin(angle))),unit=(corner.unit+right.unit+down.unit)/3*tilt,estimate=((across+along)/2/unit+7-17)/4;
 const versions=[0,1,-1,2,-2,3,-3].map(offset=>Math.round(estimate)+offset).filter(version=>version>=1&&version<=40);
 const candidates=[];
 for(const version of versions){
  const size=version*4+17,corners=[[3.5,3.5],[size-3.5,3.5],[3.5,size-3.5]],points=[corner,right,down].map(value=>[value.x+.5,value.y+.5]);
  const flat=[points[1][0]+points[2][0]-points[0][0],points[1][1]+points[2][1]-points[0][1]];
  const map=perspective([...corners,[size-3.5,size-3.5]],[...points,flat]);if(!map)continue;
  const plain=sample(image,map,size);
  const anchor=version>1?alignment(image,map,size):null,bent=anchor&&perspective([...corners,[size-6.5,size-6.5]],[...points,anchor]);
  const exact=bent&&sample(image,bent,size);
  for(const modules of [exact,plain])if(modules){const quality=timing(modules,size);if(quality>.75)candidates.push({modules,size,quality});}
 }
 candidates.sort((x,y)=>y.quality-x.quality);
 for(const {modules,size} of candidates){const text=decodeMatrix((x,y)=>modules[y*size+x],size);if(text)return text;}
 return null;
}
function scan(image,results){
 const points=finders(image),used=new Set();
 const triples=[];
 for(let i=0;i<points.length;i++)for(let j=0;j<points.length;j++)for(let k=j+1;k<points.length;k++){
  if(i===j||i===k)continue;const [corner,a,b]=[points[i],points[j],points[k]],units=[corner.unit,a.unit,b.unit];
  if(Math.max(...units)>Math.min(...units)*1.8)continue;
  const ax=a.x-corner.x,ay=a.y-corner.y,bx=b.x-corner.x,by=b.y-corner.y,la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);
  if(Math.min(la,lb)<corner.unit*10||Math.max(la,lb)>Math.min(la,lb)*1.6)continue;
  const cosine=Math.abs(ax*bx+ay*by)/(la*lb);if(cosine>.45)continue;
  triples.push({corner,a,b,cost:cosine+Math.abs(la-lb)/Math.max(la,lb)+Math.max(...units)/Math.min(...units)-1});
 }
 triples.sort((x,y)=>x.cost-y.cost);
 for(const {corner,a,b} of triples.slice(0,60)){
  if(results.length>=MAXIMUM_CODES)return;if([corner,a,b].some(point=>used.has(point)))continue;
  const text=decodeTriple(image,corner,a,b);if(!text)continue;
  used.add(corner);used.add(a);used.add(b);if(!results.some(value=>value.text===text))results.push({text,x:corner.x,y:corner.y});
 }
}
/** Texts of the QR codes in a grayscale image, top to bottom and then left to right. */
function decodeQR(image){
 const {data,width,height}=image;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<21||height<21||width*height>16_000_000||data?.length!==width*height)return[];
 const results=[],side=Math.max(width,height);
 for(const window of [Math.max(31,side>>1),Math.max(31,side>>3),Math.max(25,side>>5)])for(const inverted of [false,true]){scan(binarize(image,window,inverted),results);if(results.length)break;}
 return results.sort((a,b)=>Math.abs(a.y-b.y)>height*.02?a.y-b.y:a.x-b.x).map(value=>value.text);
}
module.exports={decodeQR,decodeMatrix};
