'use strict';

const vscode = require('vscode');
const { icon } = require('./codesight-icons');
const doctor = require('./workspace-doctor');
const verification = require('./doctor-verification');
const prerequisites = require('./prerequisites');
const { inventory } = require('./command-inventory');
const { declaredServices, dependencies, checkServices } = require('./service-readiness');
const { taskView } = require('./project-task-view');
const { getActiveTaskLifecycle } = require('./task-lifecycle');
const { createDebugTracker, getActiveDebugTracker, startNativeDebugging, availableConfigurations, debugView } = require('./native-debugging');

const ACTIONS = Object.freeze({
  refresh: null,
  architecture: 'cassets.architectureExplorer',
  doctor: null,
  copy: null,
  source: null,
  verify: null,
  folder: null,
  health: 'cassets.projectHealth',
  run: 'cassets.runRecommended',
  runWorkspace: 'cassets.runWorkspaceScript',
  guide: 'cassets.showOnboarding',
  graph: 'cassets.showWorkspaceGraph',
  intelligence: 'cassets.showIntelligence',
  tasks: 'cassets.showTaskHistory',
  debug: null,
  services: null,
  setup: 'cassets.bootstrapWorkspace'
});

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function viewModel(folder, stack, intelligence) {
  const languages = ['node', 'python', 'dotnet', 'rust', 'go', 'java', 'docker', 'terraform', 'ansible', 'kubernetes']
    .filter(key => stack[key]);
  const frameworks = Object.entries(stack.framework || {}).filter(([, enabled]) => enabled).map(([name]) => name);
  const scripts = Object.entries(stack.scripts || {}).filter(([key, value]) =>
    typeof key === 'string' && typeof value === 'string'
  ).slice(0, 24).map(([name, command]) => ({ name, command }));
  const runtime = Object.entries(intelligence.runtime || {}).map(([name, value]) => ({
    name, value: typeof value === 'object' ? [value?.name, value?.version].filter(Boolean).join('@') : value
  })).filter(x => x.value);
  return { name: folder.name, languages, frameworks, scripts, runtime,
    monorepo: !!intelligence.summary?.monorepo,
    formatter: intelligence.summary?.formatter || 'Not detected',
    linter: intelligence.summary?.linter || 'Not detected',
    tests: intelligence.summary?.testFrameworks || [] };
}

const SOURCES = Object.freeze({
  'runtime.node.mismatch': 'package.json',
  'runtime.node.unverified': 'package.json'
});
function sourceFor(id) {
  return Object.prototype.hasOwnProperty.call(SOURCES, id) ? SOURCES[id] : null;
}
function doctorSection(report) {
  if (!report) return '<section id="doctor"><h2>Workspace Doctor</h2><p class="muted">Run diagnostics to inspect local prerequisites and workspace issues.</p><button data-action="doctor">Run Workspace Doctor</button></section>';
  const counts = report.counts || { error: 0, warning: 0, info: 0 };
  const items = (report.diagnostics || []).map(d => {
    const severity = ['error', 'warning', 'info'].includes(d.severity) ? d.severity : 'info';
    return '<details class="finding" data-severity="' + severity + '"><summary><span class="severity ' + severity + '">' +
      escapeHtml(severity.toUpperCase()) + '</span> ' + escapeHtml(d.title) + '</summary>' +
      '<p>' + escapeHtml(d.detail) + '</p><p><strong>Evidence:</strong> ' + escapeHtml(d.evidence) +
      '</p><p><strong>Recommended:</strong> ' + escapeHtml(d.remediation) + '</p>' +
      '<button data-copy="' + escapeHtml(d.id) + '">Copy guidance</button>' +
      (verification.scopeFor(d.id) ? '<button data-verify="' + escapeHtml(d.id) + '">Verify fix</button>' : '') +
      (sourceFor(d.id) ? '<button data-source="' + escapeHtml(d.id) + '">Open source</button>' : '') +
      (d.lifecycle ? '<span class="muted"> ' + escapeHtml(d.lifecycle) + '</span>' : '') + '</details>';
  }).join('');
  return '<section id="doctor"><h2>Workspace Doctor</h2><p>' +
    counts.error + ' errors · ' + counts.warning + ' warnings · ' + counts.info +
    ' informational · ' + Number(report.checked || 0) + ' tool checks · ' + Number(report.resolved || 0) + ' resolved since previous run</p>' +
    '<div class="actions"><button data-filter="all">All</button><button data-filter="error">Errors</button>' +
    '<button data-filter="warning">Warnings</button><button data-filter="info">Info</button>' +
    '<button data-action="doctor">Re-run diagnostics</button></div>' +
    (items || '<p>No problems detected by supported checks. This does not verify a successful build.</p>') +
    '</section>';
}

