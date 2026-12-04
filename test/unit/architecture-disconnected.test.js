'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {disconnectedIndicators}=require('../../src/modules/architecture-view-core');
test('disconnected indicators distinguish absent incoming and isolated links',()=>{
 const graph={nodes:['entry','used','isolated','self','cycle-a','cycle-b'].map(id=>({id,type:'javascript'})),edges:[{from:'entry',to:'used'},{from:'self',to:'self'},{from:'cycle-a',to:'cycle-b'},{from:'cycle-b',to:'cycle-a'},{from:'missing',to:'isolated'}],unresolved:[{from:'isolated'}],external:[],truncated:true};
 const before=JSON.stringify(graph),r=disconnectedIndicators(graph);
 assert.equal(r.total,3);assert.equal(r.isolated,2);
 assert.deepEqual(r.candidates.map(c=>c.file),['entry','isolated','self']);
 assert.equal(r.candidates[0].classification,'no-detected-incoming');
 assert.equal(r.candidates[1].unresolvedOrExternal,true);
 assert.equal(r.completeness,'unknown');assert.equal(r.scanTruncated,true);
 assert.equal(JSON.stringify(graph),before);
});
test('disconnected display is bounded and empty graph safe',()=>{
 const graph={nodes:Array.from({length:150},(_,i)=>({id:'f'+i})),edges:[],unresolved:[],external:[]};
 const r=disconnectedIndicators(graph);assert.equal(r.total,150);assert.equal(r.candidates.length,100);assert.equal(r.truncated,true);
 assert.equal(disconnectedIndicators({...graph,nodes:[]}).total,0);
});
