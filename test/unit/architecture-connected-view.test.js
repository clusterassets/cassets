'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {layout}=require('../../src/modules/architecture-visual-core');
test('overall graph retains connected components and excludes isolated files',()=>{
 const nodes=['a','b','c','d','isolated'].map(id=>({id,type:'typescript'}));
 const edges=[{from:'a',to:'b',kind:'import'},{from:'c',to:'d',kind:'import'},{from:'a',to:'missing',kind:'import'}];
 const graph={nodes,edges};const view=layout(graph,'');
 assert.deepEqual(view.nodes.map(n=>n.id),['a','b','c','d']);assert.deepEqual(view.edges,edges.slice(0,2));assert.equal(graph.nodes.length,5);
 assert.equal(layout(graph,'isolated').nodes.length,1);
});
test('overall graph stays bounded and has no dangling displayed edges',()=>{
 const nodes=Array.from({length:200},(_,i)=>({id:String(i),type:'typescript'}));
 const edges=nodes.slice(1).map(n=>({from:'0',to:n.id,kind:'import'}));
 const view=layout({nodes,edges},'');const ids=new Set(view.nodes.map(n=>n.id));
 assert.ok(ids.size<=90);assert.ok(view.edges.length<=180);assert.ok(view.truncated);assert.ok(view.edges.every(e=>ids.has(e.from)&&ids.has(e.to)));
});

test('connected components occupy separate vertical bands',()=>{
 const nodes=['a','b','c','d'].map(id=>({id,type:'typescript'}));
 const edges=[{from:'a',to:'b',kind:'import'},{from:'c',to:'d',kind:'import'}];
 const v=layout({nodes,edges},'');const n=Object.fromEntries(v.nodes.map(n=>[n.id,n]));
 assert.ok(n.b.x>n.a.x);assert.ok(n.d.x>n.c.x);assert.ok(n.c.y>n.a.y+n.a.height);
});
