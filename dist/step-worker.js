importScripts('engine.js?v=6','step.js?v=6');
onmessage=({data:{n,z,marks}})=>postMessage(StepSolver.plan({n,z},marks));
