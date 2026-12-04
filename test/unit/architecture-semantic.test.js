'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {discover,projectIntelligence,projectSemantic}=require('../../src/modules/architecture-core');
test('live semantic overlay preserves base and does not invent target symbols or scanned hashes',()=>{
  const base=projectIntelligence(discover({'a.js':'function a(){}','b.js':'function b(){}'}),'root');
  const range={start:{line:0,character:0},end:{line:0,character:1}};
  const snapshot={status:'available',file:'a.js',documentVersion:2,symbols:[{name:'a',kind:11,range,selectionRange:range,parent:null}]};
  const response={status:'available',file:'a.js',documentVersion:2,relationships:[{kind:'outgoing',file:'b.js',callsiteFile:'a.js',callsites:[range],targetRange:range},{kind:'outgoing',file:null,callsiteFile:'a.js',callsites:[range],targetRange:range}]};
  const out=projectSemantic(base,snapshot,0,response);
  assert.equal(base.entities.length,2);
  assert.equal(out.entities.length,3);
  assert.equal(out.entities[2].contentHash,null);
  assert.equal(out.relationships.at(-1).target,base.entities.find(e=>e.path==='b.js').id);
  assert.equal(out.relationships.at(-1).evidence.contentHash,null);
  assert.equal(out.unresolved.at(-1).resolution,'unresolved');
  assert.deepEqual(out,projectSemantic(base,snapshot,0,response));
  assert.equal(projectSemantic(base,snapshot,0,{...response,documentVersion:1}).relationships.length,base.relationships.length+1);
});
