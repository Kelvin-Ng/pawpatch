importScripts('engine.js?v=11','patterns.js?v=11');
onmessage=({data:{profile,previous}})=>{
  for(const board of Parks.generate(profile,previous)){
    if(board){postMessage(board);return;}
  }
  postMessage(null);
};
