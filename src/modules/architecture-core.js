'use strict';
const path = require('node:path').posix;
const { analyzeFile, analyzerFor } = require('./architecture-analyzers');
const {frameworkSignals}=require('./intelligence-core');
function configurationInsights(contents) {
  const signals=[], entries=[], configs=[], infrastructure=[];
  const add=(name,file,method)=>signals.push({name,file,method});
  for(const [file,text] of contents) {
    const base=path.basename(file);
    let kind=null;
    if(base==='Dockerfile')kind='dockerfile';
    else if(/^(?:docker-compose|compose)\.ya?ml$/.test(base))kind='compose';
    else if(/\.tf$/.test(base))kind='terraform';
    else if(/\.ya?ml$/.test(base)&&/^apiVersion:[ \t]*\S+/m.test(text)&&/^kind:[ \t]*\S+/m.test(text))kind='kubernetes-candidate';
    if(kind)infrastructure.push({file,kind,method:kind==='kubernetes-candidate'?'manifest-text-signal':'filename',completeness:'unknown'});
    if(base==='package.json') {
      let pkg;try{pkg=JSON.parse(text);}catch{continue;}
      if(!pkg||typeof pkg!=='object'||Array.isArray(pkg))continue;
      for(const [name,present] of Object.entries(frameworkSignals(pkg,''))) if(present)add(name,file,'manifest-signal');
      for(const field of ['main','module','types']) {
        const value=pkg[field];
        if(typeof value!=='string'||value.length>2048||path.isAbsolute(value)||/[\\:\x00-\x1f]/.test(value))continue;
        const target=path.normalize(path.join(path.dirname(file),value));
        if(contents.has(target))entries.push({file,target,field});
      }
    } else if(base==='pyproject.toml') {
      for(const [name,present] of Object.entries(frameworkSignals(null,text)))if(present)add(name,file,'manifest-text-signal');
    }
    const flag=base==='tsconfig.json'?'tsconfig':/^vite\.config\.[jt]s$/.test(base)?'vite':/^next\.config\.(js|mjs|ts)$/.test(base)?'next':base==='pytest.ini'?'pytest':null;
    if(flag)for(const [name,present] of Object.entries(frameworkSignals(null,'',{[flag]:true})))if(present)add(name,file,'configuration-presence');
    if(analyzeFile(file,'').type==='manifest'||analyzeFile(file,'').type==='configuration'||flag)configs.push(file);
  }
  return {signals:signals.slice(0,100),signalCount:signals.length,entries:entries.slice(0,100),entryCount:entries.length,configs:configs.slice(0,100),configCount:configs.length,infrastructure:infrastructure.slice(0,100),infrastructureCount:infrastructure.length,completeness:'unknown'};
}
const RESOLUTIONS = ['', '.ts','.tsx','.js','.jsx','.mts','.cts','.mjs','.cjs',
  '/index.ts','/index.tsx','/index.js','/index.jsx','.py','/__init__.py','.go','.rs','.h','.hpp'];
