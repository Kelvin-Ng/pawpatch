// Usage: node checks/pack-seeds.cjs <one or more files from collect.cjs>
// Pack diverse start geometries and verify classifications independently of
// any hints in the input. Require at least two layouts per supported band.
const P=require('../dist/engine.js'),fs=require('node:fs');
const groups={},seen=new Set();
for(const path of process.argv.slice(2)){
  for(const line of fs.readFileSync(path,'utf8').trim().split('\n')){
    if(!line)continue;
    const [n,s,...estimate]=line.split(' ');
    const b=P.fromSeed(s);
    if(b.n!==Number(n)||s.length!==b.n*b.n+b.n)throw Error('Malformed record');
    const profile=P.bands([b.n,...estimate.slice(0,3).map(Number),P.fragmentation(b)]);
    const key=profile.join(',');
    const standard=P.presetId([...profile.slice(0,4),0]);
    const limit=profile[4]?(standard?36:7):(standard?60:10);
    if(groups[key]?.length>=limit)continue;
    const id=P.canonical(b);
    if(seen.has(id))continue;
    const g=P.prepare(b);
    if(!P.acceptable(g)||P.alternative(g,new Set(b.cats)))continue;
    const rating=P.analyze(g);
    if(!rating||P.bands(rating.values).join(',')!==key)throw Error('Incorrect grade '+s);
    (groups[key]??=[]).push(s);
    seen.add(id);
  }
}
for(const key in groups)if(groups[key].length<2)delete groups[key];
for(const p of P.presets){
  console.log(p.join(','),groups[p.join(',')]?.length);
  if(!groups[p.join(',')])throw Error('Missing preset');
}
console.log(Object.keys(groups).length,'bands',Object.values(groups).flat().length,'starts');
fs.writeFileSync('dist/patterns.js','// Verified starting geometries by difficulty profile.\nParks.usePatterns('+JSON.stringify(groups,null,1)+');\n');
