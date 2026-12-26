'use strict';
const P=require('../dist/engine.js');
global.Parks=P;
require('../dist/patterns.js');
const assert=require('node:assert/strict');
function verify({n,z,cats,profile,rating}){
  assert.equal(n*n,z.length);
  assert.equal(new Set(z).size,n);
  for(const label of new Set(z)){
    const a=new Set([z.indexOf(label)]);
    for(const i of a){
      for(let j=0;j<z.length;j++)if(z[j]===label&&Math.abs((j%n)-(i%n))+Math.abs(Math.floor(j/n)-Math.floor(i/n))===1)a.add(j);
    }
    assert.equal(a.size,z.filter(c=>c===label).length);
  }
  const answers=[];
  // Independently enumerate valid permutations using row order.
  function visit(r,path,columns,regions){
    if(r===n){answers.push(path);return;}
    for(let col=0;col<n;col++){
      const i=r*n+col, color=z[i];
      if((1<<col)&columns||(1<<color)&regions||r&&Math.abs(col-path[r-1]%n)<2)continue;
      visit(r+1,[...path,i],columns|1<<col,regions|1<<color);
    }
  }
  visit(0,[],0,0);
  assert.deepEqual(answers,[cats]);
  const analysis=P.analyze({n,z});
  if(rating)assert.deepEqual(analysis,rating);
  assert(P.matches(profile,analysis));
  const {singles,pairs,triples,longest,runs,score,depths,peak,proofWork}=analysis.effort;
  assert.equal(longest,Math.max(0,...runs));
  assert.equal(runs.reduce((x,y)=>x+y,0),singles+pairs+triples+depths.length);
  assert.equal(peak,Math.max(0,...depths));
  assert.equal(proofWork,depths.reduce((a,b)=>a+b,0));
  assert.equal(score,singles+2*pairs+3*triples+proofWork+Math.max(0,longest-1));
  assert.deepEqual(analysis.values,[n,singles,2*pairs+3*triples,peak]);
  if(!rating)return;
  const rotated=[];
  for(let i=0;i<n*n;i++)rotated[(i%n)*n+n-1-Math.floor(i/n)]=(z[i]+2)%n;
  assert.deepEqual(P.analyze({n,z:rotated}),rating);
}
const all=P.choices([-1,-1,-1,-1]);
if(process.argv.includes('--pool')){
  let starters=0;
  for(const {bands,seeds} of all){
    const ids=new Set();
    for(const s of seeds){
      const b=P.fromSeed(s);
      verify({...b,profile:bands});
      ids.add(P.canonical(b));starters++;
    }
    assert(ids.size>=2);
  }
  console.log('All '+starters+' starters verified');
}else{
  const count=+process.argv[2]||1;
  const profiles=[...P.presets,...all.map(x=>x.bands),[-1,4,-1,0],[-1,-1,-1,-1],[9,-1,-1,6]];
  const times=[];
  for(const profile of profiles){
    let previous='';
    for(let i=0;i<count;i++){
      const start=Date.now();
      let board;
      for(const b of P.generate(profile,previous))if(b){board=b;break;}
      assert(board,'Missing match for '+profile);
      times.push(Date.now()-start);
      assert.deepEqual(board.profile,profile);
      assert.notEqual(P.canonical(board),previous);
      previous=P.canonical(board);
      verify(board);
    }
  }
  times.sort((a,b)=>a-b);
  console.log(all.length+' exact profiles, '+times.length+' boards verified. Median '+times[Math.floor(times.length*.5)]+' ms, p95 '+times[Math.floor(times.length*.95)]+' ms, max '+times.at(-1)+' ms');
}
