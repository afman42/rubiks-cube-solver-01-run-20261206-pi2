// The optional oracle path is outside this repository; it is used only for tests.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import * as own from './model.mjs';
const kit=process.argv[2];
if(!kit) throw Error('Usage: node verify.mjs KIT [OUTPUT]');
const {Cube}=await import(pathToFileURL(join(kit,'program/generator/subject/cube.mjs')));
const {points}=await import(pathToFileURL(join(kit,'program/scorer/checker/check.mjs')));
for(let m=0;m<18;m++) {
  const c=own.apply(own.identity(),[m]);
  assert.equal(own.encode(c),new Cube().turn(m).toFacelets());
  assert.equal(own.encode(own.apply(c,own.invertMoves([m]))),own.solved);
  assert.equal(own.encode(own.apply(own.identity(),[m,m,m,m])),own.solved);
}
let seed=0x5f138297;
function random(n) {seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n;}
for(let t=0;t<100;t++) {
  const seq=Array.from({length:30},()=>random(18));
  const c=own.apply(own.identity(),seq);
  assert.equal(own.encode(c),new Cube().apply(seq).toFacelets());
  assert.equal(own.encode(own.decode(own.encode(c))),own.encode(c));
  assert.equal(own.encode(own.multiply(c,own.inverse(c))),own.solved);
  assert.equal(own.encode(own.apply(c,own.invertMoves(seq))),own.solved);
  assert.equal(own.encode(own.apply(own.identity(),own.cleanup(seq))),own.encode(c));
  for(const view of own.views) {
    const changed=view.transform(c);
    for(let m=0;m<18;m++) {
      assert.equal(own.encode(own.apply(changed,[m])),own.encode(view.transform(own.apply(c,[view.back[m]]))));
    }
  }
}
console.log('Model: all 18 moves, 100 seeded sequences, inverse, cleanup, and rotation conjugacy PASS');
for(const id of readdirSync(join(kit,'practice/input')).sort()) {
  const s=readFileSync(join(kit,'practice/input',id,'cube.txt'),'utf8').trim();
  assert.equal(own.encode(own.decode(s)),s);
}
if(process.argv[3]) {
  const manifest=JSON.parse(readFileSync(join(kit,'practice/reference/manifest.json'),'utf8'));
  let sum=0;
  for(const inst of manifest.instances) {
    const r=points({'cube.txt':readFileSync(join(kit,'practice/input',inst.id,'cube.txt'),'utf8')},inst.key,
      {'solution.txt':readFileSync(join(process.argv[3],inst.id,'solution.txt'),'utf8')});
    assert(r.valid && r.points>0,JSON.stringify(r));sum+=r.points;
    console.log(inst.id,r.detail,r.points.toFixed(3));
  }
  console.log('Practice score:',(sum/manifest.instances.length).toFixed(3));
}
