importScripts('engine.js?v=5','patterns.js?v=5');
onmessage=({data:{profile,previous}})=>{
  for(const board of Parks.generate(profile,previous)){
    if(board){postMessage(board);return;}
  }
  postMessage(null);
};
