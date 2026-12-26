// Pawpatch • Connected partitions and one-star placements.
// A marker in column p[r] of each row covers its row, column and region once.
const Parks = (() => {
  const random = k => Math.floor(Math.random()*k);
  const choice = a => a[random(a.length)];
  const range = n => Array.from({length:n},(_,i)=>i);
  function shuffle(a){
    for(let i=a.length-1;i;i--){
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
  function rate(g){
    const {n,cells,row,col,z,groups}=g;
    const hits=cells.map(i=>cells.filter(j=>i!==j && (row[i]===row[j]||col[i]===col[j]||z[i]===z[j]||g.diag[i].includes(j))));
    const conflict=hits.map(a=>new Set(a));
    const live=new Set(cells);
    let tier=1;
    // Forced singles to a fixed point. An empty domain is a contradiction.
    function singles(pool){
      let changed;
      do{
        changed=false;
        for(const group of groups){
          let only=-1;
          for(const i of group) if(pool.has(i)){
            if(only>=0){only=-2;break;}
            only=i;
          }
          if(only===-1) return false;
          if(only>=0) for(const j of hits[only]) if(pool.delete(j)) changed=true;
        }
      }while(changed);
      return true;
    }
    while(live.size>n){
      if(!singles(live)) return 0;
      if(live.size===n) break;
      const domains=groups.map(a=>a.filter(i=>live.has(i)));
      // An option attacked by every position of one unit is impossible.
      tier=Math.max(tier,2);
      const drop=new Set();
      for(const a of domains){
        for(const j of hits[a[0]]) if(live.has(j)&&a.every(i=>conflict[i].has(j))) drop.add(j);
      }
      if(!drop.size){
        tier=Math.max(tier,3);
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
        for(const i of live){
          const trial=new Set(live);
          for(const j of hits[i]) trial.delete(j);
          if(!singles(trial)) drop.add(i);
        }
      }
      if(!drop.size) return 0;
      for(const i of drop)live.delete(i);
    }
    return tier;
  }
  function attempt(level){
    const n=level+5,board=grow(geometry(n),level);
    const g=repair(board);
    if(!g) return null;
    const sizes=g.groups.slice(n*2).map(a=>a.length);
    if(Math.max(...sizes)>n*n*0.32 || sizes.filter(x=>x===1).length>(level===1?2:1))return null;
    if(level===2&&Math.min(...sizes)===1) return null;
    if(rate(g)!==level) return null;
    // Assign a fresh color permutation, independent of the seed row.
    const labels=shuffle(range(n));
    return {n,z:board.z.map(k=>labels[k]),cats:board.cats,level};
  }
  return {attempt,prepare,rate,alternative,canRemove};
})();
if(typeof module!=='undefined') module.exports=Parks;
