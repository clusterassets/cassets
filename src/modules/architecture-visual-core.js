'use strict';
const { neighborhood } = require('./architecture-view-core');

// Stable bounded breadth-first layers; edges retain original source evidence.
function layout(graph, selected, direction = 'both', depth = 1, type = 'all', kind = 'all') {
  if (selected === '') {
    const eligible = new Set(graph.nodes.filter(n => type === 'all' || n.type === type).map(n => n.id));
    const candidates = graph.edges.filter(e => eligible.has(e.from) && eligible.has(e.to) && e.from !== e.to && (kind === 'all' || e.kind === kind));
    const ids = new Set(), edges = [];
    for (const e of candidates) {
      const extra = Number(!ids.has(e.from)) + Number(!ids.has(e.to));
      if (ids.size + extra > 90 || edges.length >= 180) continue;
      ids.add(e.from); ids.add(e.to); edges.push(e);
    }
    const nodes = graph.nodes.filter(n => ids.has(n.id)).map((n,i) => ({...n,x:20+(i%4)*240,y:20+Math.floor(i/4)*90,width:190,height:60}));
    return {nodes,edges,truncated:edges.length<candidates.length,width:980,height:Math.max(170,Math.ceil(nodes.length/4)*90+30)};
  }
  const projected = neighborhood(graph, selected, direction, depth, 90);
  const visible = projected.nodes.filter(n => n.id === selected || type === 'all' || n.type === type);
  const ids = new Set(visible.map(n => n.id));
  const filtered = projected.edges.filter(e => ids.has(e.from) && ids.has(e.to) && (kind === 'all' || e.kind === kind));
  const edges = filtered.slice(0, 180);
  const distance = new Map([[selected, 0]]);
  let frontier = [selected];
  for (let level = 1; level <= 4 && frontier.length; level++) {
    const current = new Set(frontier);
    const next = [];
    for (const edge of filtered) {
      const candidates = [];
      if ((direction === 'both' || direction === 'outgoing') && current.has(edge.from)) candidates.push(edge.to);
      if ((direction === 'both' || direction === 'incoming') && current.has(edge.to)) candidates.push(edge.from);
      for (const id of candidates) if (!distance.has(id)) { distance.set(id, level); next.push(id); }
    }
    frontier = next;
  }
  const ordered = visible.slice(0, 90).sort((a,b) => (distance.get(a.id) ?? 5) - (distance.get(b.id) ?? 5) || a.id.localeCompare(b.id));
  const counts = new Map();
  const nodes = ordered.map(n => {
    const col = distance.get(n.id) ?? 5;
    const row = counts.get(col) || 0;
    counts.set(col, row + 1);
    return { ...n, x: 20 + col * 240, y: 20 + row * 90, width: 190, height: 60 };
  });
  return { nodes, edges, truncated: projected.truncated || visible.length > 90 || filtered.length > 180,
    width: Math.max(260, (Math.max(0, ...counts.keys()) + 1) * 240 + 20),
    height: Math.max(170, Math.max(0, ...counts.values()) * 90 + 30) };
}
module.exports = { layout };
