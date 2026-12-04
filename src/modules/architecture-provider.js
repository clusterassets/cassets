'use strict';
const { safeRelative, knownSource, containedSource } = require('./architecture-navigation');

const MAX_SYMBOLS = 300;
const MAX_DEPTH = 12;
const MAX_VISITED = 1200;
function normalizeSymbols(raw, document) {
  const symbols = [];
  let visited = 0, truncated = false, rejected = 0;
  const validPosition = p => p && Number.isSafeInteger(p.line) && p.line >= 0 &&
    p.line < document.lineCount && Number.isSafeInteger(p.character) && p.character >= 0 &&
    p.character <= document.lineAt(p.line).text.length;
  const before = (a,b) => a.line < b.line || (a.line === b.line && a.character <= b.character);
  const validRange = r => r && validPosition(r.start) && validPosition(r.end) && before(r.start,r.end);
  const position = p => ({ line: p.line, character: p.character });
  const range = r => ({ start: position(r.start), end: position(r.end) });
  function walk(items, depth, parent) {
    if (!Array.isArray(items)) return;
    if (depth > MAX_DEPTH) { if (items.length) truncated = true; return; }
    for (const item of items) {
      if (visited >= MAX_VISITED || symbols.length >= MAX_SYMBOLS) { truncated = true; return; }
      visited++;
      const r = item?.location?.range ?? item?.range;
      const selection = item?.selectionRange ?? r;
      if (!item || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 512 ||
          !Number.isInteger(item.kind) || item.kind < 0 || item.kind > 25 ||
          (item.location && item.location.uri?.toString() !== document.uri.toString()) ||
          !validRange(r) || !validRange(selection) || !before(r.start,selection.start) || !before(selection.end,r.end)) {
        rejected++; continue;
      }
      const index = symbols.length;
      symbols.push({ name: item.name, kind: item.kind, range: range(r), selectionRange: range(selection),
        parent, provenance: 'language-provider' });
      walk(item.children, depth + 1, index);
    }
  }
  walk(raw, 0, null);
  return { symbols, truncated, rejected };
}

// One outstanding provider operation across the extension. A deadline does not
// cancel VS Code's provider; retain the slot until the underlying promise settles.
let pending = false;
async function requestDocumentSymbols(vscode, folder, graph, file, options = {}) {
  const result = (status, extra = {}) => ({ status, symbols: [], completeness: 'unknown', ...extra });
  if (pending) return result('busy');
  const rootPresent = () => vscode.workspace.workspaceFolders?.some(f => f.uri.toString() === folder.uri.toString());
  if (!vscode.workspace.isTrusted || !rootPresent() || graph.folderUri !== folder.uri.toString() ||
      !safeRelative(file) || /[:\x00-\x1f\x7f]/.test(file) || !knownSource(graph,file)) return result('restricted');
  pending = true;
  let providerStarted = false, timer;
  try {
    const uri = vscode.Uri.joinPath(folder.uri,file);
    if (!await containedSource(folder.uri,uri)) return result('restricted');
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.size > 1024 * 1024) return result('oversized');
    const document = await vscode.workspace.openTextDocument(uri);
    if (document.getText().length > 1024 * 1024) return result('oversized');
    const version = document.version;
    let stale = false;
    const subscriptions = [];
    try {
      subscriptions.push(vscode.workspace.onDidChangeTextDocument(e => {
        if (e.document.uri.toString() === uri.toString()) stale = true;
      }));
      subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(() => { stale = true; }));
      if (!vscode.workspace.isTrusted || !rootPresent()) return result('restricted');
      const operation = Promise.resolve().then(() => vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider',uri));
      providerStarted = true;
      const settled = operation.then(raw => ({ raw }), () => ({ failed: true })).finally(() => { pending = false; });
      const deadline = Number.isSafeInteger(options.deadlineMs) ? Math.max(1,Math.min(5000,options.deadlineMs)) : 3000;
      const response = await Promise.race([settled,new Promise(resolve => { timer = setTimeout(() => resolve({ timeout: true }),deadline); })]);
      if (response.timeout) return result('timeout');
      if (stale || document.version !== version || document.isClosed || !vscode.workspace.isTrusted || !rootPresent()) return result('stale');
      if (response.failed) return result('error');
      if (!Array.isArray(response.raw)) return result('unavailable');
      const normalized = normalizeSymbols(response.raw,document);
      return result(normalized.symbols.length ? 'available' : 'empty', { ...normalized, file, documentVersion: version, language: document.languageId });
    } finally {
      clearTimeout(timer);
      for (const subscription of subscriptions) subscription.dispose();
    }
  } catch { return result('error'); }
  finally { if (!providerStarted) pending = false; }
}
module.exports = { normalizeSymbols, requestDocumentSymbols };
