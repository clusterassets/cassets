'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

test('two workspace roots scan independently and exclude symlink escape', async t => {
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'codesight-multiroot-'));
  t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
  const a=path.join(tmp,'root-a'), b=path.join(tmp,'root-b');
  await fs.mkdir(a);await fs.mkdir(b);
  await fs.writeFile(path.join(a,'a.js'),'const a = 1;');
  await fs.writeFile(path.join(b,'b.js'),'const b = 2;');
  await fs.writeFile(path.join(a,'shared.js'), 'const shared = 1;');
  await fs.writeFile(path.join(b,'shared.js'), 'const shared = 1;');
  await fs.writeFile(path.join(a,'notes.txt'), 'unsupported');
  await fs.writeFile(path.join(a,'large.js'), 'x'.repeat(2048));
  const escaped=path.join(a,'escape.js');
  try { await fs.symlink(path.join(b,'b.js'),escaped); } catch (e) { if (!['EPERM','ENOTSUP','EACCES'].includes(e.code)) throw e; }
  const folders=[a,b].map((fsPath,index)=>({name:'root-'+index,uri:{scheme:'file',authority:'',fsPath,path:fsPath,toString(){return 'file://'+fsPath;}}}));
  const vscode={
    workspace:{
      isTrusted:true,
      findFiles:async pattern=>(await fs.readdir(pattern.base.uri.fsPath)).map(n=>({
        scheme:'file',authority:'',fsPath:path.join(pattern.base.uri.fsPath,n),path:path.join(pattern.base.uri.fsPath,n)
      })),
      fs:{stat:uri=>fs.stat(uri.fsPath),readFile:uri=>fs.readFile(uri.fsPath)}
    },
    RelativePattern:class {constructor(base){this.base=base;}}
  };
  const original=Module._load;
  Module._load=function(request,parent,isMain){if(request==='vscode')return vscode;return original.apply(this,arguments);};
  let scanWorkspace, view;
  try {
    const file=require.resolve('../../src/modules/architecture-explorer');
    delete require.cache[file];
    ({scanWorkspace, view}=require(file));
    t.after(()=>{delete require.cache[file];});
  } finally { Module._load=original; }
  const first=await scanWorkspace(folders[0]);
  const second=await scanWorkspace(folders[1]);
  assert.equal(first.folderUri,folders[0].uri.toString());
  assert.equal(second.folderUri,folders[1].uri.toString());
  assert.ok(first.nodes.some(n=>n.id==='a.js'));
  assert.ok(!first.nodes.some(n=>n.id==='b.js'));
  assert.ok(!first.nodes.some(n=>n.id==='escape.js'));
  assert.ok(second.nodes.some(n=>n.id==='b.js'));
  assert.ok(!second.nodes.some(n=>n.id==='a.js'));
  const shared = result => result.intelligence.entities.find(e => e.path === 'shared.js');
  assert.equal(first.intelligence.schemaVersion, 1);
  assert.notEqual(shared(first).id, shared(second).id);
  assert.equal(shared(first).contentHash, shared(second).contentHash);
  assert.match(shared(first).contentHash, /^[a-f0-9]{64}$/);
  assert.equal(shared(first).id, shared(await scanWorkspace(folders[0])).id);
  assert.equal(first.intelligence.completeness.scannedFiles, first.scannedFiles);
  assert.equal(first.intelligence.completeness.inventoryCompleteness, 'unknown');
  assert.ok(!first.intelligence.entities.some(e => e.path === 'escape.js'));
  assert.equal(first.inventory.counts.unsupported, 1);
  assert.equal(first.inventory.exclusions.count, null);
  assert.equal(first.inventory.counts.analysed, first.scannedFiles);
  const bounded = await scanWorkspace(folders[0], {maxBytes:1024});
  assert.equal(bounded.inventory.counts.oversized, 1);
  assert.ok(!bounded.nodes.some(n => n.id === 'large.js'));
  const limited = await scanWorkspace(folders[0], {maxFiles:1});
  assert.equal(limited.inventory.counts.analysed, 1);
  assert.ok(limited.inventory.counts.deferred > 0);
  assert.equal(limited.truncated, true);
  assert.equal(limited.inventory.entries.length, Object.values(limited.inventory.counts).reduce((a,b)=>a+b,0));
  const html = view(first,'a.js','both',1,'fixture','all','all',{status:'available',symbols:[{name:'<script>bad</script>',kind:11,selectionRange:{start:{line:0,character:0}}}],truncated:true});
  assert.ok(html.includes('Inspect symbols'));
  assert.ok(html.includes('&lt;script&gt;bad&lt;/script&gt;'));
  assert.ok(!html.includes('<script>bad</script>'));
  assert.ok(html.includes('data-symbol="0"'));
  assert.ok(html.includes('Results bounded.'));
  assert.ok(view(first,'a.js','both',1,'fixture').includes('Not requested'));
  const span={start:{line:0,character:0},end:{line:0,character:1}};
  const snapshot={status:'available',file:'a.js',documentVersion:1,symbols:[{name:'a',kind:11,range:span,selectionRange:span,parent:null}]};
  const relationships={status:'available',file:'a.js',documentVersion:1,selectedIndex:0,relationships:[{kind:'outgoing',name:'shared',file:'shared.js',line:1,targetRange:span,callsiteFile:'a.js',callsites:[span]}]};
  const semanticHtml=view(first,'a.js','both',1,'fixture','all','all',snapshot,relationships);
  assert.ok(semanticHtml.includes('Selected symbol map'));
  assert.ok(semanticHtml.includes('CALLS · candidate'));
  assert.ok(semanticHtml.includes('data-target="0"'));
  assert.ok(semanticHtml.includes('data-site="0"'));
  const plain=view(first,'a.js','both',1,'fixture');
  assert.ok(plain.indexOf('Dependency map')<plain.indexOf('Search workspace symbols'));
  assert.ok(plain.includes('id="find-file"'));
  assert.ok(plain.includes('class="metrics"'));
  assert.ok(plain.includes('class="cs-icon" aria-hidden="true"'));
  assert.ok(plain.includes('metric warning'));
  assert.ok(plain.includes('id="file-match-count"'));
  assert.match(plain,/<details id="file-symbols"\s*>/);
  assert.match(semanticHtml,/<details id="file-symbols" open>/);
  assert.match(semanticHtml,/<details id="symbol-relationships" open>/);
  const many={...first,nodes:Array.from({length:1000},(_,i)=>({id:'file-'+i+'.js',type:'javascript'})),edges:[],unresolved:[],external:[]};
  assert.ok(view(many,'file-0.js','both',1,'fixture').includes('value="file-999.js"'));
  vscode.workspace.isTrusted = false;
  await assert.rejects(scanWorkspace(folders[0]), /Workspace Trust/);
});
