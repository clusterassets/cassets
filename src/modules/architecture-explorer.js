'use strict';
const vscode = require('vscode');
const {discoverProjectCalls,projectCallGraph,projectCallSemantic,validCallNavigation}=require('./project-call-discovery');
const { discover, projectIntelligence, projectSemantic } = require('./architecture-core');
const { neighborhood, detail, disconnectedIndicators, engineeringMetrics } = require('./architecture-view-core');
const { layout, projectArchitecture, architectureEvidence, integrationEvidence } = require('./architecture-visual-core');
const { safeRelative, knownSource, boundedLine, containedSource } = require('./architecture-navigation');
const crypto = require('node:crypto');
const { requestDocumentSymbols, createSymbolCache, searchWorkspaceSymbols } = require('./architecture-provider');
const { analyzerFor, manifests } = require('./architecture-analyzers');

async function scanWorkspace(folder, options = {}) {
  const maxFiles = Math.min(Math.max(options.maxFiles || 1000, 1), 1000);
  const maxBytes = Math.min(Math.max(options.maxBytes || 256 * 1024, 1024), 1024 * 1024);
  if (!vscode.workspace.isTrusted) throw new Error('CAssets: Architecture scan requires Workspace Trust.');
  const started = process.hrtime.bigint();
  let admittedBytes = 0;
  const files = Object.create(null);
  const hashes = Object.create(null);
  const record = async (file, uri) => {
    const bytes = Buffer.from(await vscode.workspace.fs.readFile(uri));
    if (bytes.length > maxBytes) return false;
    admittedBytes += bytes.length;
    files[file] = bytes.toString('utf8');
    hashes[file] = crypto.createHash('sha256').update(bytes).digest('hex');
    return true;
  };
  const ignored = '**/{node_modules,.git,dist,build,coverage,.next,.turbo,vendor}/**';
  const uris = await vscode.workspace.findFiles(new vscode.RelativePattern(folder, '**/*'), ignored, Math.min(maxFiles * 8, 8000));
  const entries = [];
  const seen = new Set();
  const rootPath = folder.uri.path.replace(/\/$/, '');
  const discoveryLimit = Math.min(maxFiles * 8, 8000);
  let attempted = 0, skipped = 0, deferred = 0;
  const classifyUri = async uri => {
    const samePrefix = process.platform === 'win32' && folder.uri.scheme === 'file' ? uri.path.toLowerCase().startsWith(rootPath.toLowerCase() + '/') : uri.path.startsWith(rootPath + '/');
    const file = samePrefix ? uri.path.slice(rootPath.length + 1) : null;
    const add = (status, reason) => entries.push({ path: file, status, reason });
    if (!file || !safeRelative(file) || /[:\x00-\x1f\x7f]/.test(file)) {
      entries.push({ path: null, status: 'unsafe', reason: 'invalid-relative-path' }); skipped++; return;
    }
    if (seen.has(file)) return;
    seen.add(file);
    const name = file.split('/').pop();
    if (!analyzerFor(name) && !manifests.includes(name) && !/\.ya?ml$/.test(name) && name !== 'tsconfig.json' && name !== 'pytest.ini') {
      add('unsupported', 'no-reference-analyzer'); return;
    }
    if (attempted >= maxFiles) { add('deferred', 'file-budget'); deferred++; return; }
    attempted++;
    try {
      if (!await containedSource(folder.uri, uri)) { add('unsafe', 'containment-unverified'); skipped++; return; }
      const stat = await vscode.workspace.fs.stat(uri);
      if (stat.size > maxBytes || !await record(file, uri)) { add('oversized', 'byte-budget'); skipped++; return; }
      add('analysed', 'included-in-reference-graph');
    } catch { add('unreadable', 'file-access-failed'); skipped++; }
  };
  // Preserve optional root configuration without bypassing the scan budget.
  try {
    const configUri = vscode.Uri.joinPath(folder.uri, 'tsconfig.json');
    await vscode.workspace.fs.stat(configUri);
    await classifyUri(configUri);
  } catch { /* optional configuration absent or inaccessible; discovery may still report it */ }
  for (const uri of [...uris].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) {
    await classifyUri(uri);
  }
  const counts = { analysed: 0, unsupported: 0, unsafe: 0, oversized: 0, unreadable: 0, deferred: 0 };
  for (const entry of entries) counts[entry.status]++;
  const inventory = { entries, counts, discoveredUris: uris.length, discoveryLimit,
    discoveryTruncated: uris.length >= discoveryLimit,
    exclusions: { glob: ignored, count: null, reason: 'excluded paths not enumerated by discovery' },
    scope: 'returned-discovery-and-optional-root-config', completeness: 'unknown' };
  const result = discover(files, { maxEdges: options.maxEdges || 4000 });
  const scan = { ...result, scannedFiles: Object.keys(files).length, skippedFiles: skipped,
    inventory, truncated: result.truncated || deferred > 0 || inventory.discoveryTruncated, folder: folder.name, folderUri: folder.uri.toString() };
  const intelligence = projectIntelligence(scan, scan.folderUri, hashes);
  return { ...scan, performance: { elapsedMs: Number(process.hrtime.bigint()-started)/1e6, admittedBytes }, intelligence: { ...intelligence, completeness: { ...intelligence.completeness,
    scannedFiles: scan.scannedFiles, skippedFiles: scan.skippedFiles, inventoryCounts: counts, inventoryCompleteness: 'unknown' } } };
}

