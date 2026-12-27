'use strict';
const assert=require('node:assert/strict');
const P=global.Parks=require('../dist/engine.js');
require('../dist/patterns.js');
const {plan}=require('../dist/step.js');
const kinds=new Set();
const patterns=P.choices(P.ranges.map(()=>-1));
const blank=b=>b.z.map(()=>0);

// Independent set-based replay checks all premises, including hypothetical
// cats, using only the state before the move. Check every changed square.
function replay(b,marks,steps){
  const {n,cells,groups,z,row,col,diag}=P.prepare(b);
  const conflict=(i,j)=>i!==j&&(row[i]===row[j]||col[i]===col[j]||z[i]===z[j]||diag[i].includes(j));
  const remove=(a,i)=>a.filter(j=>!conflict(i,j));
  // Independent BFS for one assumption. Explore forced placements in
  // every order so the ranking test doesn't rely on the solver's closure.
  function trialDepth(live,first){
    let layer=[remove(live,first)];
    const seen=new Set();
    for(let depth=1;layer.length;depth++){
      const next=[];
      for(const pool of layer){
        const allowed=new Set(pool);
        for(const group of groups){
          const opts=group.filter(i=>allowed.has(i));
          if(!opts.length)return depth;
          if(opts.length!==1)continue;
          const after=remove(pool,opts[0]);
          if(after.length===pool.length)continue;
          const key=after.join(',');
          if(!seen.has(key)){next.push(after);seen.add(key);}
        }
      }
      layer=next;
    }
    return Infinity;
  }
  const original=marks.slice();
  for(const move of steps){
    const {kind,unit,options,sources,targets,causes,empty,chain}=move;
    const [first]=move.cells;
    kinds.add(kind);
    assert(move.cells.length);
    let live=cells.filter(i=>!marks[i]||marks[i]===2);
    for(const i of cells)if(marks[i]===2)live=remove(live,i);
    const choices=u=>groups[u].filter(i=>live.includes(i));
    let expected;
    switch(kind){
      case 'repair':
        assert(b.cats.includes(first));assert.equal(marks[first],1);
        expected=[first];break;
      case 'place':
        expected=choices(unit);assert.equal(expected.length,1);break;
      case 'common':
        assert.deepEqual(options,choices(unit));assert(options.length>1);
        expected=live.filter(i=>options.every(j=>conflict(i,j)));break;
      case 'pair':
      case 'triple':{
        assert.equal(sources.length,kind==='pair'?2:3);
        assert.equal(sources.length,targets.length);
        const dst=targets.flatMap(choices),src=sources.flatMap(choices);
        assert(src.every(i=>dst.includes(i)));
        expected=dst.filter(i=>!src.includes(i)).sort((a,b)=>a-b);
        break;
      }
      case 'proof':{
        assert.equal(chain[0],first);
        const counts=i=>[2*n+z[i],row[i],n+col[i]].map(u=>choices(u).length);
        assert.deepEqual(move.counts,counts(first));
        assert.deepEqual(options,choices(unit));
        assert(options.includes(first));
        assert.equal(options.length,Math.min(...move.counts));
        const score=([c,r,k])=>2/c**3+1/r**3+1/k**3;
        const selected=score(move.counts);
        assert.equal(chain.length,trialDepth(live,first));
        for(const i of live){
          const sizes=counts(i),weight=score(sizes);
          if(sizes.includes(1)||i===first||weight<selected-1e-12)continue;
          const depth=trialDepth(live,i);
          if(!Number.isFinite(depth))continue;
          assert(weight<=selected+1e-12,'Skipped a more noticeable productive trial');
          assert(depth>=chain.length,'Missed a shorter proof at equal weight');
        }
        for(const [j,i] of chain.entries()){
          if(j)assert.deepEqual(choices(causes[j]),[i]);
          live=remove(live,i);
        }
        assert.deepEqual(choices(empty),[]);
        expected=[first];break;
      }
      default:throw Error('Unknown move');
    }
    assert.deepEqual(move.cells,expected);
    for(const i of move.cells){
      if(kind!=='repair'){
        assert.equal(marks[i],0);
        assert.equal(b.cats.includes(i),kind==='place');
      }
      marks[i]=kind==='place'?2:kind==='repair'?0:1;
    }
  }
  assert.deepEqual(cells.filter(i=>marks[i]===2),b.cats);
  for(const i of cells)if(original[i]===3)assert.equal(marks[i],3);
}
// With no proofs needed, breadth-first search from scratch independently
// computes the exact distance. At each level, check all choices of a single
// unit or of two/three units with a reservation.
function directDistance(b,marks,limit){
  const {cells,row,col,z,diag,groups,n,rows}=P.prepare(b);
  const hits=cells.map(i=>cells.filter(j=>i!==j&&(row[i]===row[j]||col[i]===col[j]||z[i]===z[j]||diag[i].includes(j))));
  const cats=marks.filter(x=>x===2).length;
  const closed=input=>{
    const live=new Set(input);
    let size;
    do{
      size=live.size;
      for(const g of groups){
        const a=g.filter(i=>live.has(i));
        if(a.length===1)for(const j of hits[a[0]])live.delete(j);
      }
    }while(size!==live.size);
    return [...live];
  };
  let start=cells.filter(i=>!marks[i]||marks[i]===2);
  for(const i of cells)if(marks[i]===2)start=start.filter(j=>!hits[i].includes(j));
  const seen=new Set();
  let layer=[closed(start)];
  for(let depth=0;depth<=limit;depth++){
    const next=[];
    for(const live of layer){
      if(live.length===n)return depth+n-cats;
      const push=removed=>{
        if(!removed.length)return;
        const after=closed(live.filter(i=>!removed.includes(i)));
        const key=after.join(',');
        if(!seen.has(key)){seen.add(key);next.push(after);}
      };
      for(const group of groups){
        const a=group.filter(i=>live.includes(i));
        if(a.length>1)push(live.filter(i=>a.every(j=>hits[j].includes(i))));
      }
      for(const from of [row,col,z])for(const to of [row,col,z])if(from!==to){
        const ids=rows.filter(r=>live.filter(i=>from[i]===r).length>1);
        for(const i of ids)for(const j of ids)if(i<j)for(const k of [-1,...ids])if(k<0||k>j){
          const src=k<0?[i,j]:[i,j,k];
          const dst=new Set(live.filter(x=>src.includes(from[x])).map(x=>to[x]));
          if(dst.size===src.length)push(live.filter(x=>!src.includes(from[x])&&dst.has(to[x])));
        }
      }
    }
    layer=next;
  }
  return Infinity;
}
// This Expert stall has a two-step contradiction at R6C6 in a color
// with twelve options. R2C2 stands out even though its proof is longer.
{
  const b=P.fromSeed('207531846588866222556662222776666622777666662777116633777000033707000443707000044000000444');
  const marks=Array.from('110011111001111111110000100111110110111001111000110100010000010000001111010000011',Number);
  const route=plan({n:b.n,z:b.z},marks);
  assert.equal(route[0].kind,'proof');
  assert.deepEqual(route[0].cells,[10]);
  assert.deepEqual(route[0].counts,[2,2,3]);
  assert.deepEqual(route[0].options,[9,10]);
  assert.equal(route[0].chain.length,6);
  replay(b,marks,route);
}
let total=0;
for(const [j,{bands,seeds}] of patterns.entries()){
  if(!process.argv.includes('--all')&&j%17!==0&&!P.presetId(bands))continue;
  const b=P.fromSeed(seeds[0]);
  const marks=blank(b);
  // Include real partial states with arbitrary notes, red crosses and cats.
  if(j%3!==0)marks[b.cats[j%b.n]]=2;
  for(let i=0;i<marks.length;i++)if(!b.cats.includes(i)){
    if((i+j)%9===0)marks[i]=1;
    if((i*7+j)%23===0)marks[i]=3;
  }
  const before=marks.slice();
  const steps=plan({n:b.n,z:b.z},marks);
  assert(steps);assert.deepEqual(marks,before);
  replay(b,marks,steps);
  assert.deepEqual(plan(b,marks),[]);
  total++;
}
for(const group of P.presets.slice(0,3)){
  for(const s of P.choices(group)[0].seeds.slice(0,5)){
    const b=P.fromSeed(s),marks=blank(b);
    const steps=plan(b,marks);
    assert.equal(steps.length,directDistance(b,marks,steps.length-b.n));
    replay(b,marks,steps);
    for(const cat of b.cats)marks[cat]=1;
    const invalid=plan(b,marks);
    assert.equal(invalid[0].kind,'repair');
    replay(b,marks,invalid);
  }
}
// The first step must respond to current notes, even if the empty board
// would suggest something entirely different.
const b=P.fromSeed(P.choices(P.presets[1])[0].seeds[0]);
const marks=blank(b),first=plan(b,marks)[0];
const cat=b.cats.find(i=>!first.cells.includes(i));
const r=Math.floor(cat/b.n);
for(let i=0;i<b.n;i++)if(r*b.n+i!==cat)marks[r*b.n+i]=i%2?1:3;
const path=plan(b,marks);
assert.deepEqual(path[0].cells,[cat]);assert.equal(path[0].kind,'place');
assert.equal(path.length,directDistance(b,marks,path.length-b.n));
replay(b,marks,path);
assert.deepEqual([...kinds].sort(),['common','pair','place','proof','repair','triple']);
console.log(total,'profiles replayed. Trial ranking, shortest direct paths, note repair and all step types passed.');
