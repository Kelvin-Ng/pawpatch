'use strict';
const P=require('../dist/engine.js');
global.Parks=P;
require('../dist/patterns.js');
const assert=require('node:assert/strict');
function verify({n,z,cats,level,rating,target}){
  assert.equal(level+5,n);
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
  const analysis=P.analyze(P.prepare({n,z}));
  assert.deepEqual(analysis,rating);
  assert.equal(analysis.tier,level);
  assert.equal(analysis.rounds,analysis.counts.reduce((x,y)=>x+y,0));
  if(target)assert.equal(P.band(analysis),target);
  if(level===2||level===3){
    const {singles,pairs,triples,longest,runs,score}=rating.effort;
    assert.equal(longest,Math.max(...runs));
    assert.equal(runs.reduce((x,y)=>x+y,0),singles+pairs+triples);
    assert.equal(score,singles+2*pairs+3*triples+longest-1);
    assert.equal(pairs+triples>0,level===3);
  }else assert.equal(rating.effort,null);
  // Rotation and relabeling must preserve the entire score breakdown.
  const rotated=[];
  for(let i=0;i<n*n;i++)rotated[(i%n)*n+n-1-Math.floor(i/n)]=(z[i]+2)%n;
  assert.deepEqual(P.analyze(P.prepare({n,z:rotated})),rating);
  assert.equal(rating.depths.length,rating.counts[3]);
}
for(let level=1;level<=4;level++)for(const target of [0,...P.targets[level]]){
 const count=Number(process.argv[2]||15);
 const generated=new Set();let trials=0;let t=Date.now();
 while(generated.size<count){
   if(++trials>50000)throw Error('Excessive generation time');
   const b=P.attempt(level,target);if(!b)continue;
   verify(b);generated.add(b.z.join(''));
   if(process.argv.includes('--json'))console.log(JSON.stringify(b));
 }
 console.error('Level '+level+' target '+target+' passed '+count+' boards. '+trials+' trials in '+(Date.now()-t)+'ms');
}