function mermaid(result) {
  const nodes = result.nodes.slice(0, 120);
  const included = new Set(nodes.map(node => node.id));
  const ids = new Map(nodes.map((node, i) => [node.id, 'n' + i]));
  const quote = value => String(value).replace(/["\\\r\n]/g, '_').slice(0, 90);
  const lines = ['flowchart LR'];
  for (const node of nodes) lines.push('  ' + ids.get(node.id) + '["' + quote(node.id) + '"]');
  for (const edge of result.edges) {
    if (included.has(edge.from) && included.has(edge.to)) lines.push('  ' + ids.get(edge.from) + ' --> ' + ids.get(edge.to));
  }
  return lines.join('\n');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
}
function symbolKind(kind) {
  return ['File','Module','Namespace','Package','Class','Method','Property','Field','Constructor','Enum','Interface','Function','Variable','Constant','String','Number','Boolean','Array','Object','Key','Null','Enum member','Struct','Event','Operator','Type parameter'][kind] || 'Symbol';
}
function sampledCallDiagram(sample,selected,base,filters={}) {
  if(sample?.status!=='available'||!base)return '';
  const overlay=projectCallSemantic(base,sample);
  const graph=projectCallGraph(overlay,filters.file||'',filters.relation||'all',filters.component||''), visual=layout(graph,'');
  const files=[...new Set(overlay.entities.filter(e=>e.kind==='SYMBOL').map(e=>e.path))].sort();
  const components=[...new Set(files.filter(p=>p.includes('/')).map(p=>p.split('/')[0]))].sort();
  const options=(values,current)=>values.map(v=>'<option value="'+escapeHtml(v)+'" '+(v===current?'selected':'')+'>'+escapeHtml(v||'All')+'</option>').join('');
  const controls='<label>Call file <select id="call-file">'+options(['',...files],filters.file||'')+'</select></label> <label>Component <select id="call-component">'+options(['',...components],filters.component||'')+'</select></label> <label>Relationship <select id="call-relation">'+options(['all','recursive','unresolved','resolved'],filters.relation||'all')+'</select></label>';
  const loops=graph.edges.filter(e=>e.from===e.to);
  for(const e of loops){if(visual.edges.length>=180)break;if(!visual.nodes.some(n=>n.id===e.from)){if(visual.nodes.length>=90)continue;const n=graph.nodes.find(n=>n.id===e.from);visual.nodes.push({...n,x:20,y:visual.height,width:190,height:60});visual.height+=100;}visual.edges.push(e);}
  visual.width=Math.max(visual.width,...visual.nodes.map(n=>n.x+n.width+30));
  const positions=new Map(visual.nodes.map(n=>[n.id,n]));
  const edges=visual.edges.map(e=>{
    const a=positions.get(e.from),b=positions.get(e.to);
    if(!a||!b)return '';
    if(e.from===e.to)return '<path d="M'+(a.x+a.width)+' '+(a.y+15)+' h20 v30 h-20" fill="none" stroke="currentColor" marker-end="url(#sample-arrow)"/>';
    const dx=b.x-a.x,dy=b.y-a.y,horizontal=Math.abs(dx)>=Math.abs(dy);
    const x1=a.x+(horizontal?(dx>0?a.width:0):a.width/2),x2=b.x+(horizontal?(dx>0?0:b.width):b.width/2);
    const y1=a.y+(horizontal?a.height/2:(dy>0?a.height:0)),y2=b.y+(horizontal?b.height/2:(dy>0?0:b.height));
    return '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="currentColor" marker-end="url(#sample-arrow)"/>';
  }).join('');
  const nodes=visual.nodes.map(n=>{
    const label=String(n.name||'Unknown'),file=n.file;
    return '<g><title>'+escapeHtml(label+' · '+(file||'Unresolved'))+'</title><rect x="'+n.x+'" y="'+n.y+'" width="'+n.width+'" height="'+n.height+'" rx="6" fill="var(--vscode-editorWidget-background)" stroke="currentColor"/><text x="'+(n.x+8)+'" y="'+(n.y+18)+'" fill="currentColor" font-size="11">'+escapeHtml(label.slice(0,26))+'</text><text x="'+(n.x+8)+'" y="'+(n.y+34)+'" fill="currentColor" font-size="9">'+escapeHtml((file||'Unresolved').slice(-28))+'</text></g>';
  }).join('');
  return controls+'<p>Call graph · '+(filters.file?'Filtered file: '+escapeHtml(filters.file):'All sampled files')+' · '+visual.nodes.length+' of '+graph.nodes.length+' nodes · '+visual.edges.length+' of '+graph.edges.length+' candidate edges. Coverage unknown.</p>'+(overlay?'<p>Canonical live overlay: '+(overlay.entities.length-base.entities.length)+' symbols · '+(overlay.unresolved.length-base.unresolved.length)+' unresolved calls.</p>':'')+'<div class="project-diagram"><svg width="'+visual.width+'" height="'+visual.height+'" role="img" aria-label="Sampled project calls"><defs><marker id="sample-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="currentColor"/></marker></defs>'+edges+nodes+'</svg></div><ul>'+graph.nodes.filter(n=>n.file).slice(0,90).map(n=>'<li>'+escapeHtml(n.name||'Unknown')+' · <button data-select="'+escapeHtml(n.file)+'">'+escapeHtml(n.file)+'</button> <button data-call-symbol="'+escapeHtml(n.id)+'" '+(Number.isSafeInteger(n.documentVersion)?'':'disabled')+'>Open verified range</button></li>').join('')+'</ul>';
}
function providerRelationshipDiagram(response) {
  if(response?.status!=='available')return '';
  const rows=(response.relationships||[]).slice(0,24);
  if(!rows.length)return '<p>No candidate relationships returned by the provider.</p>';
  const incoming=response.kind!=='outgoing';
  const height=Math.max(100,rows.length*58+20), center=height/2;
  const peers=rows.map((r,i)=>{
    const y=10+i*58,x=incoming?10:450;
    const fromX=incoming?230:400,toX=incoming?280:450;
    const label=String(r.name||'Unknown'), file=String(r.file||'Outside admitted graph / unresolved');
    return '<line x1="'+fromX+'" y1="'+(incoming?y+22:center)+'" x2="'+toX+'" y2="'+(incoming?center:y+22)+'" stroke="currentColor" marker-end="url(#provider-arrow)"/><g '+(r.file&&r.targetRange?'data-target="'+i+'" role="button" tabindex="0" aria-label="Open '+escapeHtml(label)+'"':'')+'><title>'+escapeHtml(label+' · '+file)+'</title><rect x="'+x+'" y="'+y+'" width="220" height="44" rx="6" fill="var(--vscode-editorWidget-background)" stroke="var(--vscode-focusBorder)"/><text x="'+(x+8)+'" y="'+(y+16)+'" font-size="12" fill="currentColor">'+escapeHtml(label.slice(0,30))+'</text><text x="'+(x+8)+'" y="'+(y+33)+'" font-size="10" fill="currentColor">'+escapeHtml(file.slice(-34))+'</text></g>';
  }).join('');
  return '<h3>Provider symbol relationships</h3><p>'+escapeHtml(response.kind)+' · '+rows.length+' of '+response.relationships.length+' candidate results. Provider coverage unknown; not runtime execution order.</p><div class="project-diagram"><svg width="680" height="'+height+'" role="group" aria-label="Provider symbol relationships"><defs><marker id="provider-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="currentColor"/></marker></defs>'+peers+'<rect x="280" y="'+(center-22)+'" width="120" height="44" rx="6" fill="var(--vscode-editorWidget-background)" stroke="var(--vscode-focusBorder)"/><text x="340" y="'+(center+4)+'" text-anchor="middle" font-size="11" fill="currentColor">'+escapeHtml(String(response.name||'Selected symbol').slice(0,18))+'</text></svg></div>';
}
function semanticMap(base, overlay, selectedIndex) {
  if (!overlay) return '';
  const symbols = overlay.entities.filter(e=>e.kind==='SYMBOL');
  const focus = symbols[selectedIndex] || symbols[0];
  if (!focus) return '';
  const edges = overlay.relationships.slice(base.relationships.length).filter(e=>e.source===focus.id || e.target===focus.id);
  const shown = edges.slice(0,24);
  const byId = new Map(overlay.entities.map(e=>[e.id,e]));
  const height = Math.max(100,shown.length*42+20);
  const center = height/2;
  const rows = shown.map((e,i)=>{
    const incoming = e.target===focus.id;
    const peer = byId.get(incoming?e.source:e.target);
    const y=10+i*42, x=incoming?10:480;
    const start=incoming?210:440, end=incoming?280:480;
    return '<line x1="'+start+'" y1="'+(incoming?y+16:center)+'" x2="'+end+'" y2="'+(incoming?center:y+16)+'" stroke="currentColor" marker-end="url(#semantic-arrow)"/><rect x="'+x+'" y="'+y+'" width="200" height="32" rx="5" fill="var(--vscode-editorWidget-background)" stroke="currentColor"/><text x="'+(x+5)+'" y="'+(y+13)+'" fill="currentColor" font-size="10">'+escapeHtml((peer?.name||peer?.path||'Unknown').slice(0,30))+'</text><text x="'+(x+5)+'" y="'+(y+26)+'" fill="currentColor" font-size="9">'+escapeHtml(e.kind+' · candidate')+'</text>';
  }).join('');
  return '<p>Selected symbol map · '+shown.length+' of '+edges.length+' candidate edges</p><svg viewBox="0 0 690 '+height+'" width="100%" role="img" aria-label="Selected symbol candidate relationships"><defs><marker id="semantic-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="currentColor"/></marker></defs>'+rows+'<rect x="280" y="'+(center-16)+'" width="160" height="32" rx="5" fill="var(--vscode-editorWidget-background)" stroke="currentColor"/><text x="360" y="'+(center+4)+'" text-anchor="middle" font-size="11" fill="currentColor">'+escapeHtml(focus.name.slice(0,24))+'</text></svg>';
}
const {icon} = require('./codesight-icons');
function integrationDiagram(graph) {
  const groups=integrationEvidence(graph);
  const rows=groups.map(g=>'<details><summary>'+icon('link')+' '+escapeHtml(g.category)+' · '+escapeHtml(g.name)+' · '+g.count+' references</summary><ul>'+g.evidence.map(e=>'<li><button data-select="'+escapeHtml(e.file)+'">'+escapeHtml(e.file)+'</button> <button data-open="'+escapeHtml(e.file)+'" data-line="'+boundedLine(e.line)+'">Open evidence</button> · '+escapeHtml(e.specifier)+'</li>').join('')+'</ul>'+(g.count>20?'<p>First 20 references shown.</p>':'')+'</details>').join('');
  return '<h3>Integration reference evidence</h3><p>Recognized JavaScript package references only. API frameworks, persistence, messaging and external clients are candidates; endpoints, credentials, deployed services and runtime connections are not established. Coverage unknown.</p>'+(rows||'<p>No recognized integration package references in the admitted snapshot.</p>');
}
function projectDrilldown(graph) {
  const evidence=architectureEvidence(graph);
  const groups=evidence.groups.slice(0,90).map((g,i)=>'<details id="project-group-'+i+'"><summary>'+escapeHtml(g.id)+' · '+g.files.length+' files</summary><ul>'+g.files.slice(0,100).map(file=>'<li><button data-select="'+escapeHtml(file)+'">'+escapeHtml(file)+'</button> <button data-open="'+escapeHtml(file)+'" data-line="1">Open source</button></li>').join('')+'</ul>'+(g.files.length>100?'<p>First 100 files; use source search for remaining files.</p>':'')+'</details>').join('');
  const boundaries=evidence.boundaries.slice(0,24).map(b=>'<details><summary>'+escapeHtml(b.manifest)+' · declared entry targets</summary><ul>'+b.entries.slice(0,24).map(e=>'<li>'+escapeHtml(e.field)+' → <button data-select="'+escapeHtml(e.target)+'">'+escapeHtml(e.target)+'</button> <button data-open="'+escapeHtml(e.target)+'" data-line="1">Open source</button></li>').join('')+'</ul></details>').join('');
  return '<h3>Declared application entry evidence</h3><p>Manifest declarations only; service and runtime boundaries are not established.</p>'+(boundaries||'<p>No declared local entry targets detected.</p>')+'<h3>Explore directory components</h3><p>Showing up to 90 of '+evidence.groups.length+' groups, including isolated groups. Select a file to focus source relationships.</p>'+groups;
}
function systemDiagram(graph) {
  const project=projectArchitecture(graph), visual=layout(project,'');
  const positions=new Map(visual.nodes.map(n=>[n.id,n]));
  const edges=visual.edges.map(e=>{
    const a=positions.get(e.from),b=positions.get(e.to);
    if(!a||!b)return '';
    const forward=b.x>a.x, same=a.x===b.x;
    const x1=same?a.x+a.width/2:a.x+(forward?a.width:0),x2=same?b.x+b.width/2:b.x+(forward?0:b.width);
    const y1=same?a.y+(b.y>a.y?a.height:0):a.y+a.height/2,y2=same?b.y+(b.y>a.y?0:b.height):b.y+b.height/2;
    return '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="currentColor" marker-end="url(#project-arrow)"><title>'+escapeHtml(e.from+' → '+e.to+' · '+e.count+' detected edges')+'</title></line>';
  }).join('');
  const groups=architectureEvidence(graph).groups.slice(0,90);
  const nodes=visual.nodes.map(n=>'<g data-project-group="'+groups.findIndex(g=>g.id===n.id)+'" tabindex="0" role="button" aria-label="Explore '+escapeHtml(n.id)+'"><title>'+escapeHtml(n.id)+'</title><rect x="'+n.x+'" y="'+n.y+'" width="'+n.width+'" height="'+n.height+'" rx="8" fill="var(--vscode-editorWidget-background)" stroke="var(--vscode-focusBorder)"/><text x="'+(n.x+8)+'" y="'+(n.y+24)+'" fill="currentColor" font-size="12">'+escapeHtml(n.id.slice(0,26))+'</text><text x="'+(n.x+8)+'" y="'+(n.y+44)+'" fill="currentColor" font-size="10">'+n.files+' files · '+n.internal+' internal edges</text></g>').join('');
  return '<p>'+project.nodes.length+' directory groups · '+project.edges.length+' cross-directory relationships · '+visual.nodes.length+' groups displayed. Coverage unknown. '+(visual.truncated||project.truncated?'Bounded or incomplete scan. ':'')+'Directory grouping is not inferred service topology.</p><div class="project-diagram"><svg width="'+visual.width+'" height="'+visual.height+'" role="img" aria-label="Project directory architecture"><defs><marker id="project-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="currentColor"/></marker></defs>'+edges+nodes+'</svg></div>'+(!visual.edges.length?'<p>No detected cross-directory relationships. Internal file dependencies remain available below.</p>':'');
}
function view(graph, selected, direction, depth, nonce, type = 'all', kind = 'all', symbolResult = null, relationshipResult = null, searchResult = null, projectCalls = null, callFilters = {}) {
  const disconnected = disconnectedIndicators(graph);
  const metrics = engineeringMetrics(graph);
  const slice = selected ? neighborhood(graph, selected, direction, depth) : layout(graph, '', direction, depth, type, kind);
  const item = detail(graph, selected);
  const visual = layout(graph, selected, direction, depth, type, kind);
  const types = [...new Set(graph.nodes.map(n => n.type))].sort();
  const kinds = [...new Set(graph.edges.map(e => e.kind))].sort();
  const selectable = graph.nodes.slice(0, 1000);
  if (selected && !selectable.some(n => n.id === selected)) selectable.unshift(graph.nodes.find(n => n.id === selected));
  const items = selectable.filter(Boolean).map(n =>
    '<option value="' + escapeHtml(n.id) + '"' + (n.id === selected ? ' selected' : '') + '>' + escapeHtml(n.id) + '</option>').join('');
  const lines = slice.edges.slice(0, 300).filter(e => e.evidence && typeof e.evidence.file === 'string').map(e =>
    '<tr><td><button data-select="' + escapeHtml(e.from) + '">' + escapeHtml(e.from) + '</button></td><td>' +
    escapeHtml(e.kind) + '</td><td><button data-select="' + escapeHtml(e.to) + '">' + escapeHtml(e.to) +
    '</button></td><td><button data-open="' + escapeHtml(e.evidence.file) + '" data-line="' + Number(e.evidence.line || 1) +
    '">Line ' + Number(e.evidence.line || 1) + '</button></td></tr>').join('');
  const positions = new Map(visual.nodes.map(n => [n.id, n]));
  const svgEdges = visual.edges.map((edge, i) => {
    const from = positions.get(edge.from), to = positions.get(edge.to);
    if (!from || !to) return '';
    const dx = to.x-from.x, dy = to.y-from.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const x1 = from.x + (horizontal ? (dx>=0?from.width:0) : from.width/2);
    const x2 = to.x + (horizontal ? (dx>=0?0:to.width) : to.width/2);
    const y1 = from.y + (horizontal ? from.height/2 : (dy>=0?from.height:0));
    const y2 = to.y + (horizontal ? to.height/2 : (dy>=0?0:to.height));
    return '<g role="button" tabindex="0" data-edge="' + i + '" aria-label="Open evidence for ' +
      escapeHtml(edge.from + ' to ' + edge.to) + '"><line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
      '" stroke="currentColor" stroke-opacity=".5" stroke-width="2" marker-end="url(#arrow)"/><line x1="' + x1 +
      '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="transparent" stroke-width="16"/></g>';
  }).join('');
  const svgNodes = visual.nodes.map(n => '<g data-node="' + escapeHtml(n.id) + '" role="button" tabindex="0" aria-label="Select ' +
    escapeHtml(n.id) + '"><title>' + escapeHtml(n.id) + '</title><rect x="' + n.x + '" y="' + n.y + '" width="' + n.width + '" height="' + n.height +
    '" rx="8" fill="' + (n.id === selected ? 'var(--vscode-button-background)' : 'var(--vscode-editorWidget-background)') +
    '" stroke="var(--vscode-focusBorder)"/><text x="' + (n.x+8) + '" y="' + (n.y+24) +
    '" fill="var(--vscode-foreground)" font-size="12">' + escapeHtml(n.id.length > 27 ? n.id.slice(0,24)+'…' : n.id) +
    '</text><text x="' + (n.x+8) + '" y="' + (n.y+44) + '" fill="var(--vscode-descriptionForeground)" font-size="10">' +
    escapeHtml(n.type) + '</text></g>').join('');
  const issues = [...(item?.unresolved || []).map(x => 'Unresolved: ' + x.specifier + ' (line ' + x.line + ')'),
    ...(item?.external || []).map(x => 'External: ' + x.specifier + ' (line ' + x.line + ')')];
  const semantic = graph.intelligence && symbolResult ? projectSemantic(graph.intelligence,symbolResult,relationshipResult?.selectedIndex,relationshipResult) : null;
  const symbolRows = (symbolResult?.symbols || []).map((symbol, index) => '<li><button data-symbol="' + index + '">' + escapeHtml(symbol.name) + '</button> · ' + escapeHtml(symbolKind(symbol.kind)) + ' · Line ' + (symbol.selectionRange.start.line + 1) + ' <button data-rel="references" data-index="' + index + '">References</button><button data-rel="incoming" data-index="' + index + '">Callers</button><button data-rel="outgoing" data-index="' + index + '">Callees</button></li>').join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>CAssets Architecture Explorer</title>
<style nonce="${nonce}">body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);background:var(--vscode-editor-background);padding:20px}input{background:var(--vscode-input-background);color:var(--vscode-input-foreground);padding:8px;max-width:100%}.toolbar,.quick-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}details{margin:12px 0;padding:10px;border:1px solid var(--vscode-panel-border)}button[aria-pressed=true]{outline:2px solid var(--vscode-focusBorder)}button,select{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border:0;padding:6px;margin:3px;max-width:100%}button{cursor:pointer}table{border-collapse:collapse;width:100%}td,th{padding:7px;border-bottom:1px solid var(--vscode-panel-border);text-align:left;overflow-wrap:anywhere}section{margin:16px 0;border:1px solid var(--vscode-panel-border);padding:12px}small{color:var(--vscode-descriptionForeground)}summary{cursor:pointer;font-weight:600;padding:4px}button:focus-visible,summary:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--vscode-focusBorder)}button:disabled{opacity:.55;cursor:default}li{margin:6px 0;overflow-wrap:anywhere}.project-diagram{overflow:auto;max-height:560px}#graph-viewport{overflow:auto;max-height:560px;border:1px solid var(--vscode-panel-border)}.cs-icon{width:18px;height:18px;vertical-align:middle;flex-shrink:0}h1 .cs-icon{width:30px;height:30px;color:var(--vscode-textLink-foreground)}h2 .cs-icon,summary .cs-icon{color:var(--vscode-textLink-foreground)}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:16px 0}.metric{display:grid;grid-template-columns:24px 1fr;gap:5px 8px;align-items:center;padding:12px;border:1px solid var(--vscode-panel-border);border-radius:8px;background:var(--vscode-editorWidget-background);border-top:3px solid currentColor}.metric strong{font-size:24px;color:var(--vscode-foreground)}.metric span{grid-column:2;color:var(--vscode-foreground);font-size:12px}.metric.files{color:var(--vscode-charts-blue,#3794ff)}.metric.edges{color:var(--vscode-charts-green,#89d185)}.metric.warning{color:var(--vscode-editorWarning-foreground,#cca700)}.metric.external{color:var(--vscode-charts-purple,#b180d7)}button{border-radius:5px}details,section{border-radius:8px}button[aria-pressed=false]{background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground)}@media(prefers-reduced-motion:no-preference){button{transition:background-color .12s}}button:hover{background:var(--vscode-button-hoverBackground)}</style></head><body>
<h1>${icon("network")} Architecture Explorer</h1><small>Static, provisional source references only. No runtime behavior or conformance is implied. ${graph.truncated ? 'Scan truncated.' : ''}</small>
<details id="coverage"><summary>${icon("info-circle")} Scan coverage and limitations</summary><p>${graph.intelligence ? 'Intelligence schema v' + graph.intelligence.schemaVersion + ' · ' + graph.intelligence.entities.length + ' indexed files · Inventory completeness unknown' : 'Legacy graph'} </p>
${graph.inventory ? '<p>Inventory: ' + Object.entries(graph.inventory.counts).map(([status,count]) => escapeHtml(status) + ': ' + count).join(' · ') + ' · Excluded paths not enumerated</p>' : ''}
</details><div class="metrics" aria-label="Scan metrics">${[['file-code','Files',graph.nodes.length,'files'],['network','Local edges',graph.edges.length,'edges'],['alert-triangle','Unresolved',graph.unresolved.length,'warning'],['external-link','External',graph.external.length,'external']].map(([glyph,label,count,tone])=>'<div class="metric '+tone+'">'+icon(glyph)+'<strong>'+count+'</strong><span>'+label+'</span></div>').join('')}</div>
<section><h2>${icon("network")} Project system architecture</h2>${systemDiagram(graph)}<details id="project-calls"><summary>Project call discovery</summary><button id="project-call-start" ${projectCalls?.status==="loading"?"disabled":""}>Discover bounded calls</button><button id="project-call-cancel" ${projectCalls?.status==="loading"?"":"disabled"}>Cancel</button><p>${escapeHtml(projectCalls?.status||"Not requested")} · Coverage unknown · Up to 12 files / 24 relationship requests</p>${projectCalls?.status==="available"?`<p>${projectCalls.attempted} of ${projectCalls.eligible} eligible files attempted · ${projectCalls.queried} relationship requests (${projectCalls.incoming||0} incoming / ${projectCalls.outgoing||0} outgoing) · ${projectCalls.relationships.length} candidate calls · ${projectCalls.truncated?'Bounded / incomplete':'Sample finished'}</p>${sampledCallDiagram(projectCalls,selected,graph.intelligence,callFilters)}`:""}</details>${integrationDiagram(graph)}<details><summary>Deployment and infrastructure inventory</summary><p>Declared file evidence only; runtime topology and deployment status unknown. Showing ${(graph.configuration?.infrastructure||[]).length} of ${graph.configuration?.infrastructureCount||0} detected files.</p><ul>${(graph.configuration?.infrastructure||[]).map(i=>'<li>'+escapeHtml(i.kind)+' · <button data-select="'+escapeHtml(i.file)+'">'+escapeHtml(i.file)+'</button> <button data-open="'+escapeHtml(i.file)+'" data-line="1">Open source</button></li>').join('')}</ul></details>${projectDrilldown(graph)}</section><h2>${icon("file-code")} Source code relationships</h2><div class="toolbar"><label for="search-node">Find a file or module</label><input id="search-node" type="search" placeholder="Search files…" aria-controls="node"><button id="find-file">${icon("search")} Find</button><button id="open" ${selected ? "" : "disabled"}>${icon("external-link")} Open source</button></div>
<div class="quick-actions" role="group" aria-label="Connection direction"><button id="show-both" aria-pressed="${direction==='both'}">${icon("network")} Connections</button><button id="show-uses" aria-pressed="${direction==='outgoing'}">${icon("arrow-up-right")} Uses</button><button id="show-used-by" aria-pressed="${direction==='incoming'}">${icon("arrow-down-left")} Used by</button></div>
<label for="node">Focused file</label><select id="node"><option value="" ${selected === "" ? "selected" : ""}>Overall connected architecture</option>${items}</select><p id="file-match-count" role="status"></p><p id="action-status" role="status" aria-live="polite">Ready</p>
<details id="advanced"><summary>${icon("adjustments")} Advanced filters and export</summary>
<label for="direction">Relationships</label><select id="direction"><option value="both" ${direction==='both'?'selected':''}>Both</option><option value="incoming" ${direction==='incoming'?'selected':''}>Incoming</option><option value="outgoing" ${direction==='outgoing'?'selected':''}>Outgoing</option></select>
<label for="depth">Depth</label><select id="depth">${[1,2,3,4].map(n=>'<option value="'+n+'" '+(depth===n?'selected':'')+'>'+n+'</option>').join('')}</select>
<label for="type">File type</label><select id="type"><option value="all">All</option>${types.map(t => '<option value="'+escapeHtml(t)+'" '+(type===t?'selected':'')+'>'+escapeHtml(t)+'</option>').join('')}</select>
<label for="kind">Relationship</label><select id="kind"><option value="all">All</option>${kinds.map(k => '<option value="'+escapeHtml(k)+'" '+(kind===k?'selected':'')+'>'+escapeHtml(k)+'</option>').join('')}</select>
<button id="mermaid">${icon("download")} Export Mermaid</button></details>
<section><h2>${escapeHtml(selected || "Overall connected architecture")}</h2><p>${selected ? "Focused file" : "Connected files only · isolated files remain in inventory · direction and depth apply to focused files"}</p><p>Type: ${escapeHtml(item?.node.type || 'unknown')} · Analyzer: ${escapeHtml(item?.node.analyzer || 'none')}</p><p>Incoming: ${item?.incoming.length || 0} · Outgoing: ${item?.outgoing.length || 0} · View: ${slice.nodes.length} nodes, ${slice.edges.length} edges ${slice.truncated ? '(bounded)' : ''}</p></section>
<section><h2>${icon("network")} Dependency map</h2><small>Showing ${visual.nodes.length} nodes / ${visual.edges.length} edges (maximum 90 / 180). ${visual.truncated ? "View bounded; select a file to explore further." : ""} ${visual.edges.length === 0 ? "No detected connections in this view. Review unresolved references and scan coverage." : "Select a node to explore; select an edge to open evidence."} ${visual.truncated ? 'View truncated.' : ''}</small>
<div class="actions"><button id="zoom-in">${icon("zoom-in")} Zoom +</button><button id="zoom-out">${icon("zoom-out")} Zoom −</button><button id="zoom-reset">${icon("maximize")} Reset view</button></div>
<div id="graph-viewport" tabindex="0" aria-label="Dependency graph; use buttons for zoom">
<svg id="architecture-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${visual.width} ${visual.height}" width="${visual.width}" height="${visual.height}" role="img" aria-label="Architecture dependencies">
<defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="currentColor"/></marker></defs>${svgEdges}${svgNodes}</svg></div></section>
${graph.nodes.length === 0 ? '<p role="alert">No source files admitted. Expand Scan coverage and limitations to inspect discovery and rejection counts. Dependency installation is not required for static discovery.</p>' : ''}
<details id="engineering-metrics"><summary>${icon("network")} Engineering metrics</summary>
<p>Detected file relationships only · unique directed file pairs, including self-links · coverage unknown. ${metrics.scanTruncated?'Scan truncated.':''} Not a quality score or runtime call graph.</p>
<div class="metrics" aria-label="Engineering metrics">${[['link','Unique directed pairs',metrics.uniquePairs,'edges'],['alert-triangle','Candidate cycle groups',metrics.cycleGroups,'warning'],['file-code','Files in candidate cycles',metrics.cyclicFiles,'external']].map(([glyph,label,count,tone])=>'<div class="metric '+tone+'">'+icon(glyph)+'<strong>'+count+'</strong><span>'+label+'</span></div>').join('')}</div>
${[['Fan-in (distinct detected sources)',metrics.topFanIn,'fanIn'],['Fan-out (distinct detected targets)',metrics.topFanOut,'fanOut']].map(([label,rows,key])=>'<h3>'+label+'</h3><p>Up to 20 nonzero results.</p><ul>'+rows.map(r=>'<li><button data-select="'+escapeHtml(r.file)+'">'+escapeHtml(r.file)+'</button> · '+r[key]+'</li>').join('')+'</ul>').join('')}
<h3>Scan measurement</h3><p>${graph.performance ? Math.round(graph.performance.elapsedMs)+' ms elapsed · '+graph.performance.admittedBytes+' admitted source bytes' : 'Not measured'} · excludes rendering and native provider requests; not peak memory.</p>
<h3>Candidate circular dependency groups</h3><p>Up to 20 groups and 20 members per group. Static candidates, not proven runtime cycles.</p>
${metrics.cycles.map(c=>'<p>'+c.size+' files · '+c.files.map(file=>'<button data-select="'+escapeHtml(file)+'">'+escapeHtml(file)+'</button>').join(' ')+'</p>').join('')||'<p>No candidate cycles detected in admitted graph.</p>'}
</details>
<details id="entry-diagram"><summary>${icon("network")} Declared entry-point diagram</summary>
<p>Manifest declarations only · not runtime execution flow · coverage unknown.</p>
<p>Showing ${Math.min(24,graph.configuration?.entries?.length || 0)} of ${graph.configuration?.entryCount || 0} declared local targets. ${graph.truncated?'Scan truncated.':''}</p>
${(graph.configuration?.entries || []).slice(0,24).map(e=>'<div class="toolbar" role="group" aria-label="Declared entry relationship"><button data-select="'+escapeHtml(e.file)+'">'+icon('file-code')+' '+escapeHtml(e.file)+'</button><span>'+escapeHtml(e.field)+' →</span><button data-select="'+escapeHtml(e.target)+'">'+icon('code')+' '+escapeHtml(e.target)+'</button><button data-open="'+escapeHtml(e.target)+'" data-line="1">'+icon('external-link')+' Open source</button></div>').join('') || '<p>No declared local entry targets in admitted snapshot.</p>'}
</details>
<details id="workspace-search" ${searchResult?"open":""}><summary>${icon("search")} Search workspace symbols</summary><label for="symbol-query">Symbol name</label><input id="symbol-query" maxlength="128" value="${escapeHtml(searchResult?.query || '')}"><button id="symbol-search" ${searchResult?.status==='loading'?'disabled':''}>${icon("search")} Search symbols</button><p>${escapeHtml(searchResult?.status || 'Not requested')} · Admitted files only · Coverage unknown ${searchResult?.truncated?'· Results bounded':''}</p><ul>${(searchResult?.matches||[]).map((m,i)=>'<li><button data-search-result="'+i+'">'+escapeHtml(m.name)+'</button> · '+escapeHtml(m.file)+' · '+escapeHtml(symbolKind(m.kind))+'</li>').join('')}</ul></details>
<details id="file-symbols" ${symbolResult?"open":""}><summary>${icon("code")} Inspect file symbols</summary><button id="symbols" ${selected && symbolResult?.status !== "loading" ? "" : "disabled"}>${icon("code")} Inspect symbols</button><p>${escapeHtml(symbolResult?.status || "Not requested")} ${symbolResult?.cacheHit ? "· Cached (session)" : ""} · Provider coverage unknown</p>${symbolResult?.truncated ? "<p>Results bounded.</p>" : ""}<ul>${symbolRows}</ul></details>
<details id="symbol-relationships" ${relationshipResult?"open":""}><summary>${icon("network")} Symbol relationships</summary>${semantic ? '<p>Canonical live overlay: ' + semantic.entities.filter(e=>e.kind==='SYMBOL').length + ' symbols · ' + (semantic.relationships.length-graph.intelligence.relationships.length) + ' additional candidate edges</p>' : ''}${providerRelationshipDiagram(relationshipResult)}${semanticMap(graph.intelligence,semantic,relationshipResult?.selectedIndex)}<p>${escapeHtml(relationshipResult?.status || 'Not requested')} · ${escapeHtml(relationshipResult?.kind || '')} · ${escapeHtml(relationshipResult?.name || '')} · Provider coverage unknown</p>${relationshipResult?.truncated ? '<p>Results bounded.</p>' : ''}<ul>${(relationshipResult?.relationships || []).map((r,i) => '<li>' + (r.file ? '<button data-target="'+i+'">Open target</button> ' : '') + (r.callsiteFile && r.callsites?.length ? '<button data-site="'+i+'">Open first evidence</button> ' : '') + escapeHtml(r.name) + ' · ' + escapeHtml(r.file || 'Outside admitted graph / unresolved') + ' · Line ' + r.line + '</li>').join('')}</ul></details>
<details id="file-evidence"><summary>${icon("list-details")} Evidence-linked relationships</summary><table><thead><tr><th>From</th><th>Kind</th><th>To</th><th>Evidence</th></tr></thead><tbody>${lines || '<tr><td colspan="4">No relationships in selected view.</td></tr>'}</tbody></table></details>
<details id="framework-insights"><summary>${icon("adjustments")} Framework and configuration intelligence</summary>
${graph.configuration ? '<div class="metrics">'+[['code','Framework signals',graph.configuration.signalCount,'files'],['file-code','Configuration files',graph.configuration.configCount,'external'],['link','Declared local entry targets',graph.configuration.entryCount,'edges']].map(([glyph,label,count,tone])=>'<div class="metric '+tone+'">'+icon(glyph)+'<strong>'+count+'</strong><span>'+label+'</span></div>').join('')+'</div><p>Admitted snapshot only. Signals do not prove runtime use. Coverage unknown.</p><h3>Framework evidence</h3><ul>'+graph.configuration.signals.map(s=>'<li>'+icon('code')+' '+escapeHtml(s.name)+' · '+escapeHtml(s.method)+' · <button data-select="'+escapeHtml(s.file)+'">'+escapeHtml(s.file)+'</button></li>').join('')+'</ul><h3>Declared entry targets</h3><ul>'+graph.configuration.entries.map(e=>'<li><button data-select="'+escapeHtml(e.file)+'">'+escapeHtml(e.file)+'</button> · '+escapeHtml(e.field)+' → <button data-select="'+escapeHtml(e.target)+'">'+escapeHtml(e.target)+'</button></li>').join('')+'</ul><h3>Configuration inventory</h3><ul>'+graph.configuration.configs.map(file=>'<li><button data-select="'+escapeHtml(file)+'">'+icon('file-code')+' '+escapeHtml(file)+'</button></li>').join('')+'</ul><p>Each list shows up to 100 evidence records.</p>' : '<p>Configuration evidence unavailable.</p>'}</details>
<details id="disconnected"><summary>${icon("alert-triangle")} Potential disconnected files · ${disconnected.total}</summary>
<div class="metrics"><div class="metric warning">${icon("link")}<strong>${disconnected.total}</strong><span>No detected incoming links</span></div><div class="metric external">${icon("file-code")}<strong>${disconnected.isolated}</strong><span>No detected local connections</span></div></div>
<p>Snapshot candidates only, not unused code. Entry points, dynamic imports, framework discovery, tests and external consumers may be valid. Coverage unknown. ${disconnected.scanTruncated?'Scan truncated.':''} Showing ${disconnected.candidates.length} of ${disconnected.total}.</p>
<ul>${disconnected.candidates.map(c=>'<li><button data-select="'+escapeHtml(c.file)+'">'+icon('network')+' '+escapeHtml(c.file)+'</button> <button data-open="'+escapeHtml(c.file)+'" data-line="1">'+icon('external-link')+' Open source</button> · '+escapeHtml(c.classification==='no-detected-incoming'?'No detected incoming links':'No detected local connections')+(c.unresolvedOrExternal?' · Unresolved or external references present':'')+'</li>').join('')||'<li>No candidates in admitted snapshot.</li>'}</ul></details>
<details id="unresolved"><summary>${icon("alert-triangle")} Unresolved / external references</summary><ul>${issues.slice(0,80).map(x=>'<li>'+escapeHtml(x)+'</li>').join('') || '<li>None for selected source.</li>'}</ul></details>
<script nonce="${nonce}">const api=acquireVsCodeApi();const send=(action,extra={})=>{api.setState({...api.getState(),focus:focusKey()});document.getElementById('action-status').textContent='Requested: '+action;api.postMessage({action,...extra})};const saved=api.getState()||{};document.querySelectorAll('[data-call-symbol]').forEach(b=>b.addEventListener('click',()=>send('project-call-open',{id:b.dataset.callSymbol})));for(const id of ['call-file','call-component','call-relation'])document.getElementById(id)?.addEventListener('change',()=>send('project-call-filter',{file:document.getElementById('call-file').value,component:document.getElementById('call-component').value,relation:document.getElementById('call-relation').value}));document.getElementById('project-call-start').addEventListener('click',()=>send('project-call-start'));document.getElementById('project-call-cancel').addEventListener('click',()=>send('project-call-cancel'));const revealGroup=e=>{const g=e.target.closest('[data-project-group]');if(!g)return;if(e.type==='keydown'&&e.key!=='Enter'&&e.key!==' ')return;const d=document.getElementById('project-group-'+g.dataset.projectGroup);if(d){e.preventDefault();d.open=true;d.scrollIntoView({block:'nearest'});d.querySelector('summary')?.focus();}};document.addEventListener('click',revealGroup);document.addEventListener('keydown',revealGroup);for(const d of document.querySelectorAll('details[id]')){if(typeof saved.expanded?.[d.id]==='boolean')d.open=saved.expanded[d.id];d.addEventListener('toggle',()=>api.setState({...api.getState(),expanded:{...api.getState()?.expanded,[d.id]:d.open}}));}const focusKey=()=>{const a=document.activeElement;if(!a)return null;if(a.dataset?.node)return {kind:'node',id:a.dataset.node};if(a.dataset?.edge)return {kind:'edge',id:a.dataset.edge};if(a.id)return {kind:'id',id:a.id};return null};const selectState=()=>({selected:document.getElementById('node').value,direction:document.getElementById('direction').value,depth:Number(document.getElementById('depth').value),type:document.getElementById('type').value,kind:document.getElementById('kind').value});const sendSelect=(selected)=>{api.setState({...api.getState(),focus:focusKey()});send('select',{...selectState(),selected})};const search=document.getElementById('search-node');const nodeSelect=document.getElementById('node');const filterFiles=()=>{const q=search.value.trim().toLowerCase();let count=0;for(const option of nodeSelect.options){option.hidden=!!q&&!option.value.toLowerCase().includes(q);if(!option.hidden)count++;}document.getElementById('file-match-count').textContent=count+' matching files';};const findFile=()=>{const match=Array.from(nodeSelect.options).find(o=>!o.hidden&&o.value);if(match){nodeSelect.value=match.value;sendSelect(match.value)}};search.addEventListener('input',filterFiles);search.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();findFile()}});document.getElementById('find-file').addEventListener('click',findFile);filterFiles();for(const [id,value] of [['show-both','both'],['show-uses','outgoing'],['show-used-by','incoming']])document.getElementById(id).addEventListener('click',()=>{document.getElementById('direction').value=value;sendSelect(nodeSelect.value)});for(const id of ['node','direction','depth','type','kind'])document.getElementById(id).addEventListener('change',()=>sendSelect(document.getElementById('node').value));document.getElementById('open').addEventListener('click',()=>send('open',{file:document.getElementById('node').value,line:1}));document.getElementById('symbol-search').addEventListener('click',()=>send('symbol-search',{query:document.getElementById('symbol-query').value}));document.querySelectorAll('[data-search-result]').forEach(b=>b.addEventListener('click',()=>send('search-open',{index:Number(b.dataset.searchResult)})));document.getElementById('symbols').addEventListener('click',()=>send('symbols'));document.querySelectorAll('[data-target],[data-site]').forEach(b=>{const open=()=>send('relationship-open',{index:Number(b.dataset.target??b.dataset.site),site:b.dataset.site!==undefined});b.addEventListener('click',open);if(b.tagName.toLowerCase()==='g')b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});});document.querySelectorAll('[data-rel]').forEach(b=>b.addEventListener('click',()=>send('relationships',{kind:b.dataset.rel,index:Number(b.dataset.index)})));document.querySelectorAll('[data-symbol]').forEach(b=>b.addEventListener('click',()=>send('symbol-open',{index:Number(b.dataset.symbol)})));document.getElementById('mermaid').addEventListener('click',()=>send('mermaid'));document.querySelectorAll('[data-select]').forEach(b=>b.addEventListener('click',()=>sendSelect(b.dataset.select)));const svg=document.getElementById('architecture-svg');const viewport=document.getElementById('graph-viewport');let scale=Math.max(.4,Math.min(2.5,Number(saved.scale)||1));const apply=()=>{svg.setAttribute('width',String(${visual.width}*scale));svg.setAttribute('height',String(${visual.height}*scale));api.setState({...api.getState(),scale,scrollLeft:viewport.scrollLeft,scrollTop:viewport.scrollTop})};document.getElementById('zoom-in').addEventListener('click',()=>{scale=Math.min(2.5,scale+.2);apply()});document.getElementById('zoom-out').addEventListener('click',()=>{scale=Math.max(.4,scale-.2);apply()});document.getElementById('zoom-reset').addEventListener('click',()=>{scale=1;apply();viewport.scrollTo(0,0)});let dragging=false,startX=0,startY=0,scrollX=0,scrollY=0;viewport.addEventListener('pointerdown',e=>{if(e.target.closest('[data-node],[data-edge]'))return;dragging=true;startX=e.clientX;startY=e.clientY;scrollX=viewport.scrollLeft;scrollY=viewport.scrollTop});viewport.addEventListener('pointermove',e=>{if(dragging){viewport.scrollLeft=scrollX-(e.clientX-startX);viewport.scrollTop=scrollY-(e.clientY-startY)}});viewport.addEventListener('pointerup',()=>dragging=false);viewport.addEventListener('pointercancel',()=>dragging=false);apply();viewport.scrollLeft=Number(saved.scrollLeft)||0;viewport.scrollTop=Number(saved.scrollTop)||0;viewport.addEventListener('scroll',()=>api.setState({...api.getState(),scale,scrollLeft:viewport.scrollLeft,scrollTop:viewport.scrollTop}));svg.querySelectorAll('[data-edge]').forEach(e=>{const open=()=>send('edge',{index:Number(e.dataset.edge)});e.addEventListener('click',open);e.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}})});const restore=()=>{const f=saved.focus;if(!f)return;let target=null;if(f.kind==='id')target=document.getElementById(f.id);else if(f.kind==='node')target=Array.from(svg.querySelectorAll('[data-node]')).find(n=>n.dataset.node===f.id);else if(f.kind==='edge')target=Array.from(svg.querySelectorAll('[data-edge]')).find(n=>n.dataset.edge===f.id);(target||document.getElementById('node')).focus()};svg.querySelectorAll('[data-node]').forEach(n=>{const select=()=>sendSelect(n.dataset.node);n.addEventListener('click',select);n.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}})});document.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>send('open',{file:b.dataset.open,line:Number(b.dataset.line)})));restore();</script>
</body></html>`;
}

async function showArchitectureExplorer(folder, options = {}) {
  if (!folder) { vscode.window.showInformationMessage('CAssets: open a workspace first.'); return; }
  if (!vscode.workspace.isTrusted) { vscode.window.showWarningMessage('CAssets: Trust this workspace to scan architecture.'); return; }
  let result;
  try {
    result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'CodeSight: scanning architecture' }, () => scanWorkspace(folder, options));
  } catch {
    vscode.window.showErrorMessage('CodeSight: architecture scan failed. Check workspace access and retry.');
    return;
  }
  const panel = vscode.window.createWebviewPanel('cassets.architectureExplorer', 'CAssets · Architecture Explorer',
    vscode.ViewColumn.One, { enableScripts: true });
  const nonce = crypto.randomBytes(16).toString('hex');
  let selected = '';
  let direction = 'both', depth = 1, type = 'all', kind = 'all';
  const symbolCache = createSymbolCache();
  let searchResult = null, searchGeneration = 0;
  const clearSearch = () => { searchGeneration++; searchResult=null; };
  let relationshipResult = null;
  let projectCalls=null, projectEpoch=0, projectRunning=false, callFilters={};
  const clearProject=()=>{projectEpoch++;projectCalls=null;callFilters={};};
  let symbolResult = null, generation = 0, disposed = false;
  const render = () => { if (!disposed) panel.webview.html = view(result, selected, direction, depth, nonce, type, kind, symbolResult, relationshipResult, searchResult, projectCalls, callFilters); };
  const invalidate = () => { generation++; symbolResult = null; relationshipResult = null; };
  const changes = vscode.workspace.onDidChangeTextDocument(e => {
    const hadProject=Boolean(projectCalls); clearProject(); symbolCache.clear();
    const hadSearch=Boolean(searchResult); clearSearch();
    if (relationshipResult || (selected && e.document.uri.toString() === vscode.Uri.joinPath(folder.uri, selected).toString())) { invalidate(); render(); } else if(hadSearch||hadProject) render();
  });
  const roots = vscode.workspace.onDidChangeWorkspaceFolders(() => { clearProject(); symbolCache.clear(); clearSearch(); invalidate(); render(); });
  const closed = vscode.workspace.onDidCloseTextDocument(() => { clearProject(); symbolCache.clear(); clearSearch(); invalidate(); render(); });
  const configuration = vscode.workspace.onDidChangeConfiguration(() => { clearProject(); symbolCache.clear(); clearSearch(); invalidate(); render(); });
  const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder,'**/*'));
  const diskChanged = () => { const hadProject=Boolean(projectCalls); clearProject(); if(hadProject)render(); symbolCache.clear(); const hadSearch=Boolean(searchResult); clearSearch(); if (symbolResult || relationshipResult || hadSearch) { invalidate(); render(); } };
  watcher.onDidChange(diskChanged); watcher.onDidCreate(diskChanged); watcher.onDidDelete(diskChanged);
  panel.onDidDispose(() => { disposed = true; clearProject(); clearSearch(); invalidate(); symbolCache.clear(); changes.dispose(); roots.dispose(); closed.dispose(); configuration.dispose(); watcher.dispose(); });
  panel.webview.onDidReceiveMessage(async message => {
    try {
    if (!vscode.workspace.workspaceFolders?.some(f => f.uri.toString() === result.folderUri)) return;
    if (!message || typeof message.action !== 'string') return;
    if(message.action==='project-call-open'){
      if(disposed||!vscode.workspace.isTrusted||projectCalls?.status!=='available'||typeof message.id!=='string'||!result.intelligence)return;
      const ticket=projectEpoch;
      const graph=projectCallGraph(projectCallSemantic(result.intelligence,projectCalls),callFilters.file||'',callFilters.relation||'all',callFilters.component||'');
      const node=graph.nodes.filter(n=>n.file).slice(0,90).find(n=>n.id===message.id);
      if(!node||!knownSource(result,node.file)||!Number.isSafeInteger(node.documentVersion))return;
      const current=()=>!disposed&&ticket===projectEpoch&&vscode.workspace.isTrusted&&vscode.workspace.workspaceFolders?.some(f=>f.uri.toString()===result.folderUri);
      const uri=vscode.Uri.joinPath(folder.uri,node.file);
      if(!await containedSource(folder.uri,uri)||!current())return;
      const stat=await vscode.workspace.fs.stat(uri);
      if(stat.size>1024*1024||!current())return;
      const document=await vscode.workspace.openTextDocument(uri);
      if(!current()||!validCallNavigation(node,document)){vscode.window.showWarningMessage('CodeSight: stale or invalid call evidence; rediscover calls.');return;}
      const editor=await vscode.window.showTextDocument(document,{preview:true});
      if(!current()||!validCallNavigation(node,document))return;
      const {start,end}=node.range;
      editor.selection=new vscode.Selection(start.line,start.character,end.line,end.character);
      editor.revealRange(new vscode.Range(start.line,start.character,end.line,end.character));
    } else if(message.action==='project-call-filter'){
      if(projectCalls?.status!=='available'||!vscode.workspace.isTrusted)return;
      const files=new Set(result.nodes.map(n=>n.id));
      const components=new Set([...files].filter(p=>p.includes('/')).map(p=>p.split('/')[0]));
      callFilters={file:files.has(message.file)?message.file:'',component:components.has(message.component)?message.component:'',relation:['all','recursive','unresolved','resolved'].includes(message.relation)?message.relation:'all'};render();
    } else if(message.action==='project-call-cancel'){clearProject();render();}
    else if(message.action==='project-call-start'){
      if(projectRunning||disposed||!vscode.workspace.isTrusted)return;
      projectRunning=true;const ticket=++projectEpoch;
      projectCalls={status:'loading'};render();
      const current=()=>!disposed&&ticket===projectEpoch&&vscode.workspace.isTrusted&&vscode.workspace.workspaceFolders?.some(f=>f.uri.toString()===result.folderUri);
      try {
        const response=await vscode.window.withProgress({location:vscode.ProgressLocation.Notification,title:'CodeSight: bounded project call discovery',cancellable:true},(progress,token)=>discoverProjectCalls(result,(file,opts)=>requestDocumentSymbols(vscode,folder,result,file,opts),()=>current()&&!token.isCancellationRequested,(n,total)=>progress.report({message:n+' / '+total+' files'})));
        if(current()){projectCalls=response;render();}
      } finally {projectRunning=false;if(current()&&projectCalls?.status==='loading'){projectCalls={status:'error'};render();}}
    } else if (message.action === 'select') {
      if (message.selected !== '' && !result.nodes.some(n => n.id === message.selected)) return;
      if (selected !== message.selected) invalidate();
      selected = message.selected;
      direction = ['both','incoming','outgoing'].includes(message.direction) ? message.direction : 'both';
      depth = Number.isInteger(message.depth) ? Math.min(4, Math.max(1, message.depth)) : 1;
      const types = new Set(result.nodes.map(n => n.type));
      const kinds = new Set(result.edges.map(e => e.kind));
      type = types.has(message.type) ? message.type : 'all';
      kind = kinds.has(message.kind) ? message.kind : 'all';
      render();
    } else if (message.action === 'symbol-search') {
      if(disposed || !vscode.workspace.isTrusted || searchResult?.status==='loading' ||
        typeof message.query!=='string' || !message.query.trim() || message.query.length>128) return;
      const ticket=++searchGeneration, query=message.query.trim();
      searchResult={status:'loading',query};render();
      const response=await searchWorkspaceSymbols(vscode,folder,result,query);
      if(disposed || ticket!==searchGeneration || !vscode.workspace.isTrusted) return;
      searchResult={...response,query};render();
    } else if (message.action === 'search-open') {
      if(disposed || !vscode.workspace.isTrusted || !Number.isInteger(message.index)) return;
      const match=searchResult?.matches?.[message.index];
      if(!match || !knownSource(result,match.file)) return;
      const ticket=searchGeneration, uri=vscode.Uri.joinPath(folder.uri,match.file);
      const current=()=>!disposed && ticket===searchGeneration && vscode.workspace.isTrusted &&
        vscode.workspace.workspaceFolders?.some(f=>f.uri.toString()===result.folderUri);
      try {
        if(!await containedSource(folder.uri,uri) || !current()) return;
        const stat=await vscode.workspace.fs.stat(uri);
        if(stat.size>1024*1024 || !current()) return;
        const document=await vscode.workspace.openTextDocument(uri),version=document.version;
        if(!current() || match.line>=document.lineCount || match.character>document.lineAt(match.line).text.length) return;
        const editor=await vscode.window.showTextDocument(document,{preview:true});
        if(!current() || document.version!==version) return;
        editor.selection=new vscode.Selection(match.line,match.character,match.line,match.character);
        editor.revealRange(new vscode.Range(match.line,match.character,match.line,match.character));
      } catch {vscode.window.showWarningMessage('CAssets: search result is no longer accessible.');}
    } else if (message.action === 'symbols') {
      if (disposed || !selected || symbolResult?.status === 'loading' || !vscode.workspace.isTrusted) return;
      const ticket = ++generation, file = selected;
      relationshipResult = null;
      symbolResult = { status: 'loading', symbols: [] }; render();
      const response = await requestDocumentSymbols(vscode, folder, result, file, {cache:symbolCache});
      if (disposed || ticket !== generation || selected !== file) return;
      symbolResult = response; render();
    } else if (message.action === 'relationships') {
      if (disposed || !vscode.workspace.isTrusted || relationshipResult?.status === 'loading' ||
          !['references','incoming','outgoing'].includes(message.kind) || !Number.isInteger(message.index)) return;
      const snapshot = symbolResult, symbol = snapshot?.symbols?.[message.index];
      if (!symbol || snapshot.file !== selected) return;
      const ticket = ++generation, file = selected;
      relationshipResult = {status:'loading',kind:message.kind,name:symbol.name}; render();
      const response = await requestDocumentSymbols(vscode,folder,result,file,{
        relationship:message.kind,symbol,documentVersion:snapshot.documentVersion
      });
      if (disposed || ticket !== generation || selected !== file) return;
      relationshipResult = {...response,kind:message.kind,name:symbol.name,selectedIndex:message.index}; render();
    } else if (message.action === 'relationship-open') {
      if (disposed || !vscode.workspace.isTrusted || !Number.isInteger(message.index)) return;
      const snapshot=relationshipResult, r=snapshot?.relationships?.[message.index];
      if (!r || snapshot.file!==selected) return;
      const file=message.site===true?r.callsiteFile:r.file;
      const span=message.site===true?r.callsites?.[0]:r.targetRange;
      if (!span || !knownSource(result,file)) return;
      const ticket=generation, uri=vscode.Uri.joinPath(folder.uri,file);
      const current=()=>!disposed && ticket===generation && vscode.workspace.isTrusted &&
        vscode.workspace.workspaceFolders?.some(f=>f.uri.toString()===result.folderUri);
      try {
        if (!await containedSource(folder.uri,uri) || !current()) return;
        const stat=await vscode.workspace.fs.stat(uri);
        if (stat.size>1024*1024 || !current()) return;
        const document=await vscode.workspace.openTextDocument(uri);
        const version=document.version;
        const valid=p=>p && Number.isSafeInteger(p.line) && p.line>=0 && p.line<document.lineCount &&
          Number.isSafeInteger(p.character) && p.character>=0 && p.character<=document.lineAt(p.line).text.length;
        if (!current() || !valid(span.start) || !valid(span.end) || (file===selected && version!==snapshot.documentVersion)) return;
        const editor=await vscode.window.showTextDocument(document,{preview:true});
        if (!current() || document.version!==version) return;
        const p=span.start;
        editor.selection=new vscode.Selection(p.line,p.character,p.line,p.character);
        editor.revealRange(new vscode.Range(p.line,p.character,p.line,p.character));
      } catch { vscode.window.showWarningMessage('CAssets: relationship evidence is no longer accessible.'); }
    } else if (message.action === 'symbol-open') {
      if (!vscode.workspace.isTrusted || !knownSource(result, selected) || !Number.isInteger(message.index)) return;
      const snapshot = symbolResult, symbol = snapshot?.symbols?.[message.index];
      if (!symbol || snapshot.file !== selected) return;
      const ticket = generation, uri = vscode.Uri.joinPath(folder.uri, selected);
      if (!await containedSource(folder.uri, uri)) return;
      const document = await vscode.workspace.openTextDocument(uri);
      if (disposed || ticket !== generation || document.version !== snapshot.documentVersion || !vscode.workspace.isTrusted) return;
      const p = symbol.selectionRange.start;
      if (p.line >= document.lineCount || p.character > document.lineAt(p.line).text.length) return;
      const editor = await vscode.window.showTextDocument(document, { preview: true });
      if (disposed || ticket !== generation || document.version !== snapshot.documentVersion) return;
      editor.selection = new vscode.Selection(p.line,p.character,p.line,p.character);
      editor.revealRange(new vscode.Range(p.line,p.character,p.line,p.character));
    } else if (message.action === 'edge') {
      const edges = layout(result, selected, direction, depth, type, kind).edges;
      if (!Number.isInteger(message.index) || message.index < 0 || message.index >= edges.length) return;
      const evidence = edges[message.index].evidence;
      if (!evidence || !knownSource(result, evidence.file) || !vscode.workspace.isTrusted) return;
      const target = vscode.Uri.joinPath(folder.uri, evidence.file);
      if (!await containedSource(folder.uri, target)) return;
      const document = await vscode.workspace.openTextDocument(target);
      const editor = await vscode.window.showTextDocument(document, { preview: true });
      const line = boundedLine(evidence.line, document.lineCount);
      editor.selection = new vscode.Selection(line, 0, line, 0);
      editor.revealRange(new vscode.Range(line, 0, line, 0));
    } else if (message.action === 'open') {
      if (!knownSource(result, message.file) || !vscode.workspace.isTrusted) return;
      const uri = vscode.Uri.joinPath(folder.uri, message.file);
      if (!await containedSource(folder.uri, uri)) return;
      const document = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(document, { preview: true });
      const line = boundedLine(message.line, document.lineCount);
      editor.selection = new vscode.Selection(line, 0, line, 0);
      editor.revealRange(new vscode.Range(line, 0, line, 0));
    } else if (message.action === 'mermaid') {
      const document = await vscode.workspace.openTextDocument({ language: 'mermaid', content: mermaid(result) });
      await vscode.window.showTextDocument(document, { preview: false });
    }
    } catch {
      if (!disposed) vscode.window.showWarningMessage('CodeSight: architecture action failed. Reopen the explorer to refresh evidence.');
    }
  });
  render();
  return result;
}
module.exports = { scanWorkspace, mermaid, view, showArchitectureExplorer, providerRelationshipDiagram };
