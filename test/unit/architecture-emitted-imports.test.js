'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {discover}=require('../../src/modules/architecture-core');
test('explicit emitted extensions resolve to admitted TypeScript source',()=>{
 const graph=discover({'src/main.ts':"import './service.js';\nimport './module.mjs';\nimport './missing.js';",'src/service.ts':'','src/module.mts':''});
 assert.deepEqual(graph.edges.map(e=>e.to).sort(),['src/module.mts','src/service.ts']);
 assert.equal(graph.unresolved.length,1);
});
test('JavaScript imports retain existing exact resolution',()=>{
 const graph=discover({'main.js':"import './service.js';",'service.js':'','service.ts':''});
 assert.equal(graph.edges[0].to,'service.js');
});
