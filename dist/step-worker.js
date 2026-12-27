importScripts('engine.js?v=11','step.js?v=11');
onmessage=({data:{n,z,marks}})=>postMessage(StepSolver.plan({n,z},marks));
