'use strict';
const assert=require('node:assert/strict');
const P=require('../dist/engine.js');
const grade=layout=>P.analyze(P.prepare({n:Math.sqrt(layout.length),z:Array.from(layout,Number)}));

// Same answer, one altered cell in the region at F4. Processing all 28
// opening exclusions on the first board would do unnecessary work.
const short=grade('5555500555500055552203333333633333361331141111114');
const long=grade('5555500555500055552203333323633333361331141111114');
assert.deepEqual([short.rounds,long.rounds],[4,9]);
assert.deepEqual(short.effort,{score:4,singles:3,pairs:0,triples:0,longest:2,runs:[1,2]});
assert.deepEqual(long.effort,{score:15,singles:8,pairs:0,triples:0,longest:8,runs:[8]});
assert.equal(P.band(short),4);
assert.equal(P.band(long),10);

// Identical old technique counts, with very different individual work.
const a=grade('1211777711107767110077671110076711000666555536665545336644453333');
const b=grade('5777770057277744552747743322444433322646333226663332666633311666');
assert.deepEqual(a.counts,b.counts);
assert.deepEqual(a.effort,{score:11,singles:5,pairs:1,triples:0,longest:5,runs:[5,1]});
assert.deepEqual(b.effort,{score:19,singles:7,pairs:2,triples:0,longest:9,runs:[9]});
assert.equal(P.band(a),10);
assert.equal(P.band(b),19);
assert.deepEqual(P.targets[1],[]);
assert.equal(P.band({tier:1}),0);
for(const t of [2,3])for(let score=1;score<=40;score++){
  assert.equal(P.band({tier:t,effort:{score}}),Math.max(...P.targets[t].filter(k=>k<=score)));
}
for(let depth=2;depth<=9;depth++)assert.equal(P.band({tier:4,depth}),Math.min(6,depth));
console.log('Effort score fixtures and all filter boundaries passed');