function render(model, nonce, report = null, folders = [], commands = [], taskState = { counts: {}, tasks: [] }, debugState = { active: 0, sessions: [] }, debugConfigs = [], serviceState = { services: [], results: [], graph: { missing: [], cyclic: false } }) {
  const tags = items => items.length ? items.map(x => '<span class="tag">' + escapeHtml(x) + '</span>').join('') : '<span class="muted">Not detected</span>';
  const rows = model.scripts.length ? model.scripts.map(x =>
    '<tr><th scope="row">' + escapeHtml(x.name) + '</th><td><code>' + escapeHtml(x.command) + '</code></td></tr>'
  ).join('') : '<tr><td colspan="2">No package scripts detected</td></tr>';
  const commandRows = commands.map(x => '<tr><th scope="row">' + escapeHtml(x.root ? 'Root' : x.packageName) +
    '</th><td>' + escapeHtml(x.name) + '</td><td><code>' + escapeHtml(x.command) +
    '</code></td><td>' + escapeHtml(x.delegatedTo ? 'Delegates to ' + x.delegatedTo.package + ':' + x.delegatedTo.script : x.risk) + '</td></tr>').join('');
  const runtime = model.runtime.length ? model.runtime.map(x =>
    '<li><strong>' + escapeHtml(x.name) + '</strong> ' + escapeHtml(x.value) + '</li>'
  ).join('') : '<li>Runtime versions not declared</li>';
  const taskRows = taskState.tasks.map(task => '<tr><th scope="row">' + escapeHtml(task.name) + '</th><td>' + escapeHtml(task.status) + '</td><td>' + (task.exitCode === null ? '—' : task.exitCode) + '</td><td>' + (task.startedAt ? escapeHtml(new Date(task.startedAt).toLocaleString()) : '—') + '</td></tr>').join('');
  const taskCounts = taskState.counts || {};
  const debugRows = debugState.sessions.map(x => '<tr><th scope="row">' + escapeHtml(x.name) + '</th><td>' + escapeHtml(x.type) + '</td><td>' + escapeHtml(x.status) + '</td></tr>').join('');
  const debugOptions = debugConfigs.map(x => '<li>' + escapeHtml(x.name) + ' (' + escapeHtml(x.type) + ' · ' + escapeHtml(x.request) + ')</li>').join('');
  const serviceRows = serviceState.services.map(x => { const probe = serviceState.results.find(p => p.name === x.name); return '<tr><th scope="row">' + escapeHtml(x.name) + '</th><td>' + escapeHtml(x.host + ':' + x.port) + '</td><td>' + escapeHtml(x.dependsOn.join(', ') || '—') + '</td><td>' + escapeHtml(probe?.status || 'Not checked') + '</td></tr>'; }).join('');
  const counts=report?.counts;
  const tiles=[
    ['code','Detected technologies',model.languages.length,'tech'],
    ['adjustments','Framework signals',model.frameworks.length,'framework'],
    ['list-details','Discovered commands',commands.length,'commands'],
    ['alert-triangle','Doctor findings',counts?Number(counts.error||0)+Number(counts.warning||0):'Not checked','warning']
  ].map(([glyph,label,value,tone])=>'<div class="metric '+tone+'">'+icon(glyph)+'<strong>'+escapeHtml(value)+'</strong><span>'+label+'</span></div>').join('');
  const buttons = [
    ['architecture', 'Architecture Explorer'], ['health', 'Project health'], ['runWorkspace', 'Run workspace script'], ['run', 'Run recommended'],
    ['tasks', 'Task history'], ['guide', 'Onboarding'], ['graph', 'Workspace graph'], ['intelligence', 'More intelligence']
  ].map(([id, label]) => '<button type="button" data-action="' + id + '">' + label + '</button>').join('');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<title>CAssets Project Understanding</title>
<style nonce="${nonce}">
body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);background:var(--vscode-editor-background);padding:24px;max-width:1100px;margin:auto}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
h1{margin:0 0 4px;font-size:1.7rem}h2{font-size:1.1rem;margin-top:0}
.muted{color:var(--vscode-descriptionForeground)}.eyebrow{letter-spacing:.1em;text-transform:uppercase;font-size:.75rem}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:20px 0}
section{border:1px solid var(--vscode-panel-border);border-radius:8px;padding:18px;min-width:0}.finding{border-top:1px solid var(--vscode-panel-border);padding:12px 0}.finding summary{cursor:pointer}.severity{font-size:.75rem;font-weight:700}.severity.error{color:var(--vscode-errorForeground)}.severity.warning{color:var(--vscode-editorWarning-foreground)}.severity.info{color:var(--vscode-descriptionForeground)}
.tag{display:inline-block;padding:4px 8px;border-radius:5px;background:var(--vscode-badge-background);color:var(--vscode-badge-foreground);margin:3px}
button{cursor:pointer;background:var(--vscode-button-background);color:var(--vscode-button-foreground);border:0;border-radius:4px;padding:8px 12px;margin:4px}
button:hover{background:var(--vscode-button-hoverBackground)}button:focus-visible{outline:2px solid var(--vscode-focusBorder)}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid var(--vscode-panel-border);vertical-align:top}
 .cs-icon{width:18px;height:18px;vertical-align:middle;flex:none}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:16px 0}.metric{border:1px solid var(--vscode-panel-border);border-top:3px solid var(--vscode-textLink-foreground);border-radius:8px;padding:12px;display:grid;gap:6px}.metric strong{font-size:1.35rem}.metric.framework{border-top-color:var(--vscode-charts-purple)}.metric.commands{border-top-color:var(--vscode-charts-green)}.metric.warning{border-top-color:var(--vscode-editorWarning-foreground)}.quick-actions{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}details.workflow{border:1px solid var(--vscode-panel-border);border-radius:8px;padding:14px;margin:12px 0}details.workflow summary{cursor:pointer;font-weight:600}summary:focus-visible{outline:2px solid var(--vscode-focusBorder)}td{overflow-wrap:anywhere}code{font-family:var(--vscode-editor-font-family)}.actions{display:flex;flex-wrap:wrap}
