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

// Panel-owned cache. Document object identity prevents version reuse after reopen.
function createSymbolCache(now = () => require('node:perf_hooks').performance.now()) {
  const entries = new Map();
  let epoch = 0;
  return {
    epoch: () => epoch,
    clear() { epoch++; entries.clear(); },
    get(document, root) {
      const entry = entries.get(document);
      if (!entry) return null;
      entries.delete(document);
      if (entry.root !== root || entry.version !== document.version ||
          entry.language !== document.languageId || document.isClosed || now() >= entry.expires) return null;
      entries.set(document,entry);
      return structuredClone(entry.value);
    },
    put(document, root, value, ticket) {
      if (ticket !== epoch || document.isClosed || value.status !== 'available' ||
          value.truncated || value.rejected || value.documentVersion !== document.version) return;
      entries.delete(document);
      entries.set(document,{root,version:document.version,language:document.languageId,
        expires:now()+15000,value:structuredClone(value)});
      while (entries.size>8) entries.delete(entries.keys().next().value);
    }
  };
}

// One outstanding provider operation across the extension. A deadline does not
// cancel VS Code's provider; retain the slot until the underlying promise settles.
let pending = false;
async function requestDocumentSymbols(vscode, folder, graph, file, options = {}) {
  const result = (status, extra = {}) => ({ status, symbols: [], completeness: 'unknown', ...extra });
  if (options.relationship && !['references','incoming','outgoing'].includes(options.relationship)) return result('restricted');
  if (pending) return result('busy');
  const rootPresent = () => vscode.workspace.workspaceFolders?.some(f => f.uri.toString() === folder.uri.toString());
  if (!vscode.workspace.isTrusted || !rootPresent() || graph.folderUri !== folder.uri.toString() ||
      !safeRelative(file) || /[:\x00-\x1f\x7f]/.test(file) || !knownSource(graph,file)) return result('restricted');
  const cache = options.relationship ? null : options.cache;
  const cacheEpoch = cache?.epoch();
  pending = true;
  let providerStarted = false, timedOut = false, timer;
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
        if (options.relationship || e.document.uri.toString() === uri.toString()) stale = true;
      }));
      subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(() => { stale = true; }));
      if (!vscode.workspace.isTrusted || !rootPresent()) return result('restricted');
      const cached = cache?.get(document,graph.folderUri);
      if (cached && cache.epoch() === cacheEpoch) return {...cached,cacheHit:true};
      const operation = Promise.resolve().then(async () => {
        if (!options.relationship) return vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider',uri);
        const p = options.symbol?.selectionRange?.start;
        if (options.documentVersion !== version || !p || !Number.isSafeInteger(p.line) || p.line < 0 ||
            p.line >= document.lineCount || !Number.isSafeInteger(p.character) || p.character < 0 ||
            p.character > document.lineAt(p.line).text.length) return { stale: true };
        const position = new vscode.Position(p.line,p.character);
        if (options.relationship === 'references') return vscode.commands.executeCommand('vscode.executeReferenceProvider',uri,position);
        const items = await vscode.commands.executeCommand('vscode.prepareCallHierarchy',uri,position);
        if (stale || !vscode.workspace.isTrusted || !rootPresent() || document.version !== version) return { stale: true };
        if (!Array.isArray(items) || !items.length) return undefined;
        if (items.length !== 1 || items[0]?.uri?.toString() !== uri.toString()) return { ambiguous: true };
        return vscode.commands.executeCommand(options.relationship === 'incoming' ?
          'vscode.provideIncomingCalls' : 'vscode.provideOutgoingCalls',items[0]);
      });
      providerStarted = true;
      const settled = operation.then(raw => ({ raw }), () => ({ failed: true })).finally(() => { if (timedOut) pending = false; });
      const deadline = Number.isSafeInteger(options.deadlineMs) ? Math.max(1,Math.min(5000,options.deadlineMs)) : 3000;
      const response = await Promise.race([settled,new Promise(resolve => { timer = setTimeout(() => resolve({ timeout: true }),deadline); })]);
      if (response.timeout) { timedOut = true; stale = true; return result('timeout'); }
      if (stale || document.version !== version || document.isClosed || !vscode.workspace.isTrusted || !rootPresent()) return result('stale');
      if (response.failed) return result('error');
      if (response.raw?.stale) return result('stale');
      if (response.raw?.ambiguous) return result('ambiguous');
      if (!Array.isArray(response.raw)) return result('unavailable');
      if (options.relationship) {
        const sourceFile = file;
        const relationships = [];
        const expires = Date.now() + deadline;
        let rejected = 0, evidenceTruncated = false;
        const span = r => {
          const valid = p => p && Number.isSafeInteger(p.line) && p.line >= 0 && Number.isSafeInteger(p.character) && p.character >= 0;
          if (!valid(r?.start) || !valid(r?.end) || r.start.line > r.end.line || (r.start.line === r.end.line && r.start.character > r.end.character)) return null;
          return {start:{line:r.start.line,character:r.start.character},end:{line:r.end.line,character:r.end.character}};
        };
        for (const item of response.raw.slice(0,300)) {
          if (Date.now() >= expires || stale) return result(stale ? 'stale' : 'timeout');
          const target = options.relationship === 'references' ? item : options.relationship === 'incoming' ? item?.from : item?.to;
          const p = (target?.selectionRange ?? target?.range)?.start;
          if (!target?.uri || !p || !Number.isSafeInteger(p.line) || p.line < 0 ||
              !Number.isSafeInteger(p.character) || p.character < 0) { rejected++; continue; }
          const prefix = folder.uri.path.replace(/\/$/,'') + '/';
          const file = typeof target.uri.path === 'string' && target.uri.path.startsWith(prefix) ? target.uri.path.slice(prefix.length) : '';
          const local = safeRelative(file) && knownSource(graph,file) && await containedSource(folder.uri,target.uri);
          const targetRange = span(target.selectionRange ?? target.range);
          if (!targetRange) { rejected++; continue; }
          const ranges = options.relationship === 'references' ? [target.range] : Array.isArray(item.fromRanges) ? item.fromRanges : [];
          if (ranges.length > 20) evidenceTruncated = true;
          const callsiteFile = options.relationship === 'outgoing' ? sourceFile : local ? file : null;
          const callsites = ranges.slice(0,20).map(span).filter(Boolean);
          relationships.push({ targetRange, callsites, callsiteFile, kind:options.relationship, name:typeof target.name === 'string' ? target.name.slice(0,512) : 'Reference',
            file:local ? file : null, line:p.line + 1, provenance:'language-provider', resolution:local ? 'candidate' : 'unresolved' });
        }
        if (stale || document.version !== version || !rootPresent() || !vscode.workspace.isTrusted) return result('stale');
        return result(relationships.length ? 'available' : 'empty',{relationships,rejected,truncated:response.raw.length>300 || evidenceTruncated, file, documentVersion:version});
      }
      const normalized = normalizeSymbols(response.raw,document);
      const value = result(normalized.symbols.length ? 'available' : 'empty', { ...normalized, file, documentVersion: version, language: document.languageId });
      cache?.put(document,graph.folderUri,value,cacheEpoch);
      return value;
    } finally {
      clearTimeout(timer);
      for (const subscription of subscriptions) subscription.dispose();
    }
  } catch { return result('error'); }
  finally { if (!providerStarted || !timedOut) pending = false; }
}
async function searchWorkspaceSymbols(vscode,folder,graph,query) {
  const result=(status,extra={})=>({status,matches:[],completeness:'unknown',...extra});
  const current=()=>vscode.workspace.isTrusted && graph.folderUri===folder.uri.toString() &&
    vscode.workspace.workspaceFolders?.some(f=>f.uri.toString()===graph.folderUri);
  if (!current() || typeof query!=='string' || query.length>128 || !query.trim()) return result('restricted');
  if (pending) return result('busy');
  pending=true;
  let timer, timedOut=false, stale=false, operation;
  const subscriptions=[];
  try {
    subscriptions.push(vscode.workspace.onDidChangeTextDocument(()=>{stale=true;}));
    subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(()=>{stale=true;}));
    operation=Promise.resolve().then(()=>vscode.commands.executeCommand('vscode.executeWorkspaceSymbolProvider',query.trim()));
    const settled=operation.then(raw=>({raw}),()=>({failed:true})).finally(()=>{if(timedOut) pending=false;});
    const expires=require('node:perf_hooks').performance.now()+3000;
    const response=await Promise.race([settled,new Promise(resolve=>{timer=setTimeout(()=>resolve({timeout:true}),3000);})]);
    if(response.timeout){timedOut=true;return result('timeout');}
    if(stale || !current()) return result('stale');
    if(response.failed) return result('error');
    if(!Array.isArray(response.raw)) return result('unavailable');
    const matches=[];
    const prefix=folder.uri.path.replace(/\/$/,'')+'/';
    for(const item of response.raw.slice(0,300)){
      if(stale || !current()) return result('stale');
      if(require('node:perf_hooks').performance.now()>=expires) return result('timeout');
      const uri=item?.location?.uri,p=item?.location?.range?.start;
      const file=typeof uri?.path==='string' && uri.path.startsWith(prefix)?uri.path.slice(prefix.length):'';
      if(!safeRelative(file) || !knownSource(graph,file) || typeof item.name!=='string' || item.name.length>512 ||
        !Number.isInteger(item.kind) || item.kind<0 || item.kind>25 ||
        !Number.isSafeInteger(p?.line) || p.line<0 || !Number.isSafeInteger(p?.character) || p.character<0) continue;
      if(!await containedSource(folder.uri,uri)) continue;
      matches.push({file,name:item.name,kind:item.kind,line:p.line,character:p.character});
      if(matches.length===100) break;
    }
    if(stale || !current()) return result('stale');
    if(require('node:perf_hooks').performance.now()>=expires) return result('timeout');
    return result(matches.length?'available':'empty',{matches,truncated:response.raw.length>300 || matches.length===100});
  } catch {return result('error');}
  finally {clearTimeout(timer);for(const sub of subscriptions) sub.dispose();if(!timedOut) pending=false;}
}
module.exports = { normalizeSymbols, requestDocumentSymbols, createSymbolCache, searchWorkspaceSymbols };
