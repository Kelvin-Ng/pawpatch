// Usage: node checks/collect.cjs [side] [attempts] > samples.txt
const P=require('../dist/engine');
const n=Number(process.argv[2]||9);
for(let i=0;i<Number(process.argv[3]||20000);i++){
  const b=P.fresh(n,Math.random()<.14);
  if(!b||!P.acceptable(P.prepare(b)))continue;
  const r=P.analyze(b);
  if(r)console.log(n,b.cats.map(i=>i%n).join('')+b.z.join(''),...r.values.slice(1));
}
