'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('CodeSight sidebar actions invoke registered commands without executing on activation', t => {
  const original = Module._load;
  const vscode = {
    TreeItemCollapsibleState: { None: 0 },
    TreeItem: class { constructor(label, state) { this.label = label; this.collapsibleState = state; } },
    ThemeIcon: class { constructor(id) { this.id = id; } }
  };
  Module._load = function(request, parent, isMain) {
    if (request === 'vscode') return vscode;
    return original.call(this, request, parent, isMain);
  };
  const modulePath = require.resolve('../../src/modules/codesight-sidebar');
  let Provider;
  try {
    delete require.cache[modulePath];
    Provider = require(modulePath).CodeSightSidebarProvider;
  } finally {
    Module._load = original;
    t.after(() => { delete require.cache[modulePath]; });
  }
  const items = new Provider().getChildren();
  assert.deepEqual(items.map(item => item.command.command), [
    'cassets.projectUnderstanding', 'cassets.checkPrerequisites', 'cassets.showOnboarding',
    'cassets.architectureExplorer', 'cassets.runWorkspaceDoctor', 'cassets.showWorkspaceGraph',
    'cassets.howToRun', 'cassets.runWorkspaceScript', 'cassets.showTaskHistory', 'cassets.rescanWorkspace'
  ]);
  const manifest = require('../../package.json');
  const registered = new Set(manifest.contributes.commands.map(item => item.command));
  assert.ok(items.every(item => registered.has(item.command.command)));
  assert.ok(items.every(item => item.iconPath && item.command && item.collapsibleState === 0));
});

test('activity container identifier and view mapping are valid', () => {
  const { contributes } = require('../../package.json');
  const container = contributes.viewsContainers.activitybar.find(c => c.title === 'CodeSight');
  assert.ok(container);
  assert.match(container.id, /^[A-Za-z0-9_-]+$/);
  assert.ok(contributes.views[container.id].some(v => v.id === 'cassets.codesight.actions'));
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '../..', container.icon)));
});
