// Offline starting positions for generating the less frequent, longer proof depths.
// Each record contains a marker column per row, then the 9x9 region labels.
const P=require('../dist/engine');
const fs=require('node:fs');
const seedFile=process.argv[2];
let samples=[0,0,0,0,0,0,0];
for(let t=0;t<Number(process.argv[3]||60000);t++){
  const b=P.attempt(4);
  if(!b||b.rating.depth<3)continue;
  const k=Math.min(6,b.rating.depth);
  samples[k]++;
  fs.appendFileSync(seedFile,b.cats.map(i=>i%9).join('')+b.z.join('')+'\n');
}
console.error(samples);
