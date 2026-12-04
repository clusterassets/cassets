'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {discover}=require('../../src/modules/architecture-core');
const {frameworkSignals}=require('../../src/modules/intelligence-core');
test('framework evidence uses shared rules and admitted exact entry targets',()=>{
 const pkg={dependencies:{react:'1',next:'1'},scripts:{test:'vitest run'},main:'./src/a.js',module:'../outside.js',types:'./missing.d.ts'};
 const r=discover({'app/package.json':JSON.stringify(pkg),'app/src/a.js':'','app/tsconfig.json':'{}','app/next.config.js':'','broken/package.json':'{','pyproject.toml':'fastapi'}).configuration;
 assert.equal(frameworkSignals(pkg,'').vitest,true);
 assert.ok(r.signals.some(s=>s.name==='react'&&s.file==='app/package.json'));
 assert.ok(r.signals.some(s=>s.name==='typescript'&&s.file==='app/tsconfig.json'));
 assert.ok(r.signals.some(s=>s.name==='fastapi'));
 assert.deepEqual(r.entries,[{file:'app/package.json',target:'app/src/a.js',field:'main'}]);
 assert.equal(r.completeness,'unknown');
});
test('configuration lists are bounded and malformed manifests tolerated',()=>{
 const files=Object.fromEntries(Array.from({length:110},(_,i)=>['p'+i+'/package.json','{"dependencies":{"react":"1"}}']));
 const r=discover(files).configuration;
 assert.equal(r.signalCount,110);assert.equal(r.signals.length,100);
 assert.equal(r.configCount,110);assert.equal(r.configs.length,100);
 assert.equal(discover({'package.json':'null'}).configuration.signalCount,0);
});