</style></head><body>
<header><div><div class="eyebrow muted">CAssets / Project Understanding</div><h1>${escapeHtml(model.name)}</h1><p class="muted">Read-only project overview. Commands remain available in the Command Palette.</p></div><button data-action="refresh">Refresh</button></header>
<div class="actions">${folders.length > 1 ? '<label for="folder-select">Project: </label><select id="folder-select">' + folders.map((f, i) => '<option value="' + i + '"' + (f.name === model.name ? ' selected' : '') + '>' + escapeHtml(f.name) + '</option>').join('') + '</select>' : ''}</div>
<div class="metrics" aria-label="Repository evidence summary">${tiles}</div>
<p class="muted">Detected evidence only; not a build or security certification.</p>
<div class="quick-actions"><button data-action="doctor">${icon('alert-triangle')} Run readiness checks</button><button data-action="architecture">${icon('network')} Architecture Explorer</button><button data-action="runWorkspace">${icon('code')} Run workspace script</button></div>
<div class="grid">
<section><h2>Detected stack</h2>${tags(model.languages)}<h2>Frameworks and tools</h2>${tags(model.frameworks)}</section>
<section><h2>Runtime requirements</h2><ul>${runtime}</ul><p>Workspace: ${model.monorepo ? 'Monorepo detected' : 'Single workspace or undetermined'}</p></section>
<section><h2>Code quality</h2><p>Formatter: <strong>${escapeHtml(model.formatter)}</strong></p><p>Linter: <strong>${escapeHtml(model.linter)}</strong></p><p>Tests: ${tags(model.tests)}</p></section>
</div>
<details class="workflow" id="tasks"><summary>${icon('list-details')} Native task lifecycle</summary><p class="muted">Session-only, workspace-scoped. Task completion does not verify service health.</p><p>Scheduled: ${taskCounts.scheduled || 0} · Running: ${taskCounts.running || 0} · Completed: ${taskCounts.completed || 0} · Failed: ${taskCounts.failed || 0} · Unknown: ${taskCounts.unknown || 0}</p><table><thead><tr><th>Task</th><th>Status</th><th>Exit</th><th>Started</th></tr></thead><tbody>${taskRows || '<tr><td colspan="4">No CAssets tasks recorded for this workspace session.</td></tr>'}</tbody></table><button data-action="tasks">Show task history</button></details>
<details class="workflow" id="debug"><summary>${icon('code')} Native debugging</summary><p class="muted">Uses existing VS Code launch configurations. Debug sessions are observed only while this Project Overview is open.</p><p>Active sessions: ${debugState.active}</p><p>Available configurations:</p><ul>${debugOptions || '<li>No supported launch configurations detected.</li>'}</ul><button data-action="debug">Start native debugging…</button><table><thead><tr><th>Session</th><th>Debugger</th><th>Status</th></tr></thead><tbody>${debugRows || '<tr><td colspan="3">No observed debug sessions.</td></tr>'}</tbody></table></details>
<details class="workflow" id="services"><summary>${icon('network')} Declared service readiness</summary><p class="muted">Opt-in loopback TCP checks, or HTTP GET health checks when healthPath is declared. TCP reachable does not mean application healthy; HTTP 2xx does not verify downstream dependencies. Define services in package.json under cassets.services; no automatic discovery or startup.</p><p>Missing declared dependencies: ${serviceState.graph.missing.length} · Dependency cycle detected: ${serviceState.graph.cyclic ? 'Yes' : 'No'}</p><table><thead><tr><th>Service</th><th>Local endpoint</th><th>Depends on</th><th>Check result</th></tr></thead><tbody>${serviceRows || '<tr><td colspan="4">No explicitly declared local services.</td></tr>'}</tbody></table><button data-action="services">Check local service health…</button></details>
${doctorSection(report)}
<details class="workflow"><summary>${icon("list-details")} Discovered workspace commands</summary><p class="muted">Root and package commands are shown independently. Discovery never runs commands.</p><table><thead><tr><th>Origin</th><th>Script</th><th>Command</th><th>Classification</th></tr></thead><tbody>${commandRows || '<tr><td colspan="4">No workspace commands discovered</td></tr>'}</tbody></table></details>
<details class="workflow"><summary>${icon("code")} Available repository scripts</summary><table><thead><tr><th>Script</th><th>Command</th></tr></thead><tbody>${rows}</tbody></table><p class="muted">Commands are shown for inspection, not executed automatically.</p></details>
<section style="margin-top:14px"><h2>Developer actions</h2><div class="actions">${buttons}</div><p class="muted">Run Recommended requires confirmation. Workspace setup can change files and is deliberately separate.</p><button data-action="setup">Apply workspace setup…</button></section>
<script nonce="${nonce}">const vscode=acquireVsCodeApi();document.querySelectorAll('button[data-action]').forEach(button=>button.addEventListener('click',()=>vscode.postMessage({action:button.dataset.action})));document.querySelectorAll('button[data-filter]').forEach(button=>button.addEventListener('click',()=>document.querySelectorAll('.finding').forEach(item=>item.hidden=button.dataset.filter!=='all'&&item.dataset.severity!==button.dataset.filter)));document.querySelectorAll('button[data-verify]').forEach(button=>button.addEventListener('click',()=>vscode.postMessage({action:'verify',id:button.dataset.verify})));document.querySelectorAll('button[data-source]').forEach(button=>button.addEventListener('click',()=>vscode.postMessage({action:'source',id:button.dataset.source})));document.getElementById('folder-select')?.addEventListener('change',event=>vscode.postMessage({action:'folder',index:Number(event.target.value)}));document.querySelectorAll('button[data-copy]').forEach(button=>button.addEventListener('click',()=>vscode.postMessage({action:'copy',id:button.dataset.copy})));</script>
</body></html>`;
}

async function openProjectUnderstanding(inspectFolder, inspectDoctor, inspectGraph = inspectDoctor, lifecycle = null) {
  lifecycle = lifecycle || getActiveTaskLifecycle();
  const folders = vscode.workspace.workspaceFolders || [];
  let folder = folders[0];
  if (!folder) { vscode.window.showInformationMessage('CAssets: open a workspace to understand its project.'); return; }
  const panel = vscode.window.createWebviewPanel('cassets.projectUnderstanding', 'CAssets · ' + folder.name,
    vscode.ViewColumn.One, { enableScripts: true, retainContextWhenHidden: false });
  panel.webview.html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"></head><body><p>Inspecting workspace…</p></body></html>';
  const nonce = require('crypto').randomBytes(16).toString('hex');
  const debugContext = { subscriptions: [] };
  const debugTracker = createDebugTracker(debugContext);
  let debugConfigs = [];
  let serviceState = { services: [], results: [], graph: { missing: [], cyclic: false } };
  let checkingServices = false;
  let report = null;
  let currentModel = null;
  let previousIds = new Set();
  let checking = false;
  let cachedCommands = [];
  let disposed = false;
  const renderCurrent = () => {
    if (!disposed && currentModel) panel.webview.html = render(currentModel, nonce, report, folders, cachedCommands,
      taskView(lifecycle?.snapshot() || [], folder.name), debugView(debugTracker.snapshot(), folder.name), debugConfigs, serviceState);
  };
  const lifecycleListener = lifecycle?.onDidChange(() => renderCurrent());
  const debugListener = debugTracker.onDidChange(() => renderCurrent());
  panel.onDidDispose(() => { disposed = true; lifecycleListener?.dispose(); debugListener.dispose();
    for (const subscription of debugContext.subscriptions) subscription.dispose(); });
  const refresh = async () => {
    try {
      const { stack, intelligence } = await inspectFolder(folder);
      currentModel = viewModel(folder, stack, intelligence);
      const graphResult = await inspectGraph(folder);
      const commands = inventory(graphResult.workspaceGraph?.packages || [{ path: '.', name: stack.package?.name || '(root)', scripts: stack.scripts || {} }]);
      cachedCommands = commands;
      const services = declaredServices(stack.package);
      serviceState = { services, results: [], graph: dependencies(services) };
      debugConfigs = availableConfigurations(vscode.workspace.getConfiguration('launch', folder.uri).get('configurations', []));
      renderCurrent();
    } catch (error) {
      if (!disposed) {
        panel.webview.html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"></head><body><p>Project inspection failed. Close this panel and reopen Project Overview to retry.</p></body></html>';
        vscode.window.showErrorMessage('CodeSight: project inspection failed. Reopen Project Overview to retry.');
      }
    }
  };
  panel.webview.onDidReceiveMessage(async message => {
    if (!message || typeof message.action !== 'string' ||
        !Object.prototype.hasOwnProperty.call(ACTIONS, message.action)) return;
    if (message.action === 'refresh') { await refresh(); return; }
    if (message.action === 'debug') { await startNativeDebugging(folder); return; }
    if (message.action === 'services') {
      if (checkingServices || !vscode.workspace.isTrusted || !serviceState.services.length) return;
      checkingServices = true;
      const checkedFolder = folder;
      const selected = serviceState.services;
      try {
        const results = await checkServices(selected);
        if (!disposed && folder === checkedFolder && serviceState.services === selected) {
          serviceState = { ...serviceState, results };
          renderCurrent();
        }
      } finally { checkingServices = false; }
      return;
    }
    if (message.action === 'folder') {
      if (checking) return;
      if (!Number.isInteger(message.index) || message.index < 0 || message.index >= folders.length) return;
      folder = folders[message.index];
      report = null;
      previousIds = new Set();
      panel.title = 'CAssets · ' + folder.name;
      await refresh();
      return;
    }
    if (message.action === 'source') {
      const finding = report?.diagnostics?.find(d => d.id === message.id);
      const relative = finding && sourceFor(finding.id);
      if (!relative) return;
      const uri = vscode.Uri.joinPath(folder.uri, relative);
      try {
        const document = await vscode.workspace.openTextDocument(uri);
        await vscode.window.showTextDocument(document, { preview: true });
      } catch {
        vscode.window.showWarningMessage('CAssets: source file is unavailable: ' + relative);
      }
      return;
    }
    if (message.action === 'verify') {
      if (!vscode.workspace.isTrusted || checking || !report?.diagnostics?.some(d => d.id === message.id)) return;
      if (!verification.scopeFor(message.id)) return;
      checking = true;
      try {
        const outcome = await verification.verify(message.id, folder, inspectFolder, inspectGraph,
          prerequisites.checkCommand, doctor.diagnose);
        report = verification.mergeReport(report, outcome.report, outcome.scope);
        previousIds = new Set(report.diagnostics.map(d => d.id));
        await refresh();
      } catch (error) { vscode.window.showErrorMessage('CAssets: targeted verification failed: ' + error.message); }
      finally { checking = false; }
      return;
    }
    if (message.action === 'doctor') {
      if (!vscode.workspace.isTrusted) { vscode.window.showWarningMessage('CAssets: Workspace Doctor requires Workspace Trust.'); return; }
      if (checking) return;
      checking = true;
      try {
        const inspected = await inspectDoctor(folder);
        const next = doctor.diagnose(inspected.stack, inspected.intelligence, inspected.prerequisites, inspected.workspaceGraph);
        const nextIds = new Set(next.diagnostics.map(d => d.id));
        next.resolved = [...previousIds].filter(id => !nextIds.has(id)).length;
        next.diagnostics = next.diagnostics.map(d => ({ ...d, lifecycle: previousIds.has(d.id) ? 'Persistent' : 'New' }));
        previousIds = nextIds;
        report = next;
        await refresh();
      } catch (error) { vscode.window.showErrorMessage('CAssets: Workspace Doctor failed: ' + error.message); }
      finally { checking = false; }
      return;
    }
    if (message.action === 'copy') {
      const finding = report?.diagnostics?.find(d => d.id === message.id);
      if (finding) await vscode.env.clipboard.writeText(finding.remediation);
      return;
    }
    if (message.action === 'setup') {
      if (!vscode.workspace.isTrusted) {
        vscode.window.showWarningMessage('CAssets: workspace setup requires Workspace Trust.');
        return;
      }
      const choice = await vscode.window.showWarningMessage(
        'CAssets can create missing workspace configuration files. Review the proposed changes before committing.',
        { modal: true }, 'Apply setup');
      if (choice !== 'Apply setup') return;
    }
    await vscode.commands.executeCommand(ACTIONS[message.action]);
  });
  await refresh();
}

module.exports = { openProjectUnderstanding, viewModel, escapeHtml, render, doctorSection, sourceFor };
