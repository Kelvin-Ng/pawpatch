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
  assert.deepEqual(r.values,[...values,0,0]);
  assert.equal(r.effort.score,score);
}
// Two colors each have two islands. Diagonally touching cells stay apart.
assert.equal(P.fragmentation({n:4,z:[0,0,1,0,1,0,1,1,2,2,2,2,3,3,3,3]}),2);
assert.equal(P.fragmentation({n:4,z:[0,1,0,1,1,1,1,0,2,2,2,2,3,3,3,3]}),3);
for(const [f,band] of [[0,0],[1,1],[2,1],[3,3],[5,3],[6,6],[10,6],[11,11],[20,11]]){
  assert.equal(P.bands([8,4,2,0,f,0])[4],band);
}
for(const [tries,band] of [[0,0],[1,1],[2,1],[2.001,2],[4,2],[4.01,3],[7,3],[7.01,4],[12,4],[12.01,5]]){
  assert.equal(P.bands([9,7,4,6,0,tries])[5],band);
}
assert.deepEqual(P.presets[3],[9,7,4,6,0,2]);
assert.equal(P.weight(2,4,4),2/8+2/64);
assert(P.weight(2,4,4)>P.weight(4,2,4));
assert(P.weight(4,4,4)>0);
assert.deepEqual(P.discoveryCurve([{weight:1,depth:Infinity,work:2}]),[]);
// Enumerate weighted orders independently. All color counts are above
// three. One late success becomes available when the budget rises to 5.
const trials=[
  {weight:P.weight(4,3,6),depth:2,work:2},
  {weight:P.weight(5,2,4),depth:5,work:5},
  {weight:P.weight(6,3,3),depth:Infinity,work:1},
  {weight:P.weight(4,7,7),depth:Infinity,work:4}
];
const curve=P.discoveryCurve(trials);
assert.deepEqual(curve.map(p=>p.limit),[2,5]);
for(const p of curve){
  const expected={attempts:0,failedWork:0,successWork:0};
  function visit(left,prob){
    const sum=left.reduce((a,t)=>a+t.weight,0);
    for(const t of left){
      const chance=prob*t.weight/sum;
      expected.attempts+=chance;
      if(t.depth<=p.limit)expected.successWork+=chance*t.depth;
      else{
        expected.failedWork+=chance*Math.min(t.work,p.limit);
        visit(left.filter(x=>x!==t),chance);
      }
    }
  }
  visit(trials,1);
  for(const key in expected)assert(Math.abs(expected[key]-p[key])<1e-9);
}
// An obscure two-step proof exists, but the easier-to-find six-step
// proof minimizes expected exploration. Grading only uses the layout.
const guided=grade('588866222556662222776666622777666662777116633777000033707000443707000044000000444');
assert(P.matches(P.presets[3],guided));
assert(guided.effort.proofs[0].curve[0].attempts>25);
assert(Math.abs(guided.effort.discovery-2.97350139)<1e-6);
assert.deepEqual(guided.effort.depths,[6]);
for(const [i,profile] of P.presets.entries()){
  assert.equal(P.presetId(profile),i+1);
  assert.equal(profile[4],0);
  for(const v of P.ranges[4])assert.equal(P.choices([...profile.slice(0,4),v,profile[5]]).length,1);
  if(i)assert(profile.every((x,j)=>j<=i||j===5&&i===3?x>P.presets[i-1][j]:x===0));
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