// TypeScript source substitution for explicit emitted JavaScript extensions.
function resolveLocal(base,names,typescript=false) {
  if(typescript){
    const suffixes={'.js':['.ts','.tsx'],'.jsx':['.tsx'],'.mjs':['.mts'],'.cjs':['.cts']};
    const ext=path.extname(base);
    for(const suffix of suffixes[ext]||[]){
      const candidate=base.slice(0,-ext.length)+suffix;
      if(names.has(candidate))return candidate;
    }
  }
  return RESOLUTIONS.map(ext=>base+ext).find(candidate=>names.has(candidate));
}
function normalize(value) { return String(value).replace(/\\/g, '/').replace(/^\.\//, ''); }
function extractDependencies(source) { return analyzeFile('source.ts', source).references; }

function tsconfigFor(from, contents) {
  const dir = path.dirname(from);
  const dirs = dir === '.' ? [] : dir.split('/');
  for (let i = dirs.length; i >= 0; i--) {
    const name = [...dirs.slice(0, i), 'tsconfig.json'].join('/');
    if (!contents.has(name)) continue;
    try {
      const config = JSON.parse(contents.get(name).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '$1'));
      const opts = config.compilerOptions || {};
      const configDir = path.dirname(name) === '.' ? '' : path.dirname(name);
      return { base: path.normalize(path.join(configDir, opts.baseUrl || '.')), paths: opts.paths || {} };
    } catch { return null; }
  }
  return null;
}
function resolveAlias(from, specifier, contents, names) {
  const config = tsconfigFor(from, contents);
  if (!config) return { target: null, mapped: false };
  let mapped = false;
  for (const [pattern, targets] of Object.entries(config.paths)) {
    const star = pattern.indexOf('*');
    const matches = star < 0 ? specifier === pattern :
      specifier.startsWith(pattern.slice(0, star)) && specifier.endsWith(pattern.slice(star + 1));
    if (!matches || !Array.isArray(targets)) continue;
    mapped = true;
    const middle = star < 0 ? '' : specifier.slice(star, specifier.length - (pattern.length - star - 1));
    for (const target of targets.slice(0, 16)) {
      if (typeof target !== 'string') continue;
      const base = path.normalize(path.join(config.base, target.replace(/\*/g, middle)));
      if (base === '..' || base.startsWith('../') || path.isAbsolute(base)) continue;
      const found = resolveLocal(base,names,/\.[cm]?tsx?$/.test(from));
      if (found) return { target: found, mapped };
    }
  }
  if (config.base && config.base !== '.') {
    const base = path.normalize(path.join(config.base, specifier));
    if (base !== '..' && !base.startsWith('../') && !path.isAbsolute(base))
      return { target: resolveLocal(base,names,/\.[cm]?tsx?$/.test(from)) || null, mapped };
  }
  return { target: null, mapped };
}

function discover(files, options = {}) {
  const maxEdges = options.maxEdges || 4000;
  const contents = new Map(Object.entries(files).map(([name, content]) => [normalize(name), String(content)]));
  const names = new Set(contents.keys());
  const nodes = [...names].sort().map(id => {
    const analyzed = analyzeFile(id, contents.get(id));
    return { id, type: analyzed.type, analyzer: analyzed.analyzer };
  });
  const edges = [], unresolved = [], external = [], coverage = {};
  let truncated = false;
  for (const from of names) {
    const analyzed = analyzeFile(from, contents.get(from));
    coverage[analyzed.type] = (coverage[analyzed.type] || 0) + 1;
    for (const dep of analyzed.references) {
      if (edges.length + unresolved.length + external.length >= maxEdges) { truncated = true; break; }
      const specifier = dep.specifier;
      const isLocal = specifier.startsWith('.') || dep.kind === 'include' ||
        (analyzed.analyzer === 'rust' && (specifier.startsWith('crate::') || specifier.startsWith('self::')));
      if (!isLocal) {
        const alias = analyzed.analyzer === 'javascript' ? resolveAlias(from, specifier, contents, names) : { target: null, mapped: false };
        const aliasTarget = alias.target;
        if (aliasTarget) {
          edges.push({ from, to: aliasTarget, kind: dep.kind,
            evidence: { file: from, line: dep.line, specifier, analyzer: analyzed.analyzer },
            confidence: 'static-reference' });
          continue;
        }
        if (alias.mapped) unresolved.push({ from, specifier, kind: dep.kind, line: dep.line, reason: 'unresolved-local-alias', analyzer: analyzed.analyzer });
        else external.push({ from, specifier, kind: dep.kind, line: dep.line, analyzer: analyzed.analyzer });
        continue;
      }
      let base;
      if (analyzed.analyzer === 'rust') {
        const moduleName = specifier.replace(/^(crate|self)::/, '').replace(/::/g, '/');
        base = path.normalize(path.join(specifier.startsWith('crate::') ? '' : path.dirname(from), moduleName));
      } else if (analyzed.analyzer === 'python' && dep.kind === 'from-import') {
        const dots = (specifier.match(/^\.+/) || [''])[0].length;
        const rest = specifier.slice(dots).replace(/\./g, '/');
        const parent = path.dirname(from).split('/');
        base = path.normalize(path.join(...parent.slice(0, Math.max(0, parent.length - (dots - 1))), rest));
      } else base = path.normalize(path.join(path.dirname(from), specifier));
      if (base === '..' || base.startsWith('../') || path.isAbsolute(base)) {
        unresolved.push({ from, specifier, line: dep.line, reason: 'outside-workspace' });
        continue;
      }
      const target = resolveLocal(base,names,/\.[cm]?tsx?$/.test(from));
      if (target) edges.push({ from, to: target, kind: dep.kind,
        evidence: { file: from, line: dep.line, specifier, analyzer: analyzed.analyzer },
        confidence: 'static-reference' });
      else unresolved.push({ from, specifier, line: dep.line, reason: 'unresolved-local-reference', analyzer: analyzed.analyzer });
    }
    if (truncated) break;
  }
  return { nodes, edges, unresolved, external, coverage, truncated, configuration:configurationInsights(contents), limitations: [
    'Language analyzers are preliminary text-based extractors; comments and strings can cause false positives.',
    'Unresolved references, framework injection, build-time configuration and dynamic runtime edges require deeper analyzers.',
    'Static references do not prove execution, cross-service communication or architecture compliance.'
  ] };
}

/** Rebuildable v1 projection; legacy discover() remains authoritative. */
function projectIntelligence(graph, workspaceKey, fileHashes = {}) {
  if (typeof workspaceKey !== 'string' || !workspaceKey.trim()) throw new TypeError('workspace key required');
  const { createHash } = require('node:crypto');
  const idFor = file => createHash('sha256').update(JSON.stringify([workspaceKey, file])).digest('hex');
  const safePath = file => {
    if (typeof file !== 'string' || !file || /[\\:\x00-\x1f\x7f]/.test(file) ||
        file.split('/').some(part => !part || part === '.' || part === '..')) throw new TypeError('unsafe relative path');
    return file;
  };
  const ids = new Map();
  const entities = graph.nodes.map(node => {
    const file = safePath(node.id);
    if (ids.has(file)) throw new TypeError('duplicate file');
    const id = idFor(file);
    ids.set(file, id);
    const hash = Object.hasOwn(fileHashes, file) ? fileHashes[file] : null;
    if (hash !== null && (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash))) throw new TypeError('invalid content hash');
    return { id, kind: 'FILE', path: file, language: node.type, analyzer: node.analyzer, contentHash: hash };
  });
  const known = file => {
    if (!ids.has(file)) throw new TypeError('unknown file endpoint');
    return ids.get(file);
  };
  const evidence = (file, line, specifier, analyzer) => {
    if (!Number.isSafeInteger(line) || line < 1) throw new TypeError('invalid evidence line');
    return { file: safePath(file), line, specifier, analyzer, method: 'text-reference', contentHash: entitiesByPath.get(file).contentHash };
  };
  const entitiesByPath = new Map(entities.map(entity => [entity.path, entity]));
  const relationships = graph.edges.map(edge => {
    const source = known(edge.from), target = known(edge.to);
    if (edge.evidence?.file !== edge.from) throw new TypeError('invalid evidence source');
    return { source, target, kind: edge.kind, provenance: 'derived', resolution: 'candidate',
      evidence: evidence(edge.from, edge.evidence.line, edge.evidence.specifier, edge.evidence.analyzer) };
  });
  const descriptor = (ref, classification) => ({
    source: known(ref.from), kind: ref.kind ?? null, classification,
    resolution: 'unresolved', reason: ref.reason ?? null, provenance: 'derived',
    evidence: evidence(ref.from, ref.line, ref.specifier, ref.analyzer)
  });
  return { schemaVersion: 1, entities, relationships,
    unresolved: graph.unresolved.map(ref => descriptor(ref, 'local')),
    external: graph.external.map(ref => descriptor(ref, 'external')),
    completeness: { truncated: graph.truncated, coverage: { ...graph.coverage },
      scope: 'provided-file-graph', semanticCompleteness: 'unknown', limitations: [...graph.limitations] } };
}

