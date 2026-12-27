'use strict';
const $=s=>document.querySelector(s);
const grid=$('#grid'), frame=$('#frame'), modal=$('#popup'), message=$('#message');
// A board of size n uses exactly the first n entries. Keep the first seven
// hues distinct, then add only one easily named variant per color family.
const palette=[
  {fill:'#ffacae',name:'red',        zh:'紅'},
  {fill:'#b7dfad',name:'green',      zh:'綠'},
  {fill:'#b8d9fa',name:'blue',       zh:'藍'},
  {fill:'#ffe291',name:'yellow',     zh:'黃'},
  {fill:'#d7c3f2',name:'purple',     zh:'紫'},
  {fill:'#ffc49d',name:'orange',     zh:'橙'},
  {fill:'#9fe1d9',name:'cyan',       zh:'青'},
  {fill:'#ffcdea',name:'pink',       zh:'粉紅'},
  {fill:'#dff9c0',name:'light green',zh:'淺綠'}
];
const useChineseNames=/^(zh|yue)(-|$)/i.test(navigator.language);
function colorName(id){
  const {name,zh}=palette[id];
  return useChineseNames?name+' ('+zh+')':name;
}
const drawIcon=(id,cls='')=>'<svg class="icon '+cls+'" aria-hidden="true"><use href="#'+id+'"/></svg>';
const cat='<img alt="" draggable="false" src="cat.svg">';
const KEY='pawpatch.state.v1', SOUND='pawpatch.sound';
function read(k){try{return localStorage.getItem(k);}catch{return null;}}
function write(k,s){try{localStorage.setItem(k,s);}catch{}}
let board,marks=[],historyStack=[],tiles=[],won=false,loading=false,sound=read(SOUND)!=='off',audio;
let gesture=null, lastTap=null, focusIndex=0,worker=null,loadId=0;
let active=false,elapsed=0,runningFrom=null,previousTime='';
let pending=null;
const widthQuery=matchMedia('(max-width:880px)');
function adapt(){
  const mobile=widthQuery.matches;
  const hero=$('.mascot');
  if(mobile)frame.append(hero);else $('.panel').prepend(hero);
  const touch=mobile||matchMedia('(pointer:coarse)').matches;
  $('#markTip').textContent=touch?'Tap or drag to mark':'Click or drag to mark';
  $('#catTip').textContent=touch?'Double-tap for a cat':'Double-click to find a cat';
  if(board)drawLines();
}
widthQuery.addEventListener('change',adapt);
adapt();
function soundLabel(){
  const el=$('#sound');
  el.innerHTML=drawIcon(sound?'volume':'mute');
  el.title=sound?'Mute sound':'Enable sound';
  el.setAttribute('aria-label',el.title);
}
function sfx(kind){
  if(!sound||!window.AudioContext) return;
  try{
    audio ||= new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
    const osc=audio.createOscillator(),volume=audio.createGain(),t=audio.currentTime;
    const [start,end,dur,level]=({mark:[530,280,.045,.034],erase:[320,170,.045,.03],cat:[440,1000,.16,.075],wrong:[185,80,.19,.055],new:[360,640,.12,.045]})[kind];
    osc.type=kind==='wrong'?'triangle':'sine';
    osc.frequency.setValueAtTime(start,t);osc.frequency.exponentialRampToValueAtTime(end,t+dur*.65);
    volume.gain.setValueAtTime(.0001,t);volume.gain.linearRampToValueAtTime(level,t+.006);volume.gain.exponentialRampToValueAtTime(.0001,t+dur);
    osc.connect(volume);volume.connect(audio.destination);osc.start();osc.stop(t+dur+.02);
  }catch{}
}
soundLabel();
$('#sound').onclick=()=>{sound=!sound;write(SOUND,sound?'on':'off');soundLabel();sfx('mark');};
function timeNow(){return elapsed+(runningFrom===null?0:performance.now()-runningFrom);}
function formatted(ms){
  const sec=Math.floor(ms/1000);
  return [Math.floor(sec/60),sec%60].map(i=>String(i).padStart(2,'0')).join(':');
}
function tick(){
  const t=formatted(timeNow());
  if(t!==previousTime){$('#timer').textContent=t;previousTime=t;}
}
function clock(){
  if(active&&!loading&&!won&&!modal.open&&!document.hidden){
    if(runningFrom===null)runningFrom=performance.now();
  }else{
    elapsed=timeNow();runningFrom=null;
  }
  tick();
}
function begin(){if(!active){active=true;clock();}}
setInterval(tick,250);
function save(){
  if(!board||loading) return;
  write(KEY,JSON.stringify({board,marks,stepInfo,history:historyStack,elapsed:timeNow(),active}));
}
document.addEventListener('visibilitychange',()=>{clock();save();});
window.addEventListener('pagehide',save);
function status(){
  const found=marks.filter(x=>x===2).length;
  $('#count').textContent=found+' / '+board.n;
  $('#undoBtn').disabled=loading||!historyStack.length||(won&&!stepInfo);
  $('#stepBtn').disabled=loading||won||!!planning;
  $('#pauseBtn').disabled=won||loading;
  $('#reset').disabled=loading;
}
function paint(i){
  const state=marks[i],btn=tiles[i];
  btn.innerHTML=state===0?'':state===1?drawIcon('cross','note'):state===2?cat:drawIcon('wrong','error');
  const r=Math.floor(i/board.n)+1,c=i%board.n+1;
  btn.setAttribute('aria-label','Row '+r+', column '+c+', '+colorName(board.z[i])+', '+['empty','pencil mark','cat found','incorrect claim'][state]);
}
function drawLines(){
  const {n,z}=board;
  const step=100, extent=n*step;
  let thin='',thick='';
  function edge(wall,path){if(wall)thick+=path;else thin+=path;}
  for(let i=0;i<n*n;i++){
    const x=i%n,y=(i/n)|0,start='M'+x*step+' '+y*step;
    if(x)edge(z[i]!==z[i-1],start+'v100');
    if(y)edge(z[i]!==z[i-n],start+'h100');
  }
  const stroke=widthQuery.matches?2.45:3.25;
  const path=(d,w,op)=>'<path vector-effect="non-scaling-stroke" stroke-width="'+w+'" opacity="'+op+'" d="'+d+'"/>';
  grid.querySelector('.linework')?.remove();
  grid.insertAdjacentHTML('beforeend','<svg aria-hidden="true" class="linework" viewBox="0 0 '+extent+' '+extent+'">'+path(thin,widthQuery.matches?1:1.25,.42)+path(thick,stroke,1)+'</svg>');
}
const names=['Custom','Easy','Medium','Hard','Expert'];
const titleFor=profile=>names[Parks.presetId(profile)];
const profileLabels=[
  {6:'6 cats · 6×6',7:'7 cats · 7×7',8:'8 cats · 8×8',9:'9 cats · 9×9'},
  {1:'1–3 checks',4:'4–6 checks',7:'7–9 checks',10:'10+ checks'},
  {2:'2 pts',3:'3 pts',4:'4–5 pts',6:'6+ pts'},
  {2:'2 steps',3:'3 steps',4:'4 steps',5:'5 steps',6:'6+ steps'},
  {0:'Connected',1:'1–2 extra',3:'3–5 extra',6:'6–10 extra',11:'11+ extra'},
  {0:'None',1:'Obvious',2:'Guided',3:'Moderate',4:'Obscure',5:'Very obscure'}
];
const fieldNames=['Placements','Common conflicts','Pairs & triples','Proof depth','Fragmentation','Proof discovery'];
// Keep layout at index 4 for existing saves, with the two proof controls together in the UI.
const fieldOrder=[0,1,2,3,5,4];
const discoveryHints=[
  'No proof by contradiction needed.',
  'At most 2',
  'More than 2 and up to 4',
  'More than 4 and up to 7',
  'More than 7 and up to 12',
  'More than 12'
];
function discoveryHint(level){
  if(level===-1)return 'Any number of tries to find a useful starting square.';
  if(level===0)return discoveryHints[0];
  return discoveryHints[level]+' tries on average to find the least obvious proof.';
}
const caption=(i,v)=>v===-1?(i===4?'Unrestricted':'Any'):profileLabels[i][v]??'Off';
const plural=(n,unit)=>n+' '+unit+(n===1?'':'s');
function showProfile(profile,ready){
  const id=Parks.presetId(profile);
  document.querySelectorAll('[data-level]').forEach(btn=>btn.setAttribute('aria-pressed',+btn.dataset.level===id));
  $('#customize').classList.toggle('custom',!id);
  $('#customLabel').textContent=id?'Customize':'Custom';
  $('#customize').disabled=$('#explain').disabled=!ready;
  $('#customize').setAttribute('aria-label',id?'Customize difficulty':'Edit custom difficulty');
  $('#size').textContent=ready?board.n+' × '+board.n:'…';
}
function editProfile(body){
  body.append($('#profileForm').content.cloneNode(true));
  const choices=[];
  body.querySelectorAll('select').forEach((select,j)=>choices[fieldOrder[j]]=select);
  const buttons=body.querySelectorAll('[data-preset]');
  const apply=$('#confirm'),hint=$('#profileHint'),suggest=$('#suggest');
  const initial=board.profile;
  let draft=initial.slice();
  function update(edited=-1){
    const id=Parks.presetId(draft);
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',i+1===id));
    choices.forEach((select,i)=>select.value=String(draft[i]));
    $('#discoveryHelp').textContent=discoveryHint(draft[5]);
    const possible=Parks.choices(draft).length>0;
    const keep=Parks.matches(draft,board.rating);
    apply.disabled=!possible;
    apply.textContent=keep?'Apply':'New puzzle';
    suggest.hidden=possible;
    if(!possible){
      const other=Parks.nearest(draft,edited);
      const changes=other.flatMap((v,i)=>v===draft[i]?[]:[fieldNames[i]+' · '+caption(i,v)]);
      hint.textContent='This combination isn’t available. Closest match changes '+changes.join(' and ')+'.';
      suggest.onclick=()=>{draft=other;update();};
    }else{
      hint.textContent=(id?names[id]+' preset':'Custom profile')+' · '+
        (keep?'This board fits. Your progress stays.':'Applies to a new board.');
    }
  }
  choices.forEach((select,i)=>{
    for(const k of [...Parks.ranges[i],-1])select.add(new Option(caption(i,k),String(k)));
    select.onchange=()=>{
      draft[i]=Number(select.value);
      if(i===3||i===5){
        const other=i===3?5:3;
        if(draft[i]===0)draft[other]=0;
        else if(draft[other]===0)draft[other]=-1;
      }
      update(i);
    };
  });
  buttons.forEach((btn,i)=>btn.onclick=()=>{draft=Parks.presets[i].slice();update();});
  update();
  return ()=>{
    if(!Parks.choices(draft).length)return;
    if(Parks.matches(draft,board.rating)){
      board.profile=draft.slice();
      showProfile(draft,true);
      grid.setAttribute('aria-label',titleFor(draft)+', '+board.n+' by '+board.n+' puzzle');
      save();message.textContent=titleFor(draft)+' profile applied. Current board kept.';
    }else requestBoard(draft);
  };
}
function explainMetric(body){
  const {effort:e,values}=board.rating;
  const {longest,runs,proofs,discovery,pairs,triples,singles}=e;
  const fmt=x=>String(Number(x.toFixed(2)));
  body.classList.add('ratingText');
  const table=document.createElement('dl');
  table.className='breakdown';
  const line=(label,value)=>{
    const a=document.createElement('dt'),b=document.createElement('dd');
    a.textContent=label;b.textContent=value;table.append(a,b);
  };
  const detail=(label,value)=>{
    const p=document.createElement('p'),b=document.createElement('b');
    b.textContent=label;p.append(b,' ',value);body.append(p);
  };
  const extra=values[4];
  const measured=[plural(values[0],'cat'),plural(singles,'check'),values[2]+' pts',
    plural(e.peak,'step'),extra?plural(extra,'extra piece'):'0 · Connected',
    caption(5,Parks.discoveryBand(discovery))+' · '+fmt(discovery)];
  fieldOrder.forEach(i=>line(fieldNames[i],values[i]||i===4?measured[i]:'None'));
  body.append(table);
  if(extra)detail((board.n+extra)+' pieces in '+board.n+' colors',
    'Each color has one cat across all its pieces. Only shared edges connect cells.');
  if(!e.score){
    detail('Forced placements only','Each cat follows from a row, column or color with one position left.');
  }else{
    const work=[];
    if(singles)work.push(plural(singles,'common conflict'));
    if(pairs)work.push(plural(pairs,'pair'));
    if(triples)work.push(plural(triples,'triple'));
    if(proofs.length)work.push(fmt(e.successWork+e.failedWork)+' expected proof steps');
    detail('Reasoning effort · '+fmt(e.score)+(e.score===1?' point':' points'),
      work.join(', ')+'. A check costs 1 point, a pair 2 and a triple 3. Forced cats outside proofs are free.');
    if(proofs.length){
      detail('Proof discovery · '+fmt(discovery)+' tries',
        'The highest average number of tries to find a useful start. Squares stand out when their color, row or column has few options left. Color gets twice the weight.');
      detail('Proofs in order',proofs.map(p=>plural(p.depth,'step')+' ('+fmt(p.attempts)+' tries)').join(' · ')+
        '. Length counts the trial cat and each forced placement up to the contradiction.');
      detail('Expected proof work',fmt(e.successWork)+' steps in successful trials and '+fmt(e.failedWork)+
        ' in unsuccessful ones. Each costs 1 point.');
      const more=document.createElement('details');
      more.className='proofDetails';
      const summary=document.createElement('summary');
      summary.textContent='How discovery is estimated';
      more.append(summary);
      const intro=document.createElement('p');
      intro.textContent='When other techniques stall, count the remaining options in each square’s color (C), row (R) and column (K). Try squares without repeating, with weights of 2/C³ + 1/R³ + 1/K³.';
      const legend=document.createElement('p');
      legend.textContent='A trial stops when it stalls, reaches a contradiction or hits the step limit. The highlighted limit minimizes the expected total steps. The route follows the most likely successful start within that limit.';
      more.append(intro,legend);
      proofs.forEach((p,j)=>{
        const table=document.createElement('table');
        table.createCaption().textContent='Proof '+(j+1);
        const headings=table.createTHead().insertRow();
        for(const text of ['Step limit','Avg. tries','Avg. work']){
          const th=document.createElement('th');
          th.scope='col';th.textContent=text;headings.append(th);
        }
        const rows=table.createTBody();
        for(const point of p.curve){
          const row=rows.insertRow(),chosen=point.limit===p.limit;
          if(chosen)row.className='chosen';
          row.insertCell().textContent=point.limit+(chosen?' ✓':'');
          row.insertCell().textContent=fmt(point.attempts);
          row.insertCell().textContent=fmt(point.expected);
        }
        more.append(table);
      });
      body.append(more);
    }
    detail('Checks before a forced cat',runs.map(k=>plural(k,'check')).join(', then ')+'. Each proof counts as one check. The longest run adds '+plural(Math.max(0,longest-1),'point')+' for checks after the first.');
  }
  const note=document.createElement('p');
  note.className='ratingFoot';
  note.textContent='Stats describe one route from the empty board. One step plans from your current marks and can take a different route.';
  body.append(note);
}
function render(){
  const {n,z}=board;
  grid.replaceChildren();
  grid.style.setProperty('--n',n);
  grid.setAttribute('aria-label',titleFor(board.profile)+', '+n+' by '+n+' puzzle');
  focusIndex=0;
  tiles=z.map((color,i)=>{
    const btn=document.createElement('button');
    btn.className='square';btn.style.backgroundColor=palette[color].fill;
    btn.tabIndex=i?-1:0;btn.dataset.i=i;
    grid.append(btn);
    return btn;
  });
  marks.forEach((_,i)=>paint(i));
  drawLines();
  showProfile(board.profile,true);
  highlight();
  status();clock();
}
function install(b,fromSave=null){
  // Older saves had one target for a whole level. Retain the partition
  // and every move, and initialize its new profile from the actual route.
  if(fromSave||!b.rating)b.rating=Parks.analyze(b);
  if(!b.rating)throw Error('Unrated puzzle');
  // Pre-fragmentation profiles always requested connected colors, even
  // when every reasoning control was a wildcard.
  if(Array.isArray(b.profile)&&b.profile.length===4)b.profile=[...b.profile,0];
  if(Array.isArray(b.profile)&&b.profile.length===5)b.profile.push(b.profile[3]===0?0:-1);
  if(!Parks.choices(b.profile).length||!Parks.matches(b.profile,b.rating)){
    b.profile=Parks.bands(b.rating.values);
    if(!Parks.choices(b.profile).length)b.profile=[b.n,-1,-1,-1,b.profile[4],-1];
  }
  delete b.target;
  b.level=b.rating.tier;
  stopPlanning();route=null;stepInfo=fromSave?.stepInfo||null;
  board=b;loading=false;gesture=lastTap=null;active=!!fromSave?.active;
  elapsed=fromSave?.elapsed||0;runningFrom=null;
  marks=fromSave?.marks||Array(b.n*b.n).fill(0);
  historyStack=fromSave?.history||[];
  won=b.cats.every(i=>marks[i]===2);
  $('.veil').hidden=true;
  $('#new').disabled=false;
  grid.inert=false;
  render();save();
  message.textContent=titleFor(b.profile)+' puzzle ready. '+b.n+' cats.';
}
function generate(profile){
  if(!Parks.choices(profile).length)return;
  stopPlanning();
  const id=++loadId;
  if(worker)worker.terminate();
  loading=true;clock();lastTap=null;
  grid.inert=true;
  if(board)status();
  showProfile(profile,false);
  $('#new').disabled=$('#reset').disabled=$('#pauseBtn').disabled=true;
  const show=()=>{if(loading&&id===loadId)$('.veil').hidden=false;};
  if(!board)show();else setTimeout(show,220);
  const previous=board?Parks.canonical(board):'';
  function receive(b){
    if(id!==loadId)return;
    if(b&&Parks.matches(profile,b.rating)){install(b);return;}
    loading=false;
    $('.veil').hidden=true;
    if(board){
      grid.inert=false;
      $('#new').disabled=false;
      render();
    }
    openDialog('unavailable',profile);
  }
  function fallback(){
    const attempts=Parks.generate(profile,previous);
    function chunk(){
      if(id!==loadId)return;
      const start=performance.now();
      do{
        const {done,value}=attempts.next();
        if(done||value){receive(value);return;}
      }while(performance.now()-start<12);
      setTimeout(chunk,0);
    }
    chunk();
  }
  try{
    const w=worker=new Worker('maker.js?v=11');
    w.onmessage=e=>{w.terminate();receive(e.data);};
    w.onerror=e=>{e.preventDefault();w.terminate();if(id===loadId)fallback();};
    w.postMessage({profile,previous});
  }catch{fallback();}
}
// Keep a route only while the board and every mark still match the exact
// state it starts from. Editing or undoing cancels any pending computation.
let planning=null,route=null,stepInfo=null;
const locationOf=i=>'R'+(Math.floor(i/board.n)+1)+'C'+(i%board.n+1);
function unitName(u){
  const {n}=board;
  if(u<n)return 'row '+(u+1);
  if(u<2*n)return 'column '+(u-n+1);
  return 'the '+colorName(u-2*n)+' group';
}
const stepTitles={place:'Forced cat',common:'Common conflict',pair:'Pair',triple:'Triple',proof:'Contradiction',repair:'Note corrected'};
function summaryOf({kind,cells}){
  const at=locationOf(cells[0]);
  if(kind==='place')return (won?'All cats found!':'Forced cat')+' · '+at;
  if(kind==='repair')return 'Note cleared · '+at;
  if(kind==='proof')return 'Contradiction · '+at;
  return stepTitles[kind]+' · '+cells.length+' crossed out';
}
function describeStep(body){
  const {kind,cells,unit,options,sources,targets,chain,causes,empty,counts,remaining}=stepInfo;
  const first=locationOf(cells[0]);
  const join=items=>items.length<2?items[0]:items.slice(0,-1).join(', ')+' and '+items.at(-1);
  const paragraph=(text,cls='')=>{
    const p=document.createElement('p');
    p.className=cls;p.textContent=text;body.append(p);
  };
  body.classList.add('ratingText');
  if(kind==='repair'){
    paragraph('The note at '+first+' ruled out the only valid solution. I cleared just that note and left the square empty.');
  }else if(kind==='place'){
    paragraph('Only '+first+' was still possible in '+unitName(unit)+', so the cat goes there. Your other notes stay as they were.');
  }else{
    if(kind==='common'){
      paragraph('The only choices for '+unitName(unit)+' are '+join(options.map(locationOf))+'.');
      const {groups}=Parks.prepare(board);
      const shared=groups.findIndex(a=>[...options,...cells].every(i=>a.includes(i)));
      if(shared>=0){
        paragraph('Every choice uses '+unitName(shared)+', so no other cat can go there.');
      }else{
        paragraph('A cat in any highlighted square would block all of those choices by sharing a row, column or color, or by touching them diagonally.');
      }
    }else if(kind==='proof'){
      // Saved hints from earlier releases only contain the proof itself.
      if(counts){
        const [c,r,k]=counts;
        const heading=document.createElement('b');
        heading.textContent='Why try '+first+'?';
        body.append(heading);
        paragraph('Before this step, the only options in '+unitName(unit)+' were '+join(options.map(locationOf))+'.');
        paragraph('This square had '+c+' options in its color, '+r+' in its row and '+k+' in its column. Small groups stand out, especially colors.');
      }
      paragraph('Suppose there were a cat at '+first+'.');
      for(let j=1;j<chain.length;j++){
        paragraph('Then '+locationOf(chain[j])+' is the only option in '+unitName(causes[j])+'.');
      }
      paragraph('That leaves no place for a cat in '+unitName(empty)+'. The trial at '+first+' must be wrong.');
    }else{
      paragraph('The cats in '+join(sources.map(unitName))+' must occupy '+join(targets.map(unitName))+'. That reserves all '+sources.length+' places for those cats, ruling out the highlighted squares.');
    }
    paragraph('Crossed out '+join(cells.map(locationOf))+'.','changedList');
  }
  paragraph(remaining?plural(remaining,'step')+' left on this route. Each press places one cat, makes one deduction or clears one conflicting note. The solver tries a contradiction only when direct deductions run out.':'This was the final step. All cats found!','ratingFoot');
}
function showStep(){
  $('#legend').classList.toggle('showStep',!!(planning||stepInfo));
  $('#thinking').hidden=!planning;
  $('#reason').hidden=!!planning||!stepInfo;
  $('#stepSummary').textContent=stepInfo?summaryOf(stepInfo):'';
  $('#stepBtn').disabled=loading||won||!!planning;
  $('#stepBtn').setAttribute('aria-busy',String(!!planning));
}
function stopPlanning(){
  if(!planning)return;
  planning.worker?.terminate();
  planning=null;
  showStep();
}
function clearStep(){
  stopPlanning();
  if(!stepInfo)return;
  for(const i of stepInfo.cells){
    tiles[i].classList.remove('assisted');
    tiles[i].removeAttribute('aria-description');
  }
  stepInfo=null;
  showStep();
}
function highlight(){
  if(stepInfo)for(const i of stepInfo.cells){
    tiles[i].classList.add('assisted');
    tiles[i].setAttribute('aria-description','Changed by the last solver step');
  }
  showStep();
}
function takeStep(){
  if(loading||planning||won||gesture||modal.open||!board)return;
  lastTap=null;begin();
  const job=planning={board,state:marks.join('')};
  showStep();
  function apply(steps){
    if(planning!==job)return;
    stopPlanning();
    if(job.board!==board||job.state!==marks.join('')||loading||won||gesture||modal.open)return;
    if(!steps?.length){openDialog('noStep');return;}
    const move=steps[0];
    const value=move.kind==='repair'?0:move.kind==='place'?2:1;
    clearStep();
    const changes=move.cells.map(i=>[i,marks[i]]);
    for(const i of move.cells){marks[i]=value;paint(i);}
    stepInfo={...move,remaining:steps.length-1};
    route={board,state:marks.join(''),steps:steps.slice(1)};
    won=marks.filter(x=>x===2).length===board.n;
    highlight();clock();commit(changes);
    const positions=summaryOf(move).includes(locationOf(move.cells[0]))?'':' '+move.cells.map(locationOf).join(', ')+'.';
    message.textContent=summaryOf(move)+'.'+positions+' Choose Why for details.';
    sfx(['erase','mark','cat'][value]);
  }
  if(route?.board===board&&route.state===job.state){
    apply(route.steps);
    return;
  }
  const input={n:board.n,z:board.z,marks:marks.slice()};
  function fallback(){
    job.worker?.terminate();
    setTimeout(()=>{
      if(job!==planning)return;
      let steps;
      try{steps=StepSolver.plan(input,input.marks);}catch{steps=null;}
      apply(steps);
    },0);
  }
  try{
    const w=job.worker=new Worker('step-worker.js?v=12');
    w.onmessage=e=>apply(e.data);
    w.onerror=e=>{e.preventDefault();fallback();};
    w.postMessage(input);
  }catch{fallback();}
}
function commit(changes){
  if(changes.length){
    historyStack.push(changes);if(historyStack.length>150)historyStack.shift();
  }
  status();save();
}
function undo(){
  if(loading||!historyStack.length||(won&&!stepInfo)||gesture)return;
  lastTap=null;clearStep();route=null;
  if(won){won=false;clock();}
  for(const [i,x] of historyStack.pop()){marks[i]=x;paint(i);}
  sfx('erase');status();save();message.textContent='Last move undone.';
}
function check(i,prior=null){
  if(loading||won||marks[i]===2)return;
  clearStep();begin();lastTap=null;
  let before=marks[i];
  if(prior?.changes?.length && historyStack.at(-1)===prior.changes){
    before=historyStack.pop()[0][1];
  }
  const good=board.cats.includes(i);
  marks[i]=good?2:3;paint(i);sfx(good?'cat':'wrong');
  message.textContent=good?'You found a cat!':'No cat here. Tap to clear the red cross.';
  won=board.cats.every(j=>marks[j]===2);
  clock();commit(before===marks[i]?[]:[[i,before]]);
  if(won){
    const current=board;
    setTimeout(()=>{
      if(won&&current===board&&!loading&&!modal.open)openDialog('win');
    },420);
  }
}
function note(g,i){
  if(i<0||marks[i]===2||g.visited.has(i))return;
  g.visited.add(i);
  // A drag painting notes never overwrites checked mistakes. Erasing may clear them.
  if(marks[i]===g.target||(marks[i]===3&&g.target===1))return;
  clearStep();
  g.changes.push([i,marks[i]]);marks[i]=g.target;paint(i);
}
function setFocus(i,move){
  tiles[focusIndex].tabIndex=-1;
  tiles[i].tabIndex=0;focusIndex=i;
  if(move)tiles[i].focus({preventScroll:true});
}
function at(x,y,rect){
  const n=board.n;
  const c=Math.floor((x-rect.left)*n/rect.width),r=Math.floor((y-rect.top)*n/rect.height);
  return c>=0&&r>=0&&c<n&&r<n?r*n+c:-1;
}
function startPointer(e){
  if(e.button!==0||gesture||!e.isPrimary||!board||loading||won||modal.open)return;
  const rect=grid.getBoundingClientRect(),i=at(e.clientX,e.clientY,rect);
  if(i<0)return;
  stopPlanning();
  e.preventDefault();grid.setPointerCapture(e.pointerId);begin();setFocus(i,false);
  const prev=lastTap;
  lastTap=null;
  const second=prev&&prev.i===i&&prev.type===e.pointerType&&performance.now()-prev.time<(e.pointerType==="mouse"?475:360);
  gesture={id:e.pointerId,start:i,rect,x:e.clientX,y:e.clientY,visited:new Set(),changes:[],
    prior:second?prev:null,drag:false,target:marks[i]===1||marks[i]===3?0:1};
  if(!second) note(gesture,i);
}
function sweep(e){
  const g=gesture;
  if(!g||g.id!==e.pointerId)return;
  const i=at(e.clientX,e.clientY,g.rect);
  if(!g.drag&&i!==g.start){
    g.drag=true;
    if(g.prior){g.prior=null;note(g,g.start);}
  }
  if(g.drag){
    // Interpolate samples so quick drags also reach intermediate cells.
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    const k=Math.max(1,Math.ceil(Math.hypot(dx,dy)*board.n*4/g.rect.width));
    for(let t=1;t<=k;t++)note(g,at(g.x+dx*t/k,g.y+dy*t/k,g.rect));
  }
  g.x=e.clientX;g.y=e.clientY;
}
function endPointer(e){
  if(!gesture||gesture.id!==e.pointerId)return;
  if(e.type==='pointerup')sweep(e);
  const g=gesture;gesture=null;
  if(e.type==='pointerup'&&!g.drag&&g.prior){
    check(g.start,g.prior);
  }else{
    if(!g.drag&&e.type==='pointerup')lastTap={i:g.start,type:e.pointerType,time:performance.now(),changes:g.changes};
    if(g.changes.length)sfx(g.target?'mark':'erase');
    commit(g.changes);
  }
}
grid.addEventListener('pointerdown',startPointer);
grid.addEventListener('pointermove',sweep);
for(const evt of ['pointerup','pointercancel','lostpointercapture'])grid.addEventListener(evt,endPointer);
grid.addEventListener('contextmenu',e=>e.preventDefault());
grid.addEventListener('dblclick',e=>e.preventDefault());
function keyMark(i){
  begin();lastTap=null;
  const g={target:marks[i]===1||marks[i]===3?0:1,changes:[],visited:new Set()};
  note(g,i);commit(g.changes);
}
grid.addEventListener('click',e=>{
  if(e.detail===0&&e.target.closest('.square')&&!won&&!loading)keyMark(Number(e.target.closest('.square').dataset.i));
});
grid.addEventListener('keydown',e=>{
  if(loading||gesture||!board)return;
  const n=board.n,i=Number(e.target.dataset.i);
  if(!Number.isInteger(i))return;
  const keys={ArrowUp:i>=n?i-n:i,ArrowDown:i+n<n*n?i+n:i,ArrowLeft:i%n?i-1:i,ArrowRight:i%n<n-1?i+1:i};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();setFocus(keys[e.key],true);}
  if(e.key===' '||e.key==='Enter'){
    e.preventDefault();if(!won&&!e.repeat)e.key===' '?keyMark(i):check(i);
  }
});
document.addEventListener('keydown',e=>{
  if(!modal.open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}
});
function dismiss(){
  if(!modal.open)return;
  pending=null;modal.close();grid.classList.remove('conceal');clock();save();
}
function openDialog(kind,profile=board?.profile){
  if(modal.open||gesture)return;
  stopPlanning();
  lastTap=null;
  const name=profile?titleFor(profile):'';
  const copy={
    rules:['How to play','','Got it'],
    pause:['Game paused','Your cats will wait for you.','Resume'],
    reset:['Restart puzzle?','Clear your notes, found cats and timer on this board.','Restart'],
    change:['New '+name.toLowerCase()+' puzzle?','This will replace your current board and progress.','New puzzle'],
    profile:['Difficulty profile','','Apply'],
    reason:[stepTitles[stepInfo?.kind],'','Got it'],
    noStep:['No step available','The solver couldn’t find a route. Your board is unchanged.','Got it'],
    rating:['Board stats','','Got it'],
    unavailable:['No match found','Please try another profile. Your saved puzzle is unchanged.','Got it'],
    win:['All cats found!',name+' · '+formatted(elapsed),'Next puzzle']
  }[kind];
  modal.dataset.mode=kind;
  $('#heading').textContent=copy[0];
  const body=$('#bodyText');body.textContent=copy[1];
  body.classList.remove('ratingText');
  if(kind==='rating')explainMetric(body);
  if(kind==='reason')describeStep(body);
  if(kind==='rules')body.append($('#guide').content.cloneNode(true));
  if(kind==='pause')grid.classList.add('conceal');
  $('#cancel').hidden=!['reset','change','win','profile'].includes(kind);
  $('#cancel').textContent=kind==='win'?'View board':'Cancel';
  $('#confirm').disabled=false;
  $('#confirm').textContent=copy[2];
  pending=kind==='profile'?editProfile(body):()=>{
    if(kind==='reset')install(board);
    if(kind==='win'||kind==='change'){sfx('new');generate(profile);}
  };
  modal.showModal();modal.scrollTop=0;clock();
  (kind==='profile'?$('#close'):$('#confirm')).focus({preventScroll:true});
}
$('#close').onclick=$('#cancel').onclick=dismiss;
modal.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
modal.addEventListener('click',e=>{
  const b=modal.getBoundingClientRect();
  if(e.target===modal&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))dismiss();
});
$('#confirm').onclick=()=>{const action=pending;dismiss();action?.();};
$('#rules').onclick=()=>openDialog('rules');
$('#pauseBtn').onclick=()=>openDialog('pause');
$('#stepBtn').onclick=takeStep;
$('#reason').onclick=()=>openDialog('reason');
$('#undoBtn').onclick=undo;
$('#reset').onclick=()=>{if(active&&!won)openDialog('reset');else install(board);};
function requestBoard(profile){
  if(gesture)return;
  if(board&&!won&&marks.some(Boolean)&&!loading)openDialog('change',profile);
  else{sfx('new');generate(profile);}
}
$('#explain').onclick=()=>openDialog('rating');
$('#customize').onclick=()=>openDialog('profile');
$('#new').onclick=()=>requestBoard(board.profile);
document.querySelectorAll('[data-level]').forEach(btn=>btn.onclick=()=>{
  const l=Number(btn.dataset.level);
  if(!board||Parks.presetId(board.profile)!==l||loading||won)requestBoard(Parks.presets[l-1]);
});
let restored=false;
try{
  const stored=JSON.parse(read(KEY)),b=stored?.board;
  if(b&&Parks.ranges[0].includes(b.n)&&b.z?.length===b.n**2&&b.cats?.length===b.n&&stored.marks.length===b.n**2){
    install(b,stored);restored=true;
  }
}catch{}
if(!restored)generate(Parks.presets[1]);
