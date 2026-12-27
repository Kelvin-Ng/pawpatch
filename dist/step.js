// One edge in a solving route is one placement or one logical elimination.
// Placements cannot be skipped. Closing under forced cats while searching
// lets us minimize eliminations among the allowed deductions. Each cat
// is still its own step when we return the route to the player.
const StepSolver=(()=>{
  function plan({n,z},marks){
    const g=Parks.prepare({n,z});
    const {cells,groups,units,diag,row,col,rows}=g;
    const bit=cells.map(i=>1n<<BigInt(i));
    const mask=indices=>indices.reduce((a,i)=>a|bit[i],0n);
    const index=new Map(bit.map((b,i)=>[b,i]));
    const all=mask(cells),lines=groups.map(mask);
    const hits=cells.map(i=>(units[i].reduce((a,u)=>a|lines[u],mask(diag[i])))^bit[i]);
    const single=m=>m!==0n&&!(m&(m-1n));
    const list=m=>{
      const out=[];
      for(;m;m&=m-1n)out.push(index.get(m&-m));
      return out;
    };
    const size=m=>{
      let count=0;
      for(;m;m&=m-1n)count++;
      return count;
    };
    const found=mask(cells.filter(i=>marks[i]===2));
    let base=all;
    for(const i of cells){
      if(marks[i]===3)base&=~bit[i];
      if(marks[i]===2)base&=~hits[i];
    }
    if((base&found)!==found)return null;
    const notes=mask(cells.filter(i=>marks[i]===1));
    const start=base&~notes;
    // Validate notes only on request. Find a completion using the public
    // constraints, without reading the generated answer or the initial rating.
    function possible(live){
      const allowed=groups.map(a=>a.filter(i=>live&bit[i]));
      return Parks.alternative({...g,groups:allowed},new Set());
    }
    const repairs=[];
    let initial=start;
    if(!possible(start)){
      // Every erroneously crossed-out cat must be restored once. Solve
      // with confirmed facts only to identify which notes need correction.
      const witness=possible(base);
      if(!witness)return null;
      for(const i of witness)if(notes&bit[i]){
        repairs.push({kind:'repair',cells:[i]});
        initial|=bit[i];
      }
    }
    const family=[row,col,z];
    // Precompute the cell masks for all subsets of rows, columns or colors.
    const sets=[];
    for(let f=0;f<3;f++)for(let h=0;h<3;h++)if(f!==h){
      const unit=rows.map(k=>f*n+k);
      const masks=rows.map(k=>1<<k);
      const targets=family[h].map(k=>masks[k]);
      const unions=[0n];
      for(let k=1;k<1<<n;k++)unions[k]=unions[k&(k-1)]|lines[h*n+31-Math.clz32(k&-k)];
      sets.push({unit,targets,unions,h});
    }
    // Collapse forced placements during search. Record them separately
    // when replaying the chosen route, including the very last cat.
    function close(live,placed=0n,trail=null){
      do{
        let changed=false;
        for(let u=0;u<lines.length;u++){
          const domain=live&lines[u];
          if(!domain)return 0n;
          if(!single(domain))continue;
          const i=index.get(domain);
          if(trail&&!(placed&domain)){
            placed|=domain;
            trail.push({kind:'place',cells:[i],unit:u});
          }
          if(live&hits[i]){live&=~hits[i];changed=true;}
        }
        if(!changed)return live;
      }while(live);
      return 0n;
    }
    function actions(live){
      const domains=lines.map(m=>m&live);
      const options=domains.map(list);
      const moves=[];
      function add(m,kind,info){
        if(!m)return;
        moves.push({remove:m,kind,...info});
      }
      for(let u=0;u<domains.length;u++)if(options[u].length>1){
        let shared=live;
        for(const i of options[u])shared&=hits[i];
        if(shared)add(shared,'common',{unit:u,options:options[u]});
      }
      for(const {unit,targets,unions,h} of sets){
        const ids=unit.filter(u=>options[u].length>1);
        const masks=unit.map(u=>options[u].reduce((v,i)=>v|targets[i],0));
        function reserve(a,b,c=-1){
          const target=masks[a%n]|masks[b%n]|(c<0?0:masks[c%n]);
          const k=c<0?2:3;
          let m=target;
          for(let t=0;t<k;t++){
            if(!m)return;
            m&=m-1;
          }
          if(m)return;
          const remove=live&unions[target]&~(lines[a]|lines[b]|(c<0?0n:lines[c]));
          if(remove)add(remove,k===2?'pair':'triple',{
            sources:k===2?[a,b]:[a,b,c],targets:rows.filter(j=>target&(1<<j)).map(j=>h*n+j)
          });
        }
        for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
          reserve(ids[i],ids[j]);
          for(let k=j+1;k<ids.length;k++)reserve(ids[i],ids[j],ids[k]);
        }
      }
      if(!moves.length){
        // A trial is useful exactly when propagating forced cats empties a
        // unit. A forced choice remains forced or becomes impossible as
        // options shrink, so this cheap test needs no branching. Rank starts
        // BEFORE searching for short proofs, using the current domains.
        let frontier=[],best=0;
        for(const i of list(live)){
          if(!(hits[i]&live))continue;
          const [r,k,c]=units[i].map(u=>options[u].length);
          const weight=Parks.weight(c,r,k);
          if(weight<best-1e-12)continue;
          const pool=live&~hits[i];
          if(close(pool))continue;
          if(weight>best+1e-12)frontier=[];
          best=Math.max(best,weight);
          frontier.push({pool,chain:[i]});
        }
        // Among equally noticeable starts, keep the shortest witnesses.
        const seen=new Set(),ruledOut=new Set();
        while(frontier.length&&!moves.length){
          const next=[];
          for(const {pool,chain} of frontier){
            if(ruledOut.has(chain[0]))continue;
            let forced=0n;
            for(let u=0;u<lines.length;u++){
              const domain=pool&lines[u];
              if(!domain){
                ruledOut.add(chain[0]);
                add(bit[chain[0]],'proof',{chain,empty:u});
                break;
              }
              if(single(domain))forced|=domain;
            }
            if(moves.length)continue;
            for(const i of list(forced)){
              const after=pool&~hits[i];
              if(after===pool)continue;
              const key=(after<<7n)|BigInt(chain[0]);
              if(seen.has(key))continue;
              seen.add(key);
              next.push({pool:after,chain:[...chain,i]});
            }
          }
          frontier=next;
        }
      }
      // Coalesce moves reaching exactly the same state, preferring a
      // direct conflict over a larger reservation on ties.
      const branches=new Map();
      for(const move of moves){
        const next=close(live&~move.remove);
        if(!branches.has(next))branches.set(next,{...move,next,left:size(next)});
      }
      return [...branches.values()].sort((a,b)=>a.left-b.left);
    }
    const first=close(initial);
    if(!first)return null;
    const cache=new Map();
    // Each edge strictly decreases the live candidate set. Iterative
    // deepening minimizes eliminations subject to the trial preference.
    function search(live,limit){
      if(size(live)===n)return [];
      if(!limit)return null;
      let entry=cache.get(live);
      if(!entry){
        entry={branches:actions(live),failed:0};
        cache.set(live,entry);
      }
      if(entry.failed>=limit)return null;
      for(const move of entry.branches){
        const rest=search(move.next,limit-1);
        if(rest)return [move,...rest];
      }
      entry.failed=limit;
      return null;
    }
    let route;
    for(let d=0;d<=size(first)-n;d++){
      route=search(first,d);
      if(route)break;
    }
    if(!route)return null;
    const steps=repairs.slice();
    let placed=found,live=initial;
    for(const move of [...route,null]){
      const offset=steps.length;
      live=close(live,placed,steps);
      for(let j=offset;j<steps.length;j++)placed|=bit[steps[j].cells[0]];
      if(move){
        const {remove,next,left,...meta}=move;
        if(meta.kind==='proof'){
          // Save the evidence before the cross changes the live counts.
          const [r,k,c]=units[meta.chain[0]];
          const counts=[c,r,k].map(u=>size(lines[u]&live));
          const focus=counts.indexOf(Math.min(...counts));
          meta.unit=[c,r,k][focus];
          meta.options=list(lines[meta.unit]&live);
          meta.counts=counts;
          let pool=live;
          meta.causes=meta.chain.map((i,k)=>{
            const u=k?units[i].find(u=>(pool&lines[u])===bit[i]):null;
            pool&=~hits[i];
            return u;
          });
        }
        steps.push({...meta,cells:list(remove)});
        live&=~remove;
      }
    }
    return steps;
  }
  return {plan};
})();
if(typeof module!=='undefined')module.exports=StepSolver;
