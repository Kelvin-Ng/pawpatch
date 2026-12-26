importScripts('engine.js');
onmessage=({data:{level}})=>{
  let board;
  do { board=Parks.attempt(level); } while(!board);
  postMessage(board);
};
