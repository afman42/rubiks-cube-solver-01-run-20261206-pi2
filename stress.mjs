// Independent seeded inputs and checker-backed stress tests. No oracle in solver.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {identity,apply,encode,decode,solved,moveText,parseMoves} from './model.mjs';
import {buildTables,twist,flip,slice,rank,slicePermutation,phase2Moves} from './tables.mjs';
import {solve,WorkBudget} from './solver.mjs';
const kit=process.argv[2],dest=process.argv[3];
if(!kit||!dest) throw Error('Usage: node stress.mjs KIT SCRATCH [OUTPUT_TO_CHECK]');
const {points}=await import(pathToFileURL(join(kit,'program/scorer/checker/check.mjs')));
if(process.argv[4]) {
  const out=process.argv[4];
  const ids=readdirSync(dest).sort();
  for(const id of ids) {
    const text=readFileSync(join(dest,id,'cube.txt'),'utf8');
    const answer=readFileSync(join(out,id,'solution.txt'),'utf8');
    const r=points({'cube.txt':text},{L:18,par:16},{'solution.txt':answer});
    assert(r.valid&&r.points>0,JSON.stringify({id,...r}));
    const length=parseMoves(answer).length;
    if(text.trim()===solved) assert.equal(length,0);
    for(let m=0;m<18;m++) if(text.trim()===encode(apply(identity(),[m]))) assert.equal(length,1);
  }
  console.log('Checker PASS:',ids.length,'entrypoint outputs');
  process.exit(0);
}
let seed=0x7629fa03;
function random(n) {seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n;}
function scramble(n,subgroup=false) {
  const a=[];let last=-1;
  for(let i=0;i<n;i++) {
    let m;
    do {m=subgroup?phase2Moves[random(10)]:random(18);} while(((m/3)|0)===last);
    last=(m/3)|0;a.push(m);
  }
  return apply(identity(),a);
}
function shuffle(a) {for(let i=a.length-1;i>0;i--) {const j=random(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
function parity(a) {let n=0;for(let i=0;i<a.length;i++) for(let j=i+1;j<a.length;j++) if(a[i]>a[j]) n^=1;return n;}
function uniform() {
  const c=identity();shuffle(c.cp);shuffle(c.ep);
  if(parity(c.cp)!==parity(c.ep)) [c.ep[0],c.ep[1]]=[c.ep[1],c.ep[0]];
  let sum=0;for(let i=0;i<7;i++) {c.co[i]=random(3);sum+=c.co[i];}c.co[7]=(3-sum%3)%3;
  sum=0;for(let i=0;i<11;i++) {c.eo[i]=random(2);sum^=c.eo[i];}c.eo[11]=sum;
  return c;
}
const cases=[{name:'solved',c:identity()}];
for(let m=0;m<18;m++) cases.push({name:'one-'+m,c:apply(identity(),[m])});
for(let i=0;i<60;i++) cases.push({name:'short-'+i,c:scramble(16+random(3))});
for(let i=0;i<20;i++) cases.push({name:'long-'+i,c:scramble(25+random(16))});
for(let i=0;i<50;i++) cases.push({name:'uniform-'+i,c:uniform()});
for(let i=0;i<10;i++) cases.push({name:'subgroup-'+i,c:scramble(30,true)});
const superflip=identity();superflip.eo.fill(1);cases.push({name:'superflip',c:superflip});
for(const seq of ['U2 D2 R2 L2 F2 B2',"F2 B2 U D' R2 L2 U D'",'R U R\' U\' R U R\' U\' R U R\' U\'']) cases.push({name:'pattern',c:apply(identity(),parseMoves(seq))});
for(let i=0;i<cases.length;i++) {
  const dir=join(dest,'all',String(i).padStart(3,'0'));
  mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'cube.txt'),encode(cases[i].c)+'\n');
}
// Three complete ten-cube entrypoint fixtures, separate from the bulk stress input.
const batches=[cases.slice(19,29),cases.slice(79,89),cases.slice(99,109)];
for(let b=0;b<batches.length;b++) for(let i=0;i<10;i++) {
  const dir=join(dest,'batch'+b,String(i).padStart(3,'0'));
  mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'cube.txt'),encode(batches[b][i].c)+'\n');
}
const started=performance.now(),tables=buildTables();
console.log('Tables:',Math.round(performance.now()-started),'ms');
for(const [key,n] of [['ts',2187*495],['fs',2048*495],['cs',40320*24],['es',40320*24]]) {
  assert.equal(tables[key].length,n);assert(!tables[key].includes(255));assert.equal(tables[key][0],0);
}
// Transition tables must agree with full cubie replay, not just their own inverses.
for(let i=0;i<100;i++) {
  const c=scramble(25),t=twist(c),f=flip(c),s=slice(c);
  for(let m=0;m<18;m++) {
    const d=apply(c,[m]);
    assert.equal(tables.tm[t*18+m],twist(d));assert.equal(tables.fm[f*18+m],flip(d));assert.equal(tables.sm[s*18+m],slice(d));
  }
  const a=scramble(30,true),cp=rank(a.cp),ep=rank(a.ep),p=slicePermutation(a);
  for(let j=0;j<10;j++) {
    const d=apply(a,[phase2Moves[j]]);
    assert.equal(tables.cm[cp*10+j],rank(d.cp));assert.equal(tables.em[ep*10+j],rank(d.ep));assert.equal(tables.pm[p*10+j],slicePermutation(d));
  }
}
let total=0,max=0,maxName='',maxLength=0;
for(let i=0;i<cases.length;i++) {
  const {name,c}=cases[i],budget=new WorkBudget(18000000);
  const result=solve(decode(encode(c)),tables,budget,{improveQuota:0});
  const answer=moveText(result)+'\n';
  assert.equal(encode(apply(c,result)),solved);
  const r=points({'cube.txt':encode(c)},{L:18,par:16},{'solution.txt':answer});
  assert(r.valid&&r.points>0,JSON.stringify({name,...r}));
  if(i===0) assert.equal(result.length,0);if(i>0&&i<=18) assert.equal(result.length,1);
  total+=budget.used;maxLength=Math.max(maxLength,result.length);
  if(budget.used>max) {max=budget.used;maxName=name;}
  writeFileSync(join(dest,'all',String(i).padStart(3,'0'),'expected.txt'),answer);
  if(i%25===24) console.log('Checked',i+1,'/',cases.length,'cubes');
}
console.log(JSON.stringify({cases:cases.length,work:total,max_work:max,hardest:maxName,max_moves:maxLength,elapsed_ms:Math.round(performance.now()-started)}));
// Reachability guards: flipping just one edge or twisting one corner is illegal.
for(const field of ['eo','co']) {const c=identity();c[field][0]=1;assert.throws(()=>decode(encode(c)));}
console.log('Stress and invalid-input checks PASS');
