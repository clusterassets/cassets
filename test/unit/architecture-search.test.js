'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {searchWorkspaceSymbols}=require('../../src/modules/architecture-provider');
const uri=p=>({scheme:'file',authority:'',path:p,fsPath:p,toString:()=> 'file://'+p});
test('workspace search filters results to admitted root and bounds output',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'codesight-search-'));
 try {
  const file=path.join(root,'a.js');await fs.writeFile(file,'a');
  const folder={uri:uri(root)},graph={folderUri:folder.uri.toString(),nodes:[{id:'a.js'}]};
  const item={name:'a',kind:11,location:{uri:uri(file),range:{start:{line:0,character:0}}}};
  let execute=async()=>[item,{...item,location:{...item.location,uri:uri('/outside.js')}}];
  const vscode={workspace:{isTrusted:true,workspaceFolders:[folder],onDidChangeTextDocument:()=>({dispose(){}}),onDidChangeWorkspaceFolders:()=>({dispose(){}})},commands:{executeCommand:(cmd,q)=>{assert.equal(cmd,'vscode.executeWorkspaceSymbolProvider');assert.equal(q,'a');return execute();}}};
  const search=()=>searchWorkspaceSymbols(vscode,folder,graph,'a');
  assert.equal((await search()).matches.length,1);
  execute=async()=>Array(101).fill(item);
  const bounded=await search();assert.equal(bounded.matches.length,100);assert.equal(bounded.truncated,true);
  execute=async()=>undefined;assert.equal((await search()).status,'unavailable');
  execute=async()=>{throw Error('provider');};assert.equal((await search()).status,'error');
  vscode.workspace.isTrusted=false;assert.equal((await search()).status,'restricted');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
