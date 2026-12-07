import {identity,multiply,moves,apply,inverse,invertMoves,views,cleanup,encode,solved} from './model.mjs';
import {twist,flip,slice,rank,slicePermutation,phase2Moves} from './tables.mjs';

const allowed=Array.from({length:7},(_,p)=>Array.from({length:18},(_,m)=>m).filter(m=>{
  const f=(m/3)|0,last=p-1;return f!==last&&!(last>=0&&f%3===last%3&&f<last);
}));
const allowed2=Array.from({length:7},(_,p)=>Array.from({length:10},(_,m)=>m).filter(m=>allowed[p].includes(phase2Moves[m])));
const subgroupMoves=new Set(phase2Moves);

// Candidate transitions, including heuristic rejections, are the unit of work.
export class WorkBudget {
  constructor(limit) {this.used=0;this.limit=limit;}
}
class Search {
  constructor(t,c,budget,quota,best,first) {
    Object.assign(this,t);this.c=c;this.budget=budget;
    this.end=Math.min(budget.limit,budget.used+quota);this.best=best;this.first=first;
    this.path1=new Uint8Array(14);this.path2=new Uint8Array(20);
    this.stack=Array.from({length:15},()=>identity());this.stack[0]=c;
    this.answer=null;this.p1length=0;
  }
  second(a,b,p,left,last,level) {
    if(!left) return a===0&&b===0&&p===0;
    const ai=a*10,bi=b*10,pi=p*10;
    for(const m of allowed2[last+1]) {
      if(this.budget.used>=this.end) return false;
      this.budget.used++;
      const aa=this.cm[ai+m],bb=this.em[bi+m],pp=this.pm[pi+m];
      if(this.cs[aa*24+pp]>=left||this.es[bb*24+pp]>=left) continue;
      this.path2[level]=phase2Moves[m];
      if(this.second(aa,bb,pp,left-1,(phase2Moves[m]/3)|0,level+1)) return true;
    }
    return false;
  }
  leaf(last) {
    const n=this.p1length;
    if(n && subgroupMoves.has(this.path1[n-1])) return false;
    for(let k=0;k<n;k++) multiply(this.stack[k],moves[this.path1[k]],this.stack[k+1]);
    const c=this.stack[n],a=rank(c.cp),b=rank(c.ep),p=slicePermutation(c);
    const lower=Math.max(this.cs[a*24+p],this.es[b*24+p]);
    const max=Math.min(18,this.best-n-1);
    for(let d=lower;d<=max;d++) {
      if(this.second(a,b,p,d,last,0)) {
        this.answer=cleanup([...this.path1.subarray(0,n),...this.path2.subarray(0,d)]);
        this.best=this.answer.length;
        return this.first;
      }
      if(this.budget.used>=this.end) break;
    }
    return false;
  }
  firstPhase(t,f,s,left,last,level) {
    if(!left) return t===0&&f===0&&s===0 ? this.leaf(last):false;
    if(level+left>=this.best) return false;
    const ti=t*18,fi=f*18,si=s*18;
    for(const m of allowed[last+1]) {
      if(this.budget.used>=this.end) return false;
      this.budget.used++;
      const tt=this.tm[ti+m],ff=this.fm[fi+m],ss=this.sm[si+m];
      if(this.ts[tt*495+ss]>=left||this.fs[ff*495+ss]>=left) continue;
      this.path1[level]=m;
      if(this.firstPhase(tt,ff,ss,left-1,(m/3)|0,level+1)) return true;
    }
    return false;
  }
  run() {
    const t=twist(this.c),f=flip(this.c),s=slice(this.c);
    const lower=Math.max(this.ts[t*495+s],this.fs[f*495+s]);
    for(let d=lower;d<=12&&d<this.best&&this.budget.used<this.end;d++) {
      this.p1length=d;
      if(this.firstPhase(t,f,s,d,-1,0)) break;
    }
    return this.answer;
  }
}
export function solve(c,t,budget,options={}) {
  if(encode(c)===solved) return [];
  // Small exact searches are cheap and preserve optimal solved/one-move answers.
  for(let m=0;m<18;m++) if(encode(apply(c,[m]))===solved) return [m];
  let best=options.incumbent??null;
  const firstQuota=options.firstQuota??2000000;
  // Obtain an incumbent before spending work on shortening it.
  for(let v=0;v<3&&!best;v++) {
    const r=new Search(t,views[v].transform(c),budget,firstQuota,31,true).run();
    if(r) best=r.map(m=>views[v].back[m]);
  }
  if(!best && budget.used<budget.limit) {
    const r=new Search(t,c,budget,Math.min(12000000,budget.limit-budget.used),31,true).run();
    if(r) best=r;
  }
  if(!best) throw Error('No solution within deterministic work budget');
  const quota=options.improveQuota??1000000;
  for(let v=0;quota>0&&v<3;v++) for(let inv=0;inv<2;inv++) {
    if(budget.used>=budget.limit) break;
    const rotated=views[v].transform(c),state=inv?inverse(rotated):rotated;
    const r=new Search(t,state,budget,quota,best.length,false).run();
    if(r) {
      const mapped=(inv?invertMoves(r):r).map(m=>views[v].back[m]);
      if(mapped.length<best.length) best=mapped;
    }
  }
  best=cleanup(best);
  if(encode(apply(c,best))!==solved) throw Error('Internal solution replay failed');
  return best;
}
