'use strict';
const P=require('../dist/engine.js');
global.Parks=P;
require('../dist/patterns.js');
const assert=require('node:assert/strict');
function verify({n,z,cats,profile,rating}){
  assert.equal(n*n,z.length);
  assert.equal(new Set(z).size,n);
  // Independently count components by joining each horizontal and vertical
  // pair of like-colored neighbors. Diagonal contact never joins two pieces.
  const parent=z.map((_,i)=>i);
  const root=i=>parent[i]===i?i:parent[i]=root(parent[i]);
  function join(i,j){if(z[i]===z[j])parent[root(i)]=root(j);}
  for(let i=0;i<z.length;i++){
    if(i%n)join(i,i-1);
    if(i>=n)join(i,i-n);
  }
  const extra=new Set(parent.map((_,i)=>root(i))).size-n;
  assert.equal(P.fragmentation({n,z}),extra);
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
  const {singles,pairs,triples,longest,runs,score,depths,peak,proofWork,proofs,failedWork,successWork,discovery}=analysis.effort;
  assert.equal(longest,Math.max(0,...runs));
  assert.equal(runs.reduce((x,y)=>x+y,0),singles+pairs+triples+depths.length);
  assert.equal(peak,Math.max(0,...depths));
  assert.equal(proofWork,depths.reduce((a,b)=>a+b,0));
  const close=(a,b)=>assert(Math.abs(a-b)<1e-8);
  assert.equal(discovery,Math.max(0,...proofs.map(p=>p.attempts)));
  assert.deepEqual(depths,proofs.map(p=>p.depth));
  for(const p of proofs){
    assert(p.depth<=p.limit);
    assert(p.attempts>=1);
    close(p.expected,Math.min(...p.curve.map(t=>t.expected)));
    const selected=p.curve.find(t=>t.limit===p.limit);
    close(p.attempts,selected.attempts);
    close(p.successWork+p.failedWork,p.expected);
    for(let i=1;i<p.curve.length;i++){
      assert(p.curve[i].attempts<=p.curve[i-1].attempts);
      assert(p.curve[i].limit>p.curve[i-1].limit);
    }
  }
  close(failedWork,proofs.reduce((a,p)=>a+p.failedWork,0));
  close(successWork,proofs.reduce((a,p)=>a+p.successWork,0));
  close(score,singles+2*pairs+3*triples+failedWork+successWork+Math.max(0,longest-1));
  assert.deepEqual(analysis.values,[n,singles,2*pairs+3*triples,peak,extra,discovery]);
  if(!rating)return;
  const rotated=[];
  for(let i=0;i<n*n;i++)rotated[(i%n)*n+n-1-Math.floor(i/n)]=(z[i]+2)%n;
  assert.deepEqual(P.analyze({n,z:rotated}),rating);
}
const all=P.choices(P.ranges.map(()=>-1)).filter((_,i)=>i%(+process.env.PARTS||1)===(+process.env.PART||0));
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
  const profiles=[...P.presets,...all.map(x=>x.bands),[-1,4,-1,0,1,0],P.ranges.map(()=>-1),[9,-1,-1,6,-1,2],[8,-1,-1,-1,11,-1],[-1,-1,-1,-1,-1,5]];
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
