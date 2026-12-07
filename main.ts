import {readdirSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {decode,moveText} from './model.mjs';
import {buildTables} from './tables.mjs';
import {solve,WorkBudget} from './solver.mjs';

const input=process.env.MAKEFUN_INPUT_DIR||'/input';
const output=process.env.MAKEFUN_OUTPUT_DIR||'/output';
const profile=process.env.CUBE_PROFILE==='1';
const started=performance.now();
const ids=readdirSync(input,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name).sort();
const cubes=ids.map(id=>decode(readFileSync(join(input,id,'cube.txt'),'utf8')));
const tables=buildTables();
if(profile) console.error(JSON.stringify({tables_ms:Math.round(performance.now()-started),rss:process.memoryUsage().rss}));
const budget=new WorkBudget(150000000);
const solutions=[];
function save(i,solution) {
  mkdirSync(join(output,ids[i]),{recursive:true});
  writeFileSync(join(output,ids[i],'solution.txt'),moveText(solution)+'\n');
}
// Solve every input before spending the shared remainder on shorter answers.
for(let i=0;i<ids.length;i++) {
  const before=performance.now(),work=budget.used;
  const solution=solve(cubes[i],tables,budget,{improveQuota:0});
  solutions.push(solution);save(i,solution);
  if(profile) console.error(JSON.stringify({id:ids[i],stage:'initial',moves:solution.length,search_ms:Math.round(performance.now()-before),work:budget.used-work}));
}
for(let i=0;i<ids.length;i++) {
  const before=performance.now(),work=budget.used;
  const quota=Math.floor(Math.min(15000000,(budget.limit-budget.used)/(ids.length-i))/6);
  const solution=solve(cubes[i],tables,budget,{incumbent:solutions[i],improveQuota:quota});
  save(i,solution);
  if(profile) console.error(JSON.stringify({id:ids[i],stage:'improve',moves:solution.length,search_ms:Math.round(performance.now()-before),work:budget.used-work}));
}
if(profile) console.error(JSON.stringify({total_ms:Math.round(performance.now()-started),work:budget.used,rss:process.memoryUsage().rss}));