// Ephemeral semantic overlay: never attribute live editor evidence to a scanned byte hash.
function projectSemantic(base, snapshot, selectedIndex, response) {
  const file = base.entities.find(e => e.kind === 'FILE' && e.path === snapshot?.file);
  if (!file || snapshot.status !== 'available') return base;
  const { createHash } = require('node:crypto');
  const id = parts => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  const entities = [...base.entities], relationships = [...base.relationships], unresolved = [...base.unresolved];
  const symbols = snapshot.symbols.slice(0,300).map((s,i) => ({
    id:id([file.id,'symbol',snapshot.documentVersion,i,s.name,s.selectionRange]),kind:'SYMBOL',
    path:file.path,name:s.name,symbolKind:s.kind,range:s.range,selectionRange:s.selectionRange,
    documentVersion:snapshot.documentVersion,contentHash:null
  }));
  entities.push(...symbols);
  symbols.forEach((s,i)=>{
    const parent = snapshot.symbols[i].parent;
    relationships.push({source:Number.isInteger(parent) && parent >= 0 && parent < i ? symbols[parent].id : file.id,
      target:s.id,kind:'CONTAINS',provenance:'derived',resolution:'candidate',
      evidence:{file:file.path,range:s.range,method:'language-provider',documentVersion:snapshot.documentVersion,contentHash:null}});
  });
  const selected = symbols[selectedIndex];
  if (selected && response?.status === 'available' && response.file === snapshot.file &&
      response.documentVersion === snapshot.documentVersion) {
    for (const r of response.relationships.slice(0,300)) {
      const target = base.entities.find(e=>e.kind==='FILE' && e.path===r.file);
      const evidence = {file:r.callsiteFile, ranges:r.callsites, targetRange:r.targetRange,
        method:'language-provider',contentHash:null,selectedDocumentVersion:snapshot.documentVersion};
      const kind = r.kind === 'references' ? 'REFERENCES' : 'CALLS';
      // File-level endpoint is explicit; do not invent a resolved target symbol.
      if (!target) { unresolved.push({source:selected.id,kind,direction:r.kind,resolution:'unresolved',provenance:'derived',evidence}); continue; }
      relationships.push({source:r.kind==='outgoing'?selected.id:target.id,target:r.kind==='outgoing'?target.id:selected.id,
        kind,provenance:'derived',resolution:'candidate',evidence,endpointGranularity:'file-symbol'});
    }
  }
  return {...base,entities,relationships,unresolved,completeness:{...base.completeness,
    scope:'file-graph-and-selected-live-symbols',semanticCompleteness:'unknown',
    truncated:base.completeness.truncated || snapshot.truncated || Boolean(response?.truncated)}};
}
module.exports = { discover, extractDependencies, normalize, projectIntelligence, projectSemantic };
