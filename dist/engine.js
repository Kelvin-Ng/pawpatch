// Pawpatch • Color partitions and one-cat placements.
// A marker in column p[r] of each row covers its row, column and region once.
const Parks = (() => {
  const random = k => Math.floor(Math.random()*k);
  const choice = a => a[random(a.length)];
  const range = n => Array.from({length:n},(_,i)=>i);
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=random(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const tables = {};
  function geometry(n){
    if(tables[n]) return tables[n];
    const cells=range(n*n), rows=range(n), row=cells.map(i=>Math.floor(i/n)), col=cells.map(i=>i%n);
    const step=cells.map(i=>cells.filter(j=>Math.abs(row[j]-row[i])+Math.abs(col[j]-col[i])===1));
    const diag=cells.map(i=>cells.filter(j=>Math.abs(row[j]-row[i])===1 && Math.abs(col[j]-col[i])===1));
    const lines=rows.map(r=>cells.filter(i=>row[i]===r)).concat(rows.map(c=>cells.filter(i=>col[i]===c)));
    return tables[n]={n,cells,rows,row,col,step,diag,lines};
  }
  // Count extra edge-connected components. The constraint solver still
  // groups all cells of the same color as a single unit, including islands.
  function fragmentation({n,z}){
    const {step,cells}=geometry(n),seen=new Uint8Array(n*n);
    let extra=-n; // Every board uses all n colors at least once.
    for(const i of cells)if(!seen[i]){
      extra++;
      const stack=[i];
      seen[i]=1;
      while(stack.length){
        const a=stack.pop();
        for(const j of step[a])if(!seen[j]&&z[j]===z[a]){
          seen[j]=1;
          stack.push(j);
        }
      }
    }
    return extra;
  }
  function grow(g,level){
    const {n,cells,rows,step}=g;
    const p=rows.slice();
    do { shuffle(p); } while(p.some((c,r)=>r && Math.abs(c-p[r-1])<2));
    const cats=p.map((c,r)=>r*n+c);
    const z=cells.map(()=>-1), front=[];
    function extend(i){
      for(const j of step[i]) if(z[j]<0) front.push([z[i],j]);
    }
    cats.forEach((i,r)=>z[i]=r);
    const frozen=level===1?choice(cats):-1;
    for(const i of cats) if(i!==frozen) extend(i);
    while(front.length){
      const k=random(front.length), [region,i]=front[k];
      front[k]=front[front.length-1]; front.pop();
      if(z[i]<0){z[i]=region;extend(i);}
    }
    return {n,z,cats};
  }
  function prepare({n,z}){
    const g=geometry(n), {cells,rows,row,col,lines}=g;
    const groups=lines.concat(rows.map(k=>cells.filter(i=>z[i]===k)));
    const units=cells.map(i=>[row[i],n+col[i],2*n+z[i]]);
    return {...g,z,groups,units};
  }
  // Search for a witness other than the planted solution. Branch on a unit
  // with the fewest remaining options and reject empty units immediately.
  function alternative(g,planted){
    const {n,groups,units,diag}=g;
    const blocked=new Uint8Array(n*n), occupied=new Uint8Array(n*3), path=[];
    function search(different){
      if(path.length===n) return different ? path.slice() : null;
      let best=n*n+1, options;
      for(let k=0;k<groups.length;k++){
        if(occupied[k]) continue;
        let count=0;
        for(const j of groups[k]){
          if(!blocked[j] && ++count>=best) break;
        }
        if(!count) return null;
        if(count<best){best=count;options=groups[k];}
      }
      for(const i of options){
        if(blocked[i]) continue;
        for(const u of units[i]){
          occupied[u]=1;
          for(const k of groups[u]) blocked[k]++;
        }
        for(const j of diag[i]) blocked[j]++;
        path.push(i);
        const other=search(different||!planted.has(i));
        if(other) return other;
        path.pop();
        for(const u of units[i]){
          occupied[u]=0;
          for(const k of groups[u]) blocked[k]--;
        }
        for(const j of diag[i]) blocked[j]--;
      }
      return null;
    }
    return search(false);
  }
  function canRemove(g,i){
    const {n,z,step,groups}=g;
    const region=groups[2*n+z[i]], start=region.find(j=>j!==i);
    if(start===undefined) return false;
    const seen=new Set([start]);
    for(const j of seen) for(const k of step[j]) if(i!==k&&z[k]===z[i]) seen.add(k);
    return seen.size===region.length-1;
  }
  // Every move defeats the current witness and preserves connectivity and
  // the planted placement. Always re-solve since a new witness can appear.
  function repair(board){
    const {n,z,cats}=board, planted=new Set(cats), old=new Set();
    for(let pass=0;pass<45;pass++){
      const g=prepare(board), witness=alternative(g,planted);
      if(!witness) return g;
      const moves=[];
      for(const i of witness){
        if(planted.has(i)||!canRemove(g,i)) continue;
        for(const k of g.step[i]){
          if(z[k]!==z[i]&&!old.has(i*n+z[k])) moves.push([i,z[k]]);
        }
      }
      if(!moves.length) break;
      const [i,k]=choice(moves);
      old.add(i*n+z[i]);
      z[i]=k;
    }
    return null;
  }
  // A check of one unit removes the intersection of its candidates'
  // conflict sets. Only try reservations when single checks stall.
  function deductions(g,live,domains,hits,conflict){
    const moves=[];
    for(const options of domains){
      if(options.length<2)continue;
      const cells=hits[options[0]].filter(j=>live.has(j)&&options.every(i=>conflict[i].has(j)));
      if(cells.length)moves.push({cost:1,cells});
    }
    if(moves.length)return moves;
    const {row,col,z,n,rows}=g;
    const families=[row,col,z];
    for(let f=0;f<3;f++)for(let h=0;h<3;h++)if(f!==h){
      const src=families[f],dst=families[h];
      const masks=rows.map(k=>domains[f*n+k].reduce((a,i)=>a|(1<<dst[i]),0));
      const ids=rows.filter(k=>domains[f*n+k].length>1);
      function reserve(a,b,c=-1){
        const mask=masks[a]|masks[b]|(c<0?0:masks[c]),cost=c<0?2:3;
        let m=mask,count=0;
        while(m){m&=m-1;count++;}
        if(count!==cost)return;
        const cells=[];
        for(const i of live)if((mask&(1<<dst[i]))&&src[i]!==a&&src[i]!==b&&src[i]!==c)cells.push(i);
        if(cells.length)moves.push({cost,cells});
      }
      for(const a of ids)for(const b of ids)if(b>a){
        reserve(a,b);
        for(const c of ids)if(c>b)reserve(a,b,c);
      }
    }
    return moves;
  }

  // A player is more likely to notice small domains, especially colors.
  // No color size is excluded. All counts refer to the current stall.
  const weight=(color,row,column)=>2/color**3+1/row**3+1/column**3;
  // For weighted sampling without replacement, a failed trial i precedes
  // every success with probability w_i / (w_i + total success weight).
  // Between successive proof depths, extra effort cannot help discovery.
  function discoveryCurve(trials){
    const depths=[...new Set(trials.map(t=>t.depth).filter(Number.isFinite))].sort((a,b)=>a-b);
    return depths.map(limit=>{
      let total=0,successWork=0,failedWork=0,attempts=1;
      for(const t of trials)if(t.depth<=limit){
        total+=t.weight;
        successWork+=t.depth*t.weight;
      }
      successWork/=total;
      for(const t of trials)if(t.depth>limit){
        const chance=t.weight/(t.weight+total);
        attempts+=chance;
        failedWork+=chance*Math.min(limit,t.work);
      }
      return {limit,attempts,successWork,failedWork,expected:successWork+failedWork};
    });
  }
  function proofFinder({cells,groups,units},hits){
    let bits,mask,index,unitMasks,keep;
    // Search each hypothesis independently. Count the assumption and only
    // forced placements that actually remove candidates. A pool is a bitset.
    function trial(start){
      const seen=new Set([start]),queue=[start];
      let depth=0;
      for(let k=0;k<queue.length;){
        depth++;
        const end=queue.length;
        while(k<end){
          const pool=queue[k++];
          for(const group of unitMasks){
            const opts=pool&group;
            if(!opts)return {depth,work:depth};
            if(opts&(opts-1n))continue;
            const next=pool&keep[index.get(opts)];
            if(!seen.has(next)){seen.add(next);queue.push(next);}
          }
        }
      }
      return {depth:Infinity,work:depth};
    }
    return (live,domains)=>{
      if(!bits){
        bits=cells.map(i=>1n<<BigInt(i));
        mask=ids=>ids.reduce((m,i)=>m|bits[i],0n);
        index=new Map(bits.map((bit,i)=>[bit,i]));
        unitMasks=groups.map(mask);
        keep=hits.map(a=>~mask(a));
      }
      const pool=mask([...live]),trials=[];
      for(const i of live){
        const [r,k,c]=units[i].map(u=>domains[u].length);
        if(c===1||r===1||k===1)continue;
        trials.push({i,weight:weight(c,r,k),...trial(pool&keep[i])});
      }
      const curve=discoveryCurve(trials);
      if(!curve.length)return null;
      // Pick the least expected exploration work, then follow the most
      // likely successful start within that budget. Keep its actual length
      // separate from the budget. Prefer shorter proofs on equal weights.
      const point=curve.reduce((a,b)=>b.expected<a.expected-1e-10?b:a);
      let best;
      for(const t of trials)if(t.depth<=point.limit&&(!best||t.weight>best.weight+1e-12||
        (Math.abs(t.weight-best.weight)<1e-12&&t.depth<best.depth)))best=t;
      return {cells:[best.i],cost:point.expected,proof:{...point,depth:best.depth,curve}};
    };
  }

  // A path uses one deduction at a time and takes forced cats for free.
  // Minimize the checks and expected proof work plus the longest uninterrupted run
  // beyond its first deduction. Compare counts on ties so the displayed
  // breakdown is stable under rotation and relabeling.
  function solveEffort(g,hits,conflict,proofs){
    const {groups,cells,n}=g;
    const seen=new Map(),cache=new Map();
    let best;
    function earlier(a,b){
      for(const k of ['score','peak','proofWork','longest','triples','pairs','singles']){
        if(a[k]!==b[k])return a[k]<b[k];
      }
      if(a.depths.length!==b.depths.length)return a.depths.length<b.depths.length;
      for(let i=0;i<a.depths.length;i++){
        if(a.depths[i]!==b.depths[i])return a.depths[i]<b.depths[i];
      }
      for(let i=0;i<a.runs.length;i++){
        if(a.runs[i]!==b.runs[i])return a.runs[i]<b.runs[i];
      }
      return false;
    }
    function search(live,previous,run,stats){
      let domains,found;
      for(;;){
        domains=groups.map(a=>a.filter(i=>live.has(i)));
        const forced=new Set(domains.filter(a=>a.length===1).map(a=>a[0]));
        found=forced.size;
        const size=live.size;
        for(const i of forced)for(const j of hits[i])live.delete(j);
        if(size===live.size)break;
      }
      if(live.size===n){
        if(!best||earlier(stats,best))best=stats;
        return;
      }
      if(best&&stats.score>=best.score)return;
      if(found>previous)run=0;
      // Live cells are always a subsequence of the original row-major list.
      const state=Array.from(live).join(',');
      const key=run+'/'+stats.longest+'/'+stats.peak+'/'+state;
      const old=seen.get(key);
      if(old&&!earlier(stats,old))return;
      seen.set(key,stats);
      let moves=cache.get(state);
      if(!moves){
        moves=deductions(g,live,domains,hits,conflict);
        if(!moves.length&&proofs){
          const proof=proofs(live,domains);
          if(proof)moves.push(proof);
        }
        moves.sort((a,b)=>a.cost-b.cost||b.cells.length-a.cells.length);
        cache.set(state,moves);
      }
      for(const {cost,cells,proof} of moves){
        const longest=Math.max(stats.longest,run+1);
        const bonus=longest>stats.longest&&longest>1?1:0;
        const score=stats.score+cost+bonus;
        if(best&&score>best.score)continue;
        const after=new Set(live);
        for(const j of cells)after.delete(j);
        const runs=stats.runs.slice();
        if(run)runs[runs.length-1]++;
        else runs.push(1);
        const next={...stats,longest,score,runs};
        if(proof){
          next.depths=stats.depths.concat(proof.depth);
          next.peak=Math.max(stats.peak,proof.depth);
          next.proofWork+=proof.depth;
          next.discovery=Math.max(stats.discovery,proof.attempts);
          next.proofs=stats.proofs.concat(proof);
          next.failedWork+=proof.failedWork;
          next.successWork+=proof.successWork;
        }else if(cost===1)next.singles++;
        else if(cost===2)next.pairs++;
        else next.triples++;
        search(after,found,run+1,next);
      }
    }
    search(new Set(cells),0,0,{score:0,longest:0,singles:0,pairs:0,triples:0,runs:[],peak:0,depths:[],proofWork:0,proofs:[],discovery:0,failedWork:0,successWork:0});
    return best;
  }

  // Use the same orientation and region ordering to break ties among
  // equal-weight trials, including on reflected or recolored copies.
  function canonical({n,z}){
    let best;
    for(let k=0;k<8;k++){
      const colors=[],out=[];let next=0;
      for(let i=0;i<z.length;i++){
        let x=i%n,y=Math.floor(i/n);
        if(k&1)x=n-1-x;
        if(k&2)y=n-1-y;
        const v=z[k&4?x*n+y:y*n+x];
        if(colors[v]===undefined)colors[v]=next++;
        out.push(colors[v]);
      }
      const key=out.join('');
      if(best===undefined||key<best)best=key;
    }
    return best;
  }
  // The planted solution is never used in grading.
  function analyze(input){
    const g=prepare({n:input.n,z:Array.from(canonical(input),Number)});
    const {n,cells,row,col,z,groups}=g;
    const hits=cells.map(i=>cells.filter(j=>i!==j && (row[i]===row[j]||col[i]===col[j]||z[i]===z[j]||g.diag[i].includes(j))));
    const conflict=hits.map(a=>new Set(a));

    const effort=solveEffort(g,hits,conflict,proofFinder(g,hits));
    if(!effort)return null;
    const {singles,pairs,triples,peak,depths}=effort;
    const tier=peak?4:pairs+triples?3:singles?2:1;
    return {tier,effort,depth:peak,depths,values:[n,singles,2*pairs+3*triples,peak,fragmentation(g),effort.discovery]};
  }
  // The first five axes use lower bounds. Discovery uses band IDs. Zero disallows that
  // technique. -1 is a wildcard, including zero. The preset buttons use
  // the very same matching code as the custom editor.
  const ranges=[[6,7,8,9],[0,1,4,7,10],[0,2,3,4,6],[0,2,3,4,5,6],[0,1,3,6,11],[0,1,2,3,4,5]];
  const presets=[[6,0,0,0,0,0],[7,1,0,0,0,0],[8,4,2,0,0,0],[9,7,4,6,0,2]];
  const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  const presetId=profile=>presets.findIndex(p=>same(p,profile))+1;
  const valid=profile=>Array.isArray(profile)&&profile.length===ranges.length&&
    profile.every((v,i)=>v===-1||ranges[i].includes(v));
  const discoveryBand=v=>v===0?0:v<=2?1:v<=4?2:v<=7?3:v<=12?4:5;
  const band=(i,v)=>i===5?discoveryBand(v):ranges[i].filter(k=>k<=v).at(-1);
  const bands=values=>values.map((v,i)=>band(i,v));
  const accepts=(filter,values)=>filter.every((v,i)=>v===-1||v===values[i]);
  const matches=(filter,rating)=>valid(filter)&&accepts(filter,bands(rating.values));
  let catalogue=[];
  function usePatterns(data){
    catalogue=Object.entries(data).map(([key,seeds])=>({bands:key.split(',').map(Number),seeds}));
  }
  function choices(profile){
    return valid(profile)?catalogue.filter(group=>accepts(profile,group.bands)):[];
  }
  // Suggest a supported profile while changing as few specific requests
  // as possible. Prefer to keep the control the player just changed.
  function nearest(profile,edited=-1){
    let best,penalty=Infinity;
    for(const {bands} of catalogue){
      const next=profile.map((v,i)=>v===-1?-1:bands[i]);
      let cost=0;
      next.forEach((v,i)=>{
        if(v!==profile[i])cost+=100+(i===edited?30:0)+Math.abs(ranges[i].indexOf(v)-ranges[i].indexOf(profile[i]));
      });
      if(cost<penalty){penalty=cost;best=next;}
    }
    return best;
  }
  function fromSeed(s){
    const n=Math.floor(Math.sqrt(s.length));
    return {n,cats:Array.from(s.slice(0,n),(c,r)=>r*n+Number(c)),z:Array.from(s.slice(n),Number)};
  }
  function orient(b,mode){
    const {n,z,cats}=b;
    function transform(i){
      let x=i%n,y=Math.floor(i/n);
      if(mode&1)x=n-1-x;
      if(mode&2)y=n-1-y;
      return mode&4?x*n+y:y*n+x;
    }
    const regions=[];
    z.forEach((v,i)=>regions[transform(i)]=v);
    return {n,z:regions,cats:cats.map(transform).sort((a,b)=>a-b)};
  }
  // Move boundary cells without moving an answer or disconnecting a region.
  function reshape(seed,count){
    const b=fromSeed(seed),{cats,z}=b;
    const fixed=new Set(cats);
    for(let k=0;k<count;k++){
      const g=prepare(b),options=[];
      for(const i of g.cells)if(!fixed.has(i)){
        for(const j of g.step[i])if(z[i]!==z[j])options.push([i,z[j]]);
      }
      const move=shuffle(options).find(([i])=>canRemove(g,i));
      if(!move)return null;
      fixed.add(move[0]);z[move[0]]=move[1];
    }
    return b;
  }
  // Sprinkle detached pieces into a fresh layout, or perturb one of the
  // fragmented starters. Leaving cat cells fixed preserves a solution.
  function scatter(b,count,mutate=false){
    if(!b)return null;
    const {n,z,cats}=b,{step,cells,rows}=geometry(n);
    const movable=shuffle(cells.filter(i=>!cats.includes(i)));
    const colors=rows.filter(c=>z.indexOf(c)!==z.lastIndexOf(c));
    for(const i of movable){
      const near=step[i].map(j=>z[j]);
      const local=mutate&&random(2);
      const options=local?near.filter(c=>c!==z[i]):
        colors.filter(c=>c!==z[i]&&!near.includes(c));
      if(!options.length)continue;
      z[i]=choice(options);
      if(!--count)break;
    }
    return b;
  }
  function acceptable(g){
    const sizes=g.groups.slice(g.n*2).map(a=>a.length);
    return Math.max(...sizes)<=g.n*g.n*.36&&sizes.filter(x=>x===1).length<=3;
  }
  function fresh(n,plain){
    const b=grow(geometry(n),plain?1:2);
    return repair(b)?b:null;
  }
  function certify(b,target,filter,previous){
    if(!b||band(4,fragmentation(b))!==target[4]||canonical(b)===previous)return null;
    const g=prepare(b);
    if(!acceptable(g)||alternative(g,new Set(b.cats)))return null;
    const rating=analyze(g);
    if(!rating||!matches(target,rating))return null;
    const labels=shuffle(range(b.n)),result=orient(b,random(8));
    result.z=result.z.map(k=>labels[k]);
    return {...result,rating,level:rating.tier,profile:filter.slice()};
  }
  // Finite search for a fresh partition. For thin bands we can also draw
  // from a verified pool. Never loosen the six bounds to satisfy a request.
  function* generate(filter,previous=''){
    const available=choices(filter);
    if(!available.length)return;
    const group=choice(available);
    const [n,checks,pairs,proof,extra]=group.bands;
    const start=Date.now();
    const raw=proof?2:pairs?10:25;
    for(let k=0;k<raw+28&&Date.now()-start<650;k++){
      let b;
      if(k<raw){
        b=fresh(n,checks===0&&!pairs&&!proof);
        if(extra)b=scatter(b,extra+random(extra>5?4:2));
      }else{
        const seed=choice(group.seeds),moves=1+random(k<raw+12?5:2);
        b=extra?scatter(fromSeed(seed),moves,true):reshape(seed,moves);
      }
      const result=certify(b,group.bands,filter,previous);
      if(result){yield result;return;}
      yield null;
    }
    // All supported bands have at least two distinct base partitions.
    for(const seed of shuffle(group.seeds.slice())){
      const result=certify(fromSeed(seed),group.bands,filter,previous);
      if(result){yield result;return;}
      yield null;
    }
  }
  return {prepare,analyze,canonical,alternative,acceptable,fromSeed,fresh,reshape,scatter,fragmentation,
    weight,discoveryCurve,discoveryBand,usePatterns,ranges,presets,presetId,valid,bands,matches,choices,nearest,generate};
})();
if(typeof module!=='undefined')module.exports=Parks;
