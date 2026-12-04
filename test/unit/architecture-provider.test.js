'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { normalizeSymbols, requestDocumentSymbols } = require('../../src/modules/architecture-provider');
const uri = p => ({ scheme:'file', authority:'', fsPath:p, path:p, toString:()=> 'file://' + p });
const range = { start:{line:0,character:0}, end:{line:0,character:3} };
const symbol = { name:'run', kind:11, range, selectionRange:range };
const doc = { uri:uri('/example.js'), lineCount:1, lineAt:()=>({text:'run'}), getText:()=> 'run', version:1, languageId:'javascript' };
test('normalizes nested and flat provider symbols without language-specific parsing',()=>{
  const out = normalizeSymbols([{...symbol,children:[symbol]}, {name:'flat',kind:11,location:{uri:doc.uri,range}}],doc);
  assert.equal(out.symbols.length,3);
  assert.equal(out.symbols[1].parent,0);
  assert.equal(out.symbols[2].parent,null);
  assert.equal(out.symbols[0].provenance,'language-provider');
});
test('rejects external and malformed locations and bounds results',()=>{
  const out = normalizeSymbols([{...symbol,location:{uri:uri('/outside'),range}}, {...symbol,range:{start:{line:2,character:0},end:range.end}}, ...Array(400).fill(symbol)],doc);
  assert.equal(out.rejected,2);
  assert.equal(out.symbols.length,300);
  assert.equal(out.truncated,true);
});
test('trusted native requests distinguish failures, stale responses and deadline without releasing outstanding slot',async()=>{
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'codesight-provider-'));
  try {
    const file = path.join(root,'a.js');
    await fs.writeFile(file,'run');
    const folder = {uri:uri(root)};
    const graph = {folderUri:folder.uri.toString(),nodes:[{id:'a.js'}]};
    const document = {...doc,uri:uri(file)};
    let execute = async()=>[symbol];
    let change;
    const vscode = {Uri:{joinPath:(r,p)=>uri(path.join(r.fsPath,p))},workspace:{
      isTrusted:true,workspaceFolders:[folder],fs:{stat:u=>fs.stat(u.fsPath)},
      openTextDocument:async()=>document,
      onDidChangeTextDocument:fn=>{change=fn;return {dispose(){}};},
      onDidChangeWorkspaceFolders:()=>({dispose(){}})
    },commands:{executeCommand:(command,target)=>{assert.equal(command,'vscode.executeDocumentSymbolProvider');assert.equal(target.toString(),document.uri.toString());return execute();}}};
    const request = opts=>requestDocumentSymbols(vscode,folder,graph,'a.js',opts);
    assert.equal((await request()).status,'available');
    vscode.Position=class {constructor(line,character){this.line=line;this.character=character;}};
    const calls=[];
    vscode.commands.executeCommand=async(command,...args)=>{
      calls.push(command);
      if(command==='vscode.prepareCallHierarchy') return [{uri:document.uri,name:'run',range,selectionRange:range}];
      if(command==='vscode.provideIncomingCalls') return [{from:{uri:document.uri,name:'caller',range,selectionRange:range}}];
      if(command==='vscode.provideOutgoingCalls') return [{to:{uri:uri('/outside.js'),name:'external',range,selectionRange:range}}];
      if(command==='vscode.executeReferenceProvider') return [{uri:document.uri,range}];
      return execute();
    };
    const opts={symbol,documentVersion:1};
    const incoming=await request({...opts,relationship:'incoming'});
    assert.equal(incoming.relationships[0].file,'a.js');
    assert.equal(incoming.relationships[0].resolution,'candidate');
    assert.deepEqual(calls.slice(-2),['vscode.prepareCallHierarchy','vscode.provideIncomingCalls']);
    const outgoing=await request({...opts,relationship:'outgoing'});
    assert.equal(outgoing.relationships[0].file,null);
    assert.equal(outgoing.relationships[0].resolution,'unresolved');
    assert.equal((await request({...opts,relationship:'references'})).relationships.length,1);
    assert.equal((await request({...opts,documentVersion:0,relationship:'references'})).status,'stale');
    assert.equal((await request({...opts,relationship:'invalid'})).status,'restricted');
    execute=async()=>[]; assert.equal((await request()).status,'empty');
    execute=async()=>undefined; assert.equal((await request()).status,'unavailable');
    execute=async()=>{throw Error('provider');}; assert.equal((await request()).status,'error');
    execute=async()=>{change({document});return [symbol];}; assert.equal((await request()).status,'stale');
    vscode.workspace.isTrusted=false; assert.equal((await request()).status,'restricted');
    vscode.workspace.isTrusted=true;
    assert.equal((await requestDocumentSymbols(vscode,folder,graph,'../a.js')).status,'restricted');
    let release;
    execute=()=>new Promise(resolve=>{release=resolve;});
    assert.equal((await request({deadlineMs:10})).status,'timeout');
    assert.equal((await request()).status,'busy');
    release([]); await new Promise(resolve=>setImmediate(resolve));
    execute=async()=>[symbol]; assert.equal((await request()).status,'available');
  } finally { await fs.rm(root,{recursive:true,force:true}); }
});
