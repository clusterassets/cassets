'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {checkCommand}=require('../../src/modules/prerequisites');
test('successful executable probe',async()=>{const r=await checkCommand(process.execPath);assert.equal(r.available,true);assert.equal(r.status,'available');});
test('failed probe is unverified',async()=>{const r=await checkCommand(process.execPath,['--cassets-invalid-option']);assert.equal(r.available,false);assert.equal(r.status,'unverified');assert.equal(r.version,null);});
test('npm version probe on CI host',async()=>{const r=await checkCommand('npm');assert.equal(r.available,true);assert.match(r.version,/^\d+\./);});
