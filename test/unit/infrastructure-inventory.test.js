'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {discover}=require('../../src/modules/architecture-core');
test('infrastructure inventory uses admitted declarations only',()=>{
 const graph=discover({'Dockerfile':'FROM scratch','compose.yaml':'services: {}','infra/main.tf':'','k8s/app.yaml':'apiVersion: apps/v1\nkind: Deployment','ordinary.yaml':'name: example','src/app.ts':''});
 assert.equal(graph.configuration.infrastructureCount,4);
 assert.deepEqual(graph.configuration.infrastructure.map(i=>i.kind).sort(),['compose','dockerfile','kubernetes-candidate','terraform']);
 assert.ok(graph.configuration.infrastructure.every(i=>i.completeness==='unknown'));
});
test('infrastructure inventory is bounded with total count',()=>{
 const files=Object.fromEntries(Array.from({length:120},(_,i)=>['infra/'+i+'.tf','']));
 const c=discover(files).configuration;
 assert.equal(c.infrastructureCount,120);
 assert.equal(c.infrastructure.length,100);
});
