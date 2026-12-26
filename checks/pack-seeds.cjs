// Usage: node checks/pack-seeds.cjs <one or more paths from collect.cjs>
const P=require('../dist/engine.js'), fs=require('node:fs');
const starts={3:[],4:[],5:[],6:[]}, seen=new Set();
for (const file of process.argv.slice(2)) for (const line of fs.readFileSync(file,'utf8').trim().split('\n')){
  if(!/^[0-8]{90}$/.test(line))continue;
  const row=line.slice(0,9);
  if(seen.has(row))continue;
  const {n,z,cats}=P.fromSeed(line);
  const g=P.prepare({n,z});
  if(new Set(cats.map(i=>z[i])).size!==n||P.alternative(g,new Set(cats)))throw Error('Bad seed');
  const k=Math.min(6,P.analyze(g).depth);
  if(k>=3&&starts[k].length<70){starts[k].push(line);seen.add(row);}
}
console.log(Object.entries(starts).map(([k,v])=>[k,v.length]));
if(Object.values(starts).every(arr=>arr.length))fs.writeFileSync('dist/patterns.js','// Starting geometries only. Boundary edits, uniqueness checks and grading run at play time.\nParks.usePatterns('+JSON.stringify(starts,null,2)+');\n');
