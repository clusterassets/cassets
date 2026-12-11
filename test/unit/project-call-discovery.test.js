'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const {discoverProjectCalls}=require('../../src/modules/project-call-discovery');
test('bounded sequential calls and incomplete coverage',async()=>{
 const graph={nodes:Array.from({length:20},(_,i)=>({id:'f'+i+'.ts',type:'typescript'}))};
 const r=await discoverProjectCalls(graph,async(file,opts)=>opts.relationship?{status:'available',relationships:Array.from({length:30},()=>({file,name:'callee'}))}:{status:'available',documentVersion:1,symbols:Array.from({length:6},()=>({kind:11,name:'caller'}))},()=>true);
 assert.equal(r.queried,24);assert.equal(r.attempted,3);assert.equal(r.relationships.length,480);assert.equal(r.truncated,true);assert.equal(r.completeness,'unknown');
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

test('canonical call filters combine file, component and relationship',()=>{
 const {projectCallGraph,projectCallSemantic}=require('../../src/modules/project-call-discovery');
 const base={entities:[{id:'a',kind:'FILE',path:'src/a.ts'},{id:'b',kind:'FILE',path:'lib/b.ts'}],relationships:[],unresolved:[],completeness:{}};
 const range={start:{line:0,character:0},end:{line:0,character:1}};
 const source={sourceFile:'src/a.ts',sourceName:'f',sourceRange:range,documentVersion:2};
 const overlay=projectCallSemantic(base,{relationships:[{...source,targetFile:'src/a.ts',targetName:'f',targetRange:range},{...source,targetFile:'lib/b.ts',targetName:'g',targetRange:range},{...source,targetName:'unknown'}]});
 assert.equal(projectCallGraph(overlay,'','recursive','src').edges.length,1);
 assert.equal(projectCallGraph(overlay,'','unresolved','lib').edges.length,0);
 assert.equal(projectCallGraph(overlay,'lib/b.ts','resolved','src').edges.length,1);
 assert.equal(projectCallGraph(overlay,'','resolved').edges.length,2);
 const nodes=projectCallGraph(overlay).nodes;
 assert.equal(nodes.find(n=>n.name==='f').documentVersion,2);
 assert.equal(nodes.find(n=>n.name==='g').documentVersion,undefined);
});
test('navigation rejects missing or stale versions and invalid ranges',()=>{
 const {validCallNavigation}=require('../../src/modules/project-call-discovery');
 const doc={version:2,lineCount:1,lineAt:()=>({text:'abc'})};
 const node={documentVersion:2,range:{start:{line:0,character:0},end:{line:0,character:3}}};
 assert.equal(validCallNavigation(node,doc),true);
 assert.equal(validCallNavigation({...node,documentVersion:1},doc),false);
 assert.equal(validCallNavigation({...node,documentVersion:undefined},doc),false);
 assert.equal(validCallNavigation({...node,range:{start:node.range.end,end:node.range.start}},doc),false);
 assert.equal(validCallNavigation({...node,range:{start:node.range.start,end:{line:0,character:4}}},doc),false);
});

test('incoming discovery shares budget and normalizes caller direction',async()=>{
 const range={start:{line:0,character:0},end:{line:0,character:1}};
 const r=await discoverProjectCalls({nodes:[{id:'a.ts',type:'typescript'}]},async(file,opts)=>opts.relationship?{status:'available',relationships:[{file:'b.ts',name:'peer',targetRange:range}]}:{status:'available',documentVersion:7,symbols:[{kind:11,name:'f',selectionRange:range}]},()=>true);
 assert.equal(r.queried,2);
 assert.equal(r.relationships[1].sourceFile,'b.ts');
 assert.equal(r.relationships[1].targetFile,'a.ts');
 assert.equal(r.relationships[1].targetDocumentVersion,7);
 assert.equal(r.relationships[1].documentVersion,undefined);
});
test('exact endpoint pairs reconcile and unresolved incoming caller is retained',()=>{
 const {projectCallGraph,projectCallSemantic}=require('../../src/modules/project-call-discovery');
 const base={entities:[{id:'a',kind:'FILE',path:'a.ts'},{id:'b',kind:'FILE',path:'b.ts'}],relationships:[],unresolved:[],completeness:{}};
 const range={start:{line:0,character:0},end:{line:0,character:1}};
 const edge={sourceFile:'a.ts',sourceName:'f',sourceRange:range,targetFile:'b.ts',targetName:'g',targetRange:range};
 const overlay=projectCallSemantic(base,{relationships:[{...edge,documentVersion:2},{...edge,targetDocumentVersion:3},{...edge,sourceFile:null,sourceName:'external',targetDocumentVersion:3}]});
 const graph=projectCallGraph(overlay);
 assert.equal(graph.edges.length,2);
 assert.equal(graph.nodes.find(n=>n.name==='g').documentVersion,3);
 assert.equal(graph.nodes.find(n=>n.name==='f').documentVersion,2);
 assert.equal(graph.edges.find(e=>e.kind==='unresolved call').from,graph.nodes.find(n=>n.name==='external').id);
});

test('provider timeout and unavailable snapshot report incomplete coverage',async()=>{
 const graph={nodes:[{id:'a.ts',type:'typescript'}]};
 for(const status of ['timeout','busy','unavailable']){
  const r=await discoverProjectCalls(graph,async()=>({status}),()=>true);
  assert.equal(r.truncated,true);assert.equal(r.queried,0);
 }
});
test('cancellation during provider response discards late evidence',async()=>{
 let active=true;
 const r=await discoverProjectCalls({nodes:[{id:'a.ts',type:'typescript'}]},async(file,opts)=>{
  if(opts.relationship){active=false;return {status:'available',relationships:[{name:'late'}]};}
  return {status:'available',documentVersion:1,symbols:[{kind:11,name:'f'}]};
 },()=>active);
 assert.equal(r.status,'cancelled');assert.equal(r.relationships.length,0);assert.equal(r.outgoing,1);assert.equal(r.incoming,0);
});
test('canonical range identity ignores property order and rejects reversed ranges',()=>{
 const {projectCallSemantic,projectCallGraph}=require('../../src/modules/project-call-discovery');
 const base={entities:[{id:'a',kind:'FILE',path:'a.ts'}],relationships:[],unresolved:[],completeness:{}};
 const a={start:{line:0,character:0},end:{line:0,character:1}};
 const b={end:{character:1,line:0},start:{character:0,line:0}};
 const edge={sourceFile:'a.ts',sourceName:'f',sourceRange:a,targetFile:'a.ts',targetName:'f',targetRange:b};
 const graph=projectCallGraph(projectCallSemantic(base,{relationships:[edge,{...edge,targetRange:{start:a.end,end:a.start}}]}));
 assert.equal(graph.edges.filter(e=>e.from===e.to).length,1);
 assert.equal(graph.edges.filter(e=>e.kind==='unresolved call').length,1);
});
