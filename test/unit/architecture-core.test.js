'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { discover, extractDependencies } = require('../../src/modules/architecture-core');

test('discovers static local imports with line evidence', () => {
  const graph = discover({
    'src/index.ts': "import { service } from './service';\nexport { x } from './utils';\nconst db = require('./db');",
    'src/service.ts': "import './utils';",
    'src/utils.ts': 'export const x = 1;',
    'src/db/index.js': 'module.exports = {}'
  });
  assert.equal(graph.nodes.length, 4);
  assert.deepEqual(graph.edges.map(x => [x.from, x.to, x.evidence.line]), [
    ['src/index.ts', 'src/service.ts', 1],
    ['src/index.ts', 'src/utils.ts', 2],
    ['src/index.ts', 'src/db/index.js', 3],
    ['src/service.ts', 'src/utils.ts', 1]
  ]);
  assert.equal(graph.unresolved.length, 0);
});
test('external dependencies do not become local edges and unresolved paths are visible', () => {
  const graph = discover({ 'src/app.js': "import React from 'react';\nimport x from './missing';\nimport z from '../../outside';" });
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.unresolved.length, 2);
  assert.equal(graph.unresolved[1].reason, 'outside-workspace');
});
test('edge limits truncate and literal dynamic imports are separately classified', () => {
  const graph = discover({
    'a.js': "import('./b.js');\nrequire('./b.js');",
    'b.js': ''
  }, { maxEdges: 1 });
  assert.equal(graph.truncated, true);
  assert.equal(graph.edges.length, 1);
  assert.ok(extractDependencies("import('./b.js')").some(x => x.kind === 'dynamic-import'));
});

test('resolves tsconfig paths aliases to local source with line evidence', () => {
  const graph = discover({
    'tsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }),
    'src/server.ts': "import { run } from '@/services/run';",
    'src/services/run.ts': 'export const run = () => 1;'
  });
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].to, 'src/services/run.ts');
  assert.equal(graph.edges[0].evidence.line, 1);
  assert.equal(graph.external.length, 0);
});
test('does not resolve aliases outside scanned workspace', () => {
  const graph = discover({
    'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['../outside/*'] } } }),
    'src/server.ts': "import x from '@/secret';"
  });
  assert.equal(graph.edges.length, 0);
});


const { projectIntelligence } = require('../../src/modules/architecture-core');
test('intelligence projection preserves evidence and isolates workspace identity', () => {
  const graph = discover({'a.js': "require('./b');\nrequire('pkg');\nrequire('./missing');", 'b.js': ''});
  const before = JSON.stringify(graph);
  const p = projectIntelligence(graph, 'root-a', {'a.js': 'a'.repeat(64)});
  assert.deepEqual(p, projectIntelligence(graph, 'root-a', {'a.js': 'a'.repeat(64)}));
  assert.notEqual(p.entities[0].id, projectIntelligence(graph, 'root-b').entities[0].id);
  assert.equal(p.schemaVersion, 1);
  assert.equal(p.relationships[0].source, p.entities[0].id);
  assert.equal(p.relationships[0].target, p.entities[1].id);
  assert.equal(p.relationships[0].resolution, 'candidate');
  assert.equal(p.relationships[0].evidence.line, 1);
  assert.equal(p.relationships[0].evidence.contentHash, 'a'.repeat(64));
  assert.equal(p.external[0].evidence.specifier, 'pkg');
  assert.equal(p.unresolved[0].evidence.specifier, './missing');
  assert.equal(JSON.stringify(graph), before);
});
test('projection preserves truncation without claiming semantic completeness', () => {
  const graph = discover({'a.js': "require('./b');\nrequire('./b');", 'b.js': ''}, {maxEdges: 1});
  const p = projectIntelligence(graph, 'root');
  assert.equal(p.completeness.truncated, true);
  assert.equal(p.completeness.semanticCompleteness, 'unknown');
});
test('projection rejects unsafe paths, duplicate nodes and dangling edges', () => {
  const graph = discover({'a.js': "require('./b');", 'b.js': ''});
  for (const id of ['../a.js', '/a.js', 'C:/a.js', 'a/../b.js', 'a//b.js', 'a\\b.js']) {
    assert.throws(() => projectIntelligence({...graph, nodes: [{id}]}, 'root'), /unsafe/);
  }
  assert.throws(() => projectIntelligence({...graph, nodes: [...graph.nodes, graph.nodes[0]]}, 'root'), /duplicate/);
  assert.throws(() => projectIntelligence({...graph, edges: [{...graph.edges[0], to: 'missing.js'}]}, 'root'), /unknown/);
  assert.throws(() => projectIntelligence(graph, ''), /workspace key/);
  assert.throws(() => projectIntelligence(graph, 'root', {'a.js': 'bad'}), /hash/);
  assert.throws(() => projectIntelligence({...graph, edges: [{...graph.edges[0], evidence: {...graph.edges[0].evidence, line: 0}}]}, 'root'), /line/);
});

test('explicit missing aliases remain unresolved while bare packages stay external', () => {
  const graph = discover({'apps/web/tsconfig.json': JSON.stringify({compilerOptions:{baseUrl:'.',paths:{'@/*':['src/*']}}}), 'apps/web/src/main.ts': "import x from '@/missing';\nimport React from 'react';\nimport y from '@/utils';", 'apps/web/src/utils.ts':''});
  assert.equal(graph.unresolved[0].reason, 'unresolved-local-alias');
  assert.deepEqual(graph.external.map(x=>x.specifier), ['react']);
  assert.equal(graph.edges[0].to,'apps/web/src/utils.ts');
});
test('root aliases and bounded target expansion', () => {
  const graph=discover({'tsconfig.json':JSON.stringify({compilerOptions:{paths:{'@ok':['src/ok'],'@limit':[...Array.from({length:16},(_,i)=>'missing'+i),'src/ok']}}}), 'main.ts':"import x from '@ok';\nimport y from '@limit';", 'src/ok.ts':''});
  assert.equal(graph.edges.length,1);
  assert.equal(graph.edges[0].to,'src/ok.ts');
  assert.equal(graph.unresolved[0].reason,'unresolved-local-alias');
});
