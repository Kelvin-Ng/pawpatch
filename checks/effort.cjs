'use strict';
const assert=require('node:assert/strict');
const P=global.Parks=require('../dist/engine.js');
require('../dist/patterns.js');
const grade=layout=>P.analyze(P.prepare({n:Math.sqrt(layout.length),z:Array.from(layout,Number)}));
const fixtures=[
 ['5555500555500055552203333333633333361331141111114',[7,3,0,0],4],
 ['5555500555500055552203333323633333361331141111114',[7,8,0,0],15],
 ['1211777711107767110077671110076711000666555536665545336644453333',[8,5,2,0],11],
 ['5777770057277744552747743322444433322646333226663332666633311666',[8,7,4,0],19]
];
for(const [layout,values,score] of fixtures){
  const r=grade(layout);
  assert.deepEqual(r.values,[...values,0]);
  assert.equal(r.effort.score,score);
}
// Two colors each have two islands. Diagonally touching cells stay apart.
assert.equal(P.fragmentation({n:4,z:[0,0,1,0,1,0,1,1,2,2,2,2,3,3,3,3]}),2);
assert.equal(P.fragmentation({n:4,z:[0,1,0,1,1,1,1,0,2,2,2,2,3,3,3,3]}),3);
for(const [f,band] of [[0,0],[1,1],[2,1],[3,3],[5,3],[6,6],[10,6],[11,11],[20,11]]){
  assert.equal(P.bands([8,4,2,0,f])[4],band);
}
for(const [i,profile] of P.presets.entries()){
  assert.equal(P.presetId(profile),i+1);
  assert.equal(profile[4],0);
  for(const v of P.ranges[4])assert.equal(P.choices([...profile.slice(0,4),v]).length,1);
  if(i)assert(profile.every((x,j)=>j<=i?x>P.presets[i-1][j]:x===0));
}
function check(profile){
  if(profile.length===P.ranges.length){
    const available=P.choices(profile);
    if(!available.length){
      assert.equal(P.generate(profile).next().done,true);
      const nearest=P.nearest(profile);
      assert(P.choices(nearest).length);
      assert(profile.every((x,i)=>x!==-1||nearest[i]===-1));
    }else for(const row of available)assert(profile.every((x,i)=>x===-1||x===row.bands[i]));
    return;
  }
  for(const k of [-1,...P.ranges[profile.length]])check([...profile,k]);
}
check([]);
console.log('Effort fixtures, profile selectors and nearest matches passed');
