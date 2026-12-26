// Usage: node checks/collect.cjs [side] [attempts] [scattered cells] > samples.txt
const P=require('../dist/engine');
const n=Number(process.argv[2]||9);
for(let i=0;i<Number(process.argv[3]||20000);i++){
  const b=P.fresh(n,Math.random()<.14);
  if(!b)continue;
  if(+process.argv[4]>0)P.scatter(b,+process.argv[4]);
  const g=P.prepare(b);
  if(!P.acceptable(g)||P.alternative(g,new Set(b.cats)))continue;
  const r=P.analyze(b);
  if(r)console.log(n,b.cats.map(i=>i%n).join('')+b.z.join(''),...r.values.slice(1));
}
