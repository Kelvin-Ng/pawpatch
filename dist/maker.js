importScripts('engine.js?v=3','patterns.js');
onmessage=({data:{level,target}})=>{
  let board;
  do { board=Parks.attempt(level,target); } while(!board);
  postMessage(board);
};
