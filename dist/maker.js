importScripts('engine.js?v=4','patterns.js?v=4');
onmessage=({data:{profile,previous}})=>{
  for(const board of Parks.generate(profile,previous)){
    if(board){postMessage(board);return;}
  }
  postMessage(null);
};
