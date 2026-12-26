importScripts('engine.js?v=6','patterns.js?v=6');
onmessage=({data:{profile,previous}})=>{
  for(const board of Parks.generate(profile,previous)){
    if(board){postMessage(board);return;}
  }
  postMessage(null);
};
