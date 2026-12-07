// Coordinate transitions and exact pattern distances, built once per process.
import {moves} from './model.mjs';
export const phase2Moves=Uint8Array.of(0,1,2,4,7,9,10,11,13,16);
const pc=new Uint8Array(4096);
for(let i=1;i<4096;i++) pc[i]=pc[i>>1]+(i&1);
export function rank(a,n=8,offset=0) {
  let r=0,unused=(1<<n)-1;
  for(let i=0;i<n-1;i++) {const x=a[i]-offset;r=r*(n-i)+pc[unused&((1<<x)-1)];unused^=1<<x;}
  return r;
}
const factorial=[1];
for(let n=1;n<=12;n++) factorial[n]=factorial[n-1]*n;
function unrank(r,n) {
  const unused=Array.from({length:n},(_,i)=>i),out=new Uint8Array(n);
  for(let i=0;i<n;i++) {const k=(r/factorial[n-i-1])|0;r%=factorial[n-i-1];out[i]=unused.splice(k,1)[0];}
  return out;
}
export function twist(c) {let r=0;for(let i=6;i>=0;i--) r=r*3+c.co[i];return r;}
export function flip(c) {let r=0;for(let i=10;i>=0;i--) r=r*2+c.eo[i];return r;}
const masks=[0xf00];
for(let m=0;m<4096;m++) if(pc[m]===4&&m!==0xf00) masks.push(m);
const maskRank=new Uint16Array(4096);
masks.forEach((m,i)=>maskRank[m]=i);
export function slice(c) {let m=0;for(let i=0;i<12;i++) if(c.ep[i]>=8) m|=1<<i;return maskRank[m];}
export function slicePermutation(c) {return rank(c.ep.slice(8),4,8);}
function orientationMoves(n,radix,count,field) {
  const out=new Uint16Array(n*18),a=new Uint8Array(count),b=new Uint8Array(count);
  for(let code=0;code<n;code++) {
    let r=code,sum=0;
    for(let i=0;i<count-1;i++) {a[i]=r%radix;sum+=a[i];r=(r/radix)|0;}
    a[count-1]=(radix-sum%radix)%radix;
    for(let m=0;m<18;m++) {
      const permutation=field==='co'?moves[m].cp:moves[m].ep,delta=moves[m][field];
      for(let i=0;i<count;i++) b[i]=(a[permutation[i]]+delta[i])%radix;
      let v=0;for(let i=count-2;i>=0;i--) v=v*radix+b[i];
      out[code*18+m]=v;
    }
  }
  return out;
}
function permutationMoves(n,field,offset) {
  const out=new Uint16Array(factorial[n]*10),b=new Uint8Array(n);
  for(let code=0;code<factorial[n];code++) {
    const a=unrank(code,n);
    for(let m=0;m<10;m++) {
      const perm=moves[phase2Moves[m]][field];
      for(let i=0;i<n;i++) b[i]=a[perm[i+offset]-offset];
      out[code*10+m]=rank(b,n);
    }
  }
  return out;
}
function distances(a,b,na,nb,width) {
  const dist=new Uint8Array(na*nb);dist.fill(255);dist[0]=0;
  const queue=new Uint32Array(dist.length);let head=0,tail=1;
  while(head<tail) {
    const v=queue[head++],x=((v/nb)|0)*width,y=(v%nb)*width,d=dist[v]+1;
    for(let m=0;m<width;m++) {
      const w=a[x+m]*nb+b[y+m];
      if(dist[w]===255) {dist[w]=d;queue[tail++]=w;}
    }
  }
  if(tail!==dist.length) throw Error('Incomplete pattern database '+tail+'/'+dist.length);
  return dist;
}
export function buildTables() {
  const tm=orientationMoves(2187,3,8,'co'),fm=orientationMoves(2048,2,12,'eo');
  const sm=new Uint16Array(495*18);
  for(let i=0;i<495;i++) for(let m=0;m<18;m++) {
    let mask=0;
    for(let p=0;p<12;p++) if(masks[i]&(1<<moves[m].ep[p])) mask|=1<<p;
    sm[i*18+m]=maskRank[mask];
  }
  const cm=permutationMoves(8,'cp',0),em=permutationMoves(8,'ep',0),pm=permutationMoves(4,'ep',8);
  return {tm,fm,sm,cm,em,pm,
    ts:distances(tm,sm,2187,495,18),fs:distances(fm,sm,2048,495,18),
    cs:distances(cm,pm,40320,24,10),es:distances(em,pm,40320,24,10)};
}
