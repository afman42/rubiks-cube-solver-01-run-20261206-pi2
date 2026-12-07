// Original geometric cube model. Every move is derived from sticker rotations.
export const faces = 'URFDLB';
export const solved = [...faces].map(f => f.repeat(9)).join('');
const normals = [[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
const rights = [[1,0,0],[0,0,-1],[1,0,0],[1,0,0],[0,0,1],[-1,0,0]];
const downs = [[0,0,1],[0,-1,0],[0,-1,0],[0,0,-1],[0,-1,0],[0,-1,0]];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const stickers = [];
const lookup = new Map();
for (let f=0; f<6; f++) for (let r=0; r<3; r++) for (let c=0; c<3; c++) {
  const p=normals[f].map((v,k)=>v+(c-1)*rights[f][k]+(r-1)*downs[f][k]);
  const n=normals[f];
  lookup.set(p.join(',')+'/'+n.join(','),stickers.length);
  stickers.push({p,n});
}
// Position labels define the coordinate convention, not move permutations.
const cornerNames=['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const edgeNames=['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
function indices(names) {
  return names.map(name=>{
    const ns=[...name].map(f=>normals[faces.indexOf(f)]);
    const p=[0,1,2].map(k=>ns.reduce((s,n)=>s+n[k],0));
    return ns.map(n=>lookup.get(p.join(',')+'/'+n.join(',')));
  });
}
const cornerIndices=indices(cornerNames), edgeIndices=indices(edgeNames);
export function identity() {
  return {cp:Uint8Array.from({length:8},(_,i)=>i), co:new Uint8Array(8),
    ep:Uint8Array.from({length:12},(_,i)=>i), eo:new Uint8Array(12)};
}
export function encode(c) {
  const s=[...solved];
  for(let p=0;p<8;p++) for(let k=0;k<3;k++) s[cornerIndices[p][(k+c.co[p])%3]]=cornerNames[c.cp[p]][k];
  for(let p=0;p<12;p++) for(let k=0;k<2;k++) s[edgeIndices[p][(k+c.eo[p])%2]]=edgeNames[c.ep[p]][k];
  return s.join('');
}
export function decode(s) {
  s=s.trim();
  if(!/^[URFDLB]{54}$/.test(s) || [...faces].some((f,i)=>s[i*9+4]!==f)) throw Error('Invalid facelets');
  const c=identity();
  for(let p=0;p<8;p++) {
    const colors=cornerIndices[p].map(i=>s[i]);
    const o=colors.findIndex(f=>f==='U'||f==='D');
    const name=[0,1,2].map(k=>colors[(k+o)%3]).join('');
    const piece=cornerNames.indexOf(name);
    if(o<0||piece<0) throw Error('Invalid corner');
    c.cp[p]=piece; c.co[p]=o;
  }
  for(let p=0;p<12;p++) {
    const name=edgeIndices[p].map(i=>s[i]).join('');
    let piece=edgeNames.indexOf(name),o=0;
    if(piece<0) {piece=edgeNames.indexOf([...name].reverse().join(''));o=1;}
    if(piece<0) throw Error('Invalid edge');
    c.ep[p]=piece;c.eo[p]=o;
  }
  const parity=a=>a.reduce((s,x,i)=>s+a.slice(i+1).filter(y=>y<x).length,0)%2;
  if(new Set(c.cp).size!==8||new Set(c.ep).size!==12||c.co.reduce((a,b)=>a+b,0)%3||c.eo.reduce((a,b)=>a+b,0)%2||parity(c.cp)!==parity(c.ep)||encode(c)!==s) throw Error('Unreachable cube');
  return c;
}
function clockwise(v,n) {
  const nv=cross(n,v), d=dot(n,v);
  return v.map((_,k)=>n[k]*d-nv[k]);
}
export const faceletMoves=[];
export const moves=[];
for(let f=0;f<6;f++) {
  const axis=normals[f];
  const q=stickers.map(({p,n},i)=>{
    if(dot(p,axis)!==1) return i;
    return lookup.get(clockwise(p,axis).join(',')+'/'+clockwise(n,axis).join(','));
  });
  let permutation=stickers.map((_,i)=>i);
  for(let power=0;power<3;power++) {
    permutation=permutation.map(i=>q[i]);
    faceletMoves.push(permutation);
    const text=[...solved];
    for(let i=0;i<54;i++) text[permutation[i]]=solved[i];
    moves.push(decode(text.join('')));
  }
}
export function multiply(a,b,out=identity()) {
  for(let i=0;i<8;i++) {const j=b.cp[i];out.cp[i]=a.cp[j];out.co[i]=(a.co[j]+b.co[i])%3;}
  for(let i=0;i<12;i++) {const j=b.ep[i];out.ep[i]=a.ep[j];out.eo[i]=a.eo[j]^b.eo[i];}
  return out;
}
export function apply(c, sequence) {
  for(const m of sequence) c=multiply(c,moves[m]);
  return c;
}
export function inverse(c) {
  const r=identity();
  for(let i=0;i<8;i++) {r.cp[c.cp[i]]=i;r.co[c.cp[i]]=(3-c.co[i])%3;}
  for(let i=0;i<12;i++) {r.ep[c.ep[i]]=i;r.eo[c.ep[i]]=c.eo[i];}
  return r;
}
export const invertMoves = sequence=>sequence.slice().reverse().map(m=>3*((m/3)|0)+2-m%3);
export const moveText = sequence=>sequence.map(m=>faces[(m/3)|0]+['','2',"'"][m%3]).join(' ');
export function parseMoves(text) {
  if(!text.trim()) return [];
  return text.trim().split(/\s+/).map(s=>{
    if(!/^[URFDLB](2|')?$/.test(s)) throw Error('Invalid move '+s);
    return faces.indexOf(s[0])*3+(s[1]==='2'?1:s[1]==="'"?2:0);
  });
}
export function cleanup(sequence) {
  const stack=[];
  for(const m of sequence) {
    if(stack.length && ((stack.at(-1)/3)|0)===((m/3)|0)) {
      const prev=stack.pop(),p=(prev%3+m%3+2)%4;
      if(p) stack.push(3*((m/3)|0)+p-1);
    } else stack.push(m);
  }
  return stack;
}
// Three proper rotations choose different phase-one axes; colors rotate with stickers.
const rotations=[v=>v, v=>[v[1],v[2],v[0]], v=>[v[2],v[0],v[1]]];
export const views=rotations.map(rotate=>{
  const faceMap=normals.map(n=>normals.findIndex(m=>dot(rotate(n),m)===1));
  const permutation=stickers.map(({p,n})=>lookup.get(rotate(p).join(',')+'/'+rotate(n).join(',')));
  const back=new Array(18);
  for(let f=0;f<6;f++) for(let p=0;p<3;p++) back[faceMap[f]*3+p]=f*3+p;
  return {back,transform(c){
    const s=encode(c), t=new Array(54);
    for(let i=0;i<54;i++) t[permutation[i]]=faces[faceMap[faces.indexOf(s[i])]];
    return decode(t.join(''));
  }};
});
