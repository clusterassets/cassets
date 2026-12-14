'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {diagnose}=require('../../src/modules/workspace-doctor');
const {buildGuide}=require('../../src/modules/onboarding');
test('failed probe is not a confirmed missing tool',()=>{const r=diagnose({}, {}, {checks:[{id:'npm',label:'npm',required:true,available:false,reason:'Node project',command:'npm'}]});assert.equal(r.diagnostics[0].severity,'warning');assert.match(r.diagnostics[0].title,/not verified/);});
test('standalone graph does not imply monorepo or unchecked readiness',()=>{const r=buildGuide('root',{node:true,packageManager:'npm'},{runtime:{}},null,{detected:true,scope:'root-package-only',packages:[{}]});assert.equal(r.monorepo,false);assert.equal(r.ready,false);});
test('unsupported manager does not produce suggested commands',()=>{const r=buildGuide('root',{node:true,packageManager:'unknown'},{runtime:{}},{ready:false},null);assert.deepEqual(r.commands,[]);});
