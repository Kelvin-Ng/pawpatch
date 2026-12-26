'use strict';
const $=s=>document.querySelector(s);
const grid=$('#grid'), frame=$('#frame'), modal=$('#popup'), message=$('#message');
const levels=['','Easy','Medium','Hard','Expert'];
const palette=['#ffbcbd','#b7dfad','#b8d9fa','#ffe291','#d7c3f2','#ffc49d','#9fe1d9','#efbadd','#d9e994'];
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
  write(KEY,JSON.stringify({board,marks,history:historyStack,elapsed:timeNow(),active}));
}
document.addEventListener('visibilitychange',()=>{clock();save();});
window.addEventListener('pagehide',save);
function status(){
  const found=marks.filter(x=>x===2).length;
  $('#count').textContent=found+' / '+board.n;
  $('#undoBtn').disabled=loading||!historyStack.length||won;
  $('#pauseBtn').disabled=won||loading;
  $('#reset').disabled=loading;
}
function paint(i){
  const state=marks[i],btn=tiles[i];
  btn.innerHTML=state===0?'':state===1?drawIcon('cross','note'):state===2?cat:drawIcon('wrong','error');
  const r=Math.floor(i/board.n)+1,c=i%board.n+1;
  btn.setAttribute('aria-label','Row '+r+', column '+c+', region '+(board.z[i]+1)+', '+['empty','pencil mark','cat found','incorrect claim'][state]);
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
// Legacy round targets have different units. Keep the existing Expert
// preference and give the two new score filters their own storage keys.
function preferenceKey(level){
  return level===4?'pawpatch.length.4':'pawpatch.effort.'+level;
}
function targetFor(level){
  if(level===1)return 0;
  const value=Number(read(preferenceKey(level)));
  return Parks.targets[level].includes(value)?value:0;
}
function filterLabel(level,target){
  const proof=level===4;
  if(!target)return proof?'Any depth':'Any score';
  const options=Parks.targets[level],upper=options[options.indexOf(target)+1];
  const range=!upper?target+'+':upper===target+1?String(target):
    target===1?'≤'+(upper-1):target+'–'+(upper-1);
  return range+(proof?' steps':range==='1'?' pt':' pts');
}
function measured(b){
  if(b.level===1)return '';
  if(b.level===4)return b.rating.depth+' steps';
  const points=b.rating.effort.score;
  return points+(points===1?' pt':' pts');
}
function metricName(level){
  return level===4?'Proof depth':'Effort score';
}
function showMetric(level,target,current){
  const picker=$('#length');
  $('.depthRow').hidden=level===1;
  picker.replaceChildren();
  picker.disabled=$('#explain').disabled=level===1||!current;
  if(level===1)return;
  const label=metricName(level);
  $('#metric').textContent=label;
  $('#explain').setAttribute('aria-label','How '+label.toLowerCase()+' is measured');
  for(const k of [0,...Parks.targets[level]]){
    const caption=(k||target||!current)?filterLabel(level,k):'Any · '+measured(current);
    picker.add(new Option(caption,String(k)));
  }
  picker.value=String(target);
}
function explainMetric(body){
  const {rating,level}=board;
  const detail=(heading,description)=>{
    const box=document.createElement('p');
    const title=document.createElement('b');
    title.textContent=heading;
    box.append(title,' ',description);
    body.append(box);
  };
  body.classList.add('ratingText');
  if(level===4){
    detail('This board needs '+measured(board)+' at its hardest point.',
      'The solver tries each possible cat when ordinary deductions stall. It uses the shortest contradiction available, then checks for ordinary deductions again.');
    detail('What counts as a step?', 'Count the assumed cat, then each forced cat until a row, column or color runs out of spaces. An assumption followed by two forced cats takes three steps.');
    detail('Proof lengths in solve order',rating.depths.join(' · ')+' steps. The longest sets the depth.');
  }else{
    const {singles,pairs,triples,longest,runs,score}=rating.effort;
    const totals=document.createElement('dl');
    totals.className='breakdown';
    function line(label,points){
      const k=document.createElement('dt'),v=document.createElement('dd');
      k.textContent=label;
      v.textContent=points+(points===1?' pt':' pts');
      totals.append(k,v);
    }
    function checks(n,type,weight){
      if(n)line(n+' '+type+(n===1?'':'s')+(weight===1?'':' × '+weight),n*weight);
    }
    checks(singles,'single check',1);
    checks(pairs,'pair',2);
    checks(triples,'triple',3);
    line('Longest run ('+longest+(longest===1?' check)':' checks)'),longest-1);
    line(levels[level]+' total',score);
    body.append(totals);
    detail('One check at a time',
      'A single check of a row, column or color costs 1 point, however many cells it rules out.'+
      (level===3?' When those checks stall, the solver looks for pairs (2 points) or triples (3 points).':''));
    const sequence=runs.map(n=>n+(n===1?' check':' checks')).join(', then ');
    detail('Runs on this board',
      'The solver used '+sequence+'. Each run ends when a cat becomes certain. Forced cats are free. The longest run adds 1 point per check after the first.');
  }
  const note=document.createElement('p');
  note.className='ratingFoot';
  note.textContent=level===4?'Choose Any depth to mix proof lengths. Your route may differ.':
    'The solver compares routes and keeps the lowest score it finds. Choose Any score to mix all ranges.';
  body.append(note);
}
function render(){
  const {n,z,level}=board;
  grid.replaceChildren();
  grid.style.setProperty('--n',n);
  grid.setAttribute('aria-label',levels[level]+', '+n+' by '+n+' puzzle');
  focusIndex=0;
  tiles=z.map((color,i)=>{
    const btn=document.createElement('button');
    btn.className='square';btn.style.backgroundColor=palette[color];
    btn.tabIndex=i?-1:0;btn.dataset.i=i;
    grid.append(btn);
    return btn;
  });
  marks.forEach((_,i)=>paint(i));
  drawLines();
  $('#size').textContent=n+' × '+n;
  showMetric(level,board.target,board);
  document.querySelectorAll('[data-level]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.level)===level));
  status();clock();
}
function install(b,fromSave=null){
  // Regrade saved boards in place. A former round target is never a
  // score target, even when those two numbers happen to coincide.
  const oldRounds=b.level<4&&!b.rating?.effort;
  if(fromSave||!b.rating)b.rating=Parks.analyze(Parks.prepare(b));
  if(!b.rating)throw Error('Unrated puzzle');
  if(oldRounds||!b.target||Parks.band(b.rating)!==b.target)b.target=0;
  if(b.level!==1)write(preferenceKey(b.level),String(b.target));
  board=b;loading=false;gesture=lastTap=null;active=!!fromSave?.active;
  elapsed=fromSave?.elapsed||0;runningFrom=null;
  marks=fromSave?.marks||Array(b.n*b.n).fill(0);
  historyStack=fromSave?.history||[];
  won=b.cats.every(i=>marks[i]===2);
  $('.veil').hidden=true;
  $('#new').disabled=false;
  grid.inert=false;
  render();save();
  message.textContent=levels[b.level]+' puzzle ready.'+(b.level===1?'':' '+measured(b)+'.');
}
function generate(level,target=targetFor(level)){
  const id=++loadId;
  if(worker)worker.terminate();
  loading=true;clock();lastTap=null;
  grid.inert=true;
  if(board)status();
  showMetric(level,target,null);
  $('#new').disabled=$('#reset').disabled=$('#pauseBtn').disabled=true;
  document.querySelectorAll('[data-level]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.level)===level));
  const show=()=>{if(loading&&id===loadId)$('.veil').hidden=false;};
  if(!board)show();else setTimeout(show,220);
  function receive(b){
    if(id!==loadId)return;
    if(board&&board.level===level&&b.z.every((v,i)=>b.z.indexOf(v)===board.z.indexOf(board.z[i]))){
      generate(level,target);return;
    }
    install(b);
  }
  // Use idle slices on browsers with workers disabled.
  function fallback(){
    function chunk(){
      if(id!==loadId)return;
      const start=performance.now();
      do{ const b=Parks.attempt(level,target); if(b){receive(b);return;} }while(performance.now()-start<12);
      setTimeout(chunk,0);
    }
    chunk();
  }
  try{
    const w=worker=new Worker('maker.js?v=3');
    w.onmessage=e=>{w.terminate();receive(e.data);};
    w.onerror=e=>{e.preventDefault();w.terminate();if(id===loadId)fallback();};
    w.postMessage({level,target});
  }catch{fallback();}
}
function commit(changes){
  if(changes.length){
    historyStack.push(changes);if(historyStack.length>150)historyStack.shift();
  }
  status();save();
}
function undo(){
  if(loading||!historyStack.length||won||gesture)return;
  lastTap=null;
  for(const [i,x] of historyStack.pop()){marks[i]=x;paint(i);}
  sfx('erase');status();save();
}
function check(i,prior=null){
  if(loading||won||marks[i]===2)return;
  begin();lastTap=null;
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
function openDialog(kind,level=board?.level,target=board?.target||0){
  if(modal.open||gesture)return;
  lastTap=null;
  const copy={
    rules:['How to play','','Got it'],
    pause:['Game paused','Your cats will wait for you.','Resume'],
    reset:['Restart puzzle?','Clear your notes, found cats and timer on this board.','Restart'],
    change:['New '+levels[level]?.toLowerCase()+' puzzle?',(target?filterLabel(level,target)+' · ':'')+'This will replace your current board and progress.','New puzzle'],
    rating:[metricName(board?.level),'','Got it'],
    win:['All cats found!',[levels[board?.level],board&&measured(board),formatted(elapsed)].filter(Boolean).join(' · '),'Next puzzle']
  }[kind];
  $('#heading').textContent=copy[0];
  const body=$('#bodyText');body.textContent=copy[1];
  body.classList.remove('ratingText');
  if(kind==='rating')explainMetric(body);
  if(kind==='rules')body.append($('#guide').content.cloneNode(true));
  if(kind==='pause')grid.classList.add('conceal');
  $('#cancel').hidden=!['reset','change','win'].includes(kind);
  $('#cancel').textContent=kind==='win'?'View board':'Cancel';
  $('#confirm').textContent=copy[2];
  pending=()=>{
    if(kind==='reset')install(board);
    if(kind==='win'||kind==='change'){sfx('new');generate(level||board.level,target);}
  };
  modal.showModal();clock();$('#confirm').focus({preventScroll:true});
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
$('#undoBtn').onclick=undo;
$('#reset').onclick=()=>{if(active&&!won)openDialog('reset');else install(board);};
function requestBoard(level,target=targetFor(level)){
  if(gesture)return;
  if(board&&!won&&marks.some(Boolean)&&!loading)openDialog('change',level,target);
  else{sfx('new');generate(level,target);}
}
$('#explain').onclick=()=>openDialog('rating');
$('#length').onchange=e=>{
  if(!board||loading)return;
  const next=Number(e.target.value);
  e.target.value=String(board.target);
  if(next===board.target)return;
  // If the board already qualifies, keep the player's progress and just
  // change the filter used by New puzzle and Next puzzle.
  if(!next||Parks.band(board.rating)===next){
    board.target=next;
    write(preferenceKey(board.level),String(next));
    showMetric(board.level,next,board);save();
    message.textContent='Filter updated. Current board kept.';
  }else requestBoard(board.level,next);
};
$('#new').onclick=()=>requestBoard(board.level,board.target);
document.querySelectorAll('[data-level]').forEach(btn=>btn.onclick=()=>{
  const l=Number(btn.dataset.level);
  if(board?.level!==l||loading||won)requestBoard(l);
});
let restored=false;
try{
  const stored=JSON.parse(read(KEY));
  if(stored&&stored.board?.n===stored.board?.level+5&&stored.marks.length===stored.board.n**2){
    install(stored.board,stored);restored=true;
  }
}catch{}
if(!restored)generate(2);
