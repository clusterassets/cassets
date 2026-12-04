'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {engineeringMetrics}=require('../../src/modules/architecture-view-core');
const graph=(ids,pairs,truncated=false)=>({nodes:ids.map(id=>({id})),edges:pairs.map(([from,to])=>({from,to})),truncated});
test('unique pairs, SCC groups, self links, isolated files and dangling edges',()=>{
 const g=graph(['a','b','c','d','e'],[['a','b'],['a','b'],['b','a'],['b','c'],['c','c'],['x','a']],true);
 const before=JSON.stringify(g), m=engineeringMetrics(g);
 assert.equal(m.uniquePairs,4);
 assert.equal(m.cycleGroups,2);
 assert.equal(m.cyclicFiles,3);
 assert.deepEqual(m.cycles,[{size:2,files:['a','b']},{size:1,files:['c']}]);
 assert.equal(m.topFanOut[0].file,'b');
 assert.equal(m.topFanIn[0].file,'c');
 assert.equal(m.scanTruncated,true);
 assert.equal(m.completeness,'unknown');
 assert.equal(JSON.stringify(g),before);
});
test('empty and long acyclic graphs remain bounded',()=>{
 assert.equal(engineeringMetrics(graph([],[])).cycleGroups,0);
 const ids=Array.from({length:1000},(_,i)=>String(i).padStart(4,'0'));
 const m=engineeringMetrics(graph(ids,ids.slice(1).map((id,i)=>[ids[i],id])));
 assert.equal(m.uniquePairs,999);
 assert.equal(m.cycleGroups,0);
 assert.equal(m.topFanIn.length,20);
 assert.equal(m.topFanOut.length,20);
});
