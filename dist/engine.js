// Pawpatch • Connected partitions and one-star placements.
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
  // Independent human-style grader. No planted placement is passed in.
  function analyze(g){
    const {n,cells,row,col,z,groups}=g;
    const hits=cells.map(i=>cells.filter(j=>i!==j && (row[i]===row[j]||col[i]===col[j]||z[i]===z[j]||g.diag[i].includes(j))));
    const conflict=hits.map(a=>new Set(a));
    const live=new Set(cells);
    const rounds=[];
    // Breadth-first search over productive forced placements. A trial starts
    // with one hypothetical cat. The first empty unit is a shortest proof.
    // Ignore already propagated singles and merge identical candidate sets.
    function shortestProofs(){
      const frontier=[];
      for(const i of live){
        if(!hits[i].some(j=>live.has(j)))continue;
        const pool=new Set(live);
        for(const j of hits[i])pool.delete(j);
        frontier.push({i,pool});
      }
      const seen=new Set(),ruledOut=new Set();
      let layer=frontier;
      for(let depth=1;layer.length;depth++){
        const next=[];
        for(const {i,pool} of layer){
          if(ruledOut.has(i))continue;
          const forced=new Set();
          for(const group of groups){
            let only=-1;
            for(const j of group)if(pool.has(j)){
              if(only>=0){only=-2;break;}
              only=j;
            }
            if(only===-1){ruledOut.add(i);break;}
            if(only>=0)forced.add(only);
          }
          if(ruledOut.size)continue;
          for(const j of forced){
            const after=new Set(pool);
            for(const k of hits[j])after.delete(k);
            if(after.size===pool.size)continue;
            const key=i+':'+Array.from(after).join(',');
            if(seen.has(key))continue;
            seen.add(key);
            next.push({i,pool:after});
          }
        }
        if(ruledOut.size)return {depth,ruledOut};
        layer=next;
      }
      return null;
    }
    // Within each round all deductions read exactly the same position.
    // Never turn a scan through a list of cells into a chain of zero cost.
    while(live.size>n){
      const domains=groups.map(a=>a.filter(i=>live.has(i)));
      if(domains.some(a=>!a.length))return null;
      const drop=new Set();
      for(const a of domains) if(a.length===1){
        for(const j of hits[a[0]])if(live.has(j))drop.add(j);
      }
      if(drop.size){
        for(const i of drop)live.delete(i);
        rounds.push({tier:1,removed:drop.size});
        continue;
      }
      // An option attacked by every position of one unit is impossible.
      let tier=2,depth=0;
      for(const a of domains){
        for(const j of hits[a[0]]) if(live.has(j)&&a.every(i=>conflict[i].has(j))) drop.add(j);
      }
      if(!drop.size){
        tier=3;
        // Hall pairs and triples in every pair of unit families.
        const families=[row,col,z];
        for(let f=0;f<3;f++) for(let h=0;h<3;h++) if(f!==h){
          const src=families[f],dst=families[h];
          const masks=g.rows.map(k=>domains[f*n+k].reduce((a,i)=>a|(1<<dst[i]),0));
          const ids=g.rows.filter(k=>domains[f*n+k].length>1);
          function reserve(a,b,c=-1){
            const mask=masks[a]|masks[b]|(c<0?0:masks[c]);
            let m=mask,count=0;
            while(m){m&=m-1;count++;}
            if(count!==(c<0?2:3))return;
            for(const i of live) if((mask&(1<<dst[i])) && src[i]!==a&&src[i]!==b&&src[i]!==c) drop.add(i);
          }
          for(const a of ids)for(const b of ids)if(b>a){
            reserve(a,b);
            for(const c of ids)if(c>b)reserve(a,b,c);
          }
        }
      }
      if(!drop.size){
        tier=4;
        const result=shortestProofs();
        if(!result)return null;
        depth=result.depth;
        for(const i of result.ruledOut)drop.add(i);
      }
      rounds.push({tier,depth,removed:drop.size});
      for(const i of drop)live.delete(i);
    }
    if(live.size!==n)return null;
    const tier=Math.max(...rounds.map(r=>r.tier));
    const depths=rounds.filter(r=>r.tier===4).map(r=>r.depth);
    return {tier,rounds:rounds.length,depth:Math.max(0,...depths),depths,
            counts:[1,2,3,4].map(t=>rounds.filter(r=>r.tier===t).length)};
  }
  function rate(g){return analyze(g)?.tier||0;}
  // The endpoints of each range collect the lower and upper tails. A 0
  // target mixes all lengths, retaining the original random mode.
  const lengths=[[],[2,3,4,5],[4,5,6,7,8,9],[6,7,8,9,10,11],[2,3,4,5,6]];
  function band(rating){
    const keys=lengths[rating.tier],value=rating.tier===4?rating.depth:rating.rounds;
    return Math.max(keys[0],Math.min(value,keys.at(-1)));
  }
  let patterns={};
  function usePatterns(data){patterns=data;}
  function fromSeed(s){
    const cols=Array.from(s.slice(0,9),Number);
    return {n:9,cats:cols.map((c,r)=>r*9+c),z:Array.from(s.slice(9),Number)};
  }
  // Long proofs are rare after unconstrained region growth. Perturb a
  // previously generated partition near the requested depth, using actual
  // boundary changes, not just colors or symmetries. Each edited cell is
  // moved only once, contains no planted cat, and leaves its donor connected.
  function reshape(seed){
    const b=fromSeed(seed),{n,cats,z}=b;
    const fixed=new Set(cats);
    const count=2+random(6);
    for(let k=0;k<count;k++){
      const g=prepare(b),options=[];
      for(const i of g.cells) if(!fixed.has(i)){
        for(const j of g.step[i])if(z[i]!==z[j])options.push([i,z[j]]);
      }
      const move=shuffle(options).find(([i])=>canRemove(g,i));
      if(!move)return null;
      fixed.add(move[0]);z[move[0]]=move[1];
    }
    const flipX=random(2),flipY=random(2),transpose=random(2);
    function transform(i){
      let x=i%n,y=Math.floor(i/n);
      if(flipX)x=n-1-x;
      if(flipY)y=n-1-y;
      return transpose?x*n+y:y*n+x;
    }
    const regions=[];
    z.forEach((v,i)=>regions[transform(i)]=v);
    return {n,z:regions,cats:cats.map(transform).sort((a,b)=>a-b)};
  }
  function attempt(level,target=0){
    const n=level+5;
    const guided=level===4&&target>=3&&patterns[target]?.length&&random(5)!==0;
    let board,g;
    if(guided){
      let seeds=patterns[target];
      if(target>3&&random(5)===0)seeds=patterns[target-1]||seeds;
      board=reshape(choice(seeds));
      if(!board)return null;
      g=prepare(board);
      if(alternative(g,new Set(board.cats)))return null;
    }else{
      board=grow(geometry(n),level);
      g=repair(board);
      if(!g)return null;
    }
    const sizes=g.groups.slice(n*2).map(a=>a.length);
    if(Math.max(...sizes)>n*n*0.32 || sizes.filter(x=>x===1).length>(level===1?2:1))return null;
    if(level===2&&Math.min(...sizes)===1)return null;
    const rating=analyze(g);
    if(!rating||rating.tier!==level||(target&&band(rating)!==target))return null;
    const labels=shuffle(range(n));
    return {n,z:board.z.map(k=>labels[k]),cats:board.cats,level,rating,target};
  }
  return {attempt,prepare,rate,analyze,alternative,canRemove,lengths,band,usePatterns,fromSeed};
})();
if(typeof module!=='undefined') module.exports=Parks;
