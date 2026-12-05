'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('architecture explorer renders safe, keyboard-accessible graph controls and preserves selection', t => {
  const original = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === 'vscode') return {};
    return original.apply(this, arguments);
  };
  let view;
  const modulePath = require.resolve('../../src/modules/architecture-explorer');
  try {
    delete require.cache[modulePath];
    view = require(modulePath).view;
  } finally {
    Module._load = original;
    t.after(() => { delete require.cache[modulePath]; });
  }
  const nodes = [
    {id:'src/a.ts',type:'typescript',analyzer:'javascript'},
    {id:'src/b.ts',type:'typescript',analyzer:'javascript'},
    {id:'src/<unsafe>.ts',type:'typescript',analyzer:'javascript'}
  ];
  const edges = [{from:'src/a.ts',to:'src/b.ts',kind:'import',
    evidence:{file:'src/a.ts',line:3}}];
  const graph = {nodes,edges,unresolved:[],external:[],truncated:false, configuration:{entries:[{file:'src/a.ts',target:'src/<unsafe>.ts',field:'main'}],entryCount:1,signals:[],signalCount:0,configs:[],configCount:0}};
  const html = view(graph,'src/a.ts','outgoing',2,'testnonce');
  assert.match(html,/id="entry-diagram"/);
  const diagram=html.split('<details id="entry-diagram">')[1].split('</details>')[0];
  assert.match(diagram,/Showing 1 of 1 declared local targets/);
  assert.match(diagram,/not runtime execution flow/);
  assert.ok(diagram.includes('data-select="src/&lt;unsafe&gt;.ts"'));
  assert.ok(diagram.includes('data-open="src/&lt;unsafe&gt;.ts"'));
  assert.match(html,/Content-Security-Policy/);
  const script = html.match(/<script nonce="testnonce">([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new (require('node:vm').Script)(script));
  assert.ok(script.includes("typeof saved.expanded?.[d.id]==='boolean'"));
  assert.ok(script.includes("[data-node],[data-edge]"));
  assert.match(html,/script-src 'nonce-testnonce'/);
  assert.match(html,/id="graph-viewport"/);
  assert.match(html,/id="zoom-in"/);
  assert.match(html,/id="zoom-reset"/);
  assert.match(html,/tabindex="0" data-edge="0"/);
  assert.match(html,/data-node="src\/a.ts"/);
  assert.match(html,/api\.getState\(\)/);
  assert.match(html,/restore\(\)/);
  assert.match(html,/src\/&lt;unsafe&gt;\.ts/);
  assert.doesNotMatch(html,/data-node="src\/<unsafe>\.ts"/);
  assert.match(html,/<option value="src\/a.ts" selected>/);
});

test('architecture explorer tolerates an empty graph without crashing', t => {
  const original = Module._load;
  Module._load = function(request,parent,isMain) {
    if (request === 'vscode') return {};
    return original.apply(this,arguments);
  };
  let view;
  try {
    const modulePath=require.resolve('../../src/modules/architecture-explorer');
    delete require.cache[modulePath];
    view=require(modulePath).view;
    t.after(()=>delete require.cache[modulePath]);
  } finally { Module._load=original; }
  const html=view({nodes:[],edges:[],unresolved:[],external:[],truncated:false},'','both',1,'nonce');
  for (const [tone,label] of [['files','Files'],['edges','Local edges'],['warning','Unresolved'],['external','External']]) {
    const tile=html.split('class="metric '+tone+'"')[1]?.split('</div>')[0];
    assert.ok(tile, 'Missing metric: '+label);
    assert.ok(tile.includes('<strong>0</strong><span>'+label+'</span>'), 'Incorrect empty metric: '+label);
  }
  assert.match(html,/No relationships in selected view/);
  assert.match(html,/No declared local entry targets in admitted snapshot/);
});
