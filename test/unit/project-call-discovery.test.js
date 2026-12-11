'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const {discoverProjectCalls}=require('../../src/modules/project-call-discovery');
test('bounded sequential calls and incomplete coverage',async()=>{
 const graph={nodes:Array.from({length:20},(_,i)=>({id:'f'+i+'.ts',type:'typescript'}))};
 const r=await discoverProjectCalls(graph,async(file,opts)=>opts.relationship?{status:'available',relationships:Array.from({length:30},()=>({file,name:'callee'}))}:{status:'available',documentVersion:1,symbols:Array.from({length:6},()=>({kind:11,name:'caller'}))},()=>true);
 assert.equal(r.queried,24);assert.equal(r.attempted,6);assert.equal(r.relationships.length,480);assert.equal(r.truncated,true);assert.equal(r.completeness,'unknown');
});
test('cancelled discovery does not start provider requests',async()=>{
 const r=await discoverProjectCalls({nodes:[{id:'a.ts',type:'typescript'}]},async()=>{throw Error('unexpected request');},()=>false);
 assert.equal(r.status,'cancelled');assert.equal(r.attempted,0);
});

test('call projection preserves overloads and unresolved targets, filters by file',()=>{
 const {projectCallGraph,projectCallSemantic}=require('../../src/modules/project-call-discovery');
 const range=line=>({start:{line,character:0},end:{line,character:1}});
 const sample={relationships:[{sourceFile:'a.ts',sourceName:'f',sourceRange:range(1),targetFile:'b.ts',targetName:'g',targetRange:range(2)},{sourceFile:'a.ts',sourceName:'f',sourceRange:range(3),targetFile:null,targetName:'unknown'}]};
 const base={entities:[{id:'a',kind:'FILE',path:'a.ts'},{id:'b',kind:'FILE',path:'b.ts'}],relationships:[],unresolved:[],completeness:{}};
 const overlay=projectCallSemantic(base,sample);
 const all=projectCallGraph(overlay);assert.equal(all.nodes.length,4);assert.equal(all.edges.length,2);assert.equal(projectCallGraph(overlay,'b.ts').edges.length,1);assert.equal(projectCallGraph(overlay,'missing.ts').edges.length,0);assert.equal(all.completeness,'unknown');
});

test('canonical sampled overlay retains recursive calls and unresolved endpoints without mutating base',()=>{
 const {projectCallSemantic}=require('../../src/modules/project-call-discovery');
 const base={entities:[{id:'a',kind:'FILE',path:'a.ts'}],relationships:[],unresolved:[],completeness:{}};
 const range={start:{line:1,character:0},end:{line:1,character:1}};
 const source={sourceFile:'a.ts',sourceName:'f',sourceRange:range};
 const overlay=projectCallSemantic(base,{relationships:[{...source,targetFile:'a.ts',targetName:'f',targetRange:range},{...source,targetFile:'outside.ts',targetName:'g',targetRange:range}]});
 const call=overlay.relationships.find(e=>e.kind==='CALLS');assert.equal(call.source,call.target);assert.equal(overlay.unresolved.length,1);assert.equal(base.entities.length,1);assert.equal(base.relationships.length,0);assert.equal(overlay.completeness.semanticCompleteness,'unknown');
});
