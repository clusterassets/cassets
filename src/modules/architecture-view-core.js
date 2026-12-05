'use strict';

// Pure, bounded graph projections shared by the Explorer UI and tests.
function neighborhood(graph, selected, direction = 'both', depth = 1, limit = 120) {
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  const ids = new Set(nodes.map(n => n.id));
  if (!ids.has(selected)) return { nodes: [], edges: [], truncated: false };
  const max = Math.max(1, Math.min(300, limit));
  const hops = Math.max(1, Math.min(4, depth));
  const reached = new Set([selected]);
  let frontier = [selected], truncated = false;
  for (let i = 0; i < hops && frontier.length; i++) {
    const next = [];
    for (const edge of edges) {
      if (!ids.has(edge.from) || !ids.has(edge.to)) continue;
      const target = (direction === 'both' || direction === 'outgoing') && frontier.includes(edge.from) ? edge.to :
        (direction === 'both' || direction === 'incoming') && frontier.includes(edge.to) ? edge.from : null;
      if (target && !reached.has(target)) {
        if (reached.size >= max) { truncated = true; continue; }
        reached.add(target); next.push(target);
      }
    }
    frontier = next;
  }
  return { nodes: nodes.filter(n => reached.has(n.id)),
    edges: edges.filter(e => reached.has(e.from) && reached.has(e.to)), truncated };
}

function detail(graph, id) {
  const node = graph.nodes.find(n => n.id === id);
  if (!node) return null;
  const incoming = graph.edges.filter(e => e.to === id);
  const outgoing = graph.edges.filter(e => e.from === id);
  const unresolved = graph.unresolved.filter(e => e.from === id);
  const external = graph.external.filter(e => e.from === id);
  return { node, incoming, outgoing, unresolved, external };
}
// Snapshot-only indicators: absence of a detected incoming edge is not proof of dead code.
function disconnectedIndicators(graph) {
  const ids=new Set(graph.nodes.map(n=>n.id));
  const incoming=new Set(), outgoing=new Set(), uncertain=new Set();
  for(const e of graph.edges) {
    if(!ids.has(e.from)||!ids.has(e.to)||e.from===e.to) continue;
    incoming.add(e.to);outgoing.add(e.from);
  }
  for(const e of [...graph.unresolved,...graph.external]) if(ids.has(e.from)) uncertain.add(e.from);
  const candidates=graph.nodes.filter(n=>!incoming.has(n.id)).map(n=>({
    file:n.id,type:n.type,
    classification:outgoing.has(n.id)?'no-detected-incoming':'no-detected-local-connections',
    unresolvedOrExternal:uncertain.has(n.id)
  })).sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0);
  return {candidates:candidates.slice(0,100),total:candidates.length,
    isolated:candidates.filter(c=>c.classification==='no-detected-local-connections').length,
    scanned:ids.size,truncated:candidates.length>100,scanTruncated:Boolean(graph.truncated),
    completeness:'unknown'};
}
// Unique directed file pairs; iterative SCC traversal avoids recursion depth limits.
function engineeringMetrics(graph) {
  const ids = [...new Set(graph.nodes.map(n=>n.id))].sort();
  const out = new Map(ids.map(id=>[id,new Set()]));
  const incoming = new Map(ids.map(id=>[id,new Set()]));
  for (const e of graph.edges) {
    if (!out.has(e.from) || !out.has(e.to)) continue;
    out.get(e.from).add(e.to); incoming.get(e.to).add(e.from);
  }
  const visited=new Set(), order=[];
  for (const id of ids) {
    if (visited.has(id)) continue;
    visited.add(id);
    const stack=[[id,out.get(id).values()]];
    while(stack.length) {
      const [node,iterator]=stack[stack.length-1];
      const next=iterator.next();
      if(next.done){order.push(node);stack.pop();continue;}
      if(!visited.has(next.value)){visited.add(next.value);stack.push([next.value,out.get(next.value).values()]);}
    }
  }
  visited.clear();
  const cycles=[];
  for(let i=order.length-1;i>=0;i--){
    const id=order[i];if(visited.has(id))continue;
    const stack=[id], members=[];visited.add(id);
    while(stack.length){
      const node=stack.pop();members.push(node);
      for(const peer of incoming.get(node))if(!visited.has(peer)){visited.add(peer);stack.push(peer);}
    }
    if(members.length>1||out.get(id).has(id))cycles.push(members.sort());
  }
  cycles.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
  const rows=ids.map(file=>({file,fanIn:incoming.get(file).size,fanOut:out.get(file).size}));
  const rank=key=>[...rows].sort((a,b)=>b[key]-a[key]||(a.file<b.file?-1:a.file>b.file?1:0)).filter(r=>r[key]>0).slice(0,20);
  return {files:ids.length,uniquePairs:rows.reduce((n,r)=>n+r.fanOut,0),
    cycleGroups:cycles.length,cyclicFiles:cycles.reduce((n,c)=>n+c.length,0),
    cycles:cycles.slice(0,20).map(c=>({size:c.length,files:c.slice(0,20)})),
    topFanIn:rank('fanIn'),topFanOut:rank('fanOut'),scanTruncated:Boolean(graph.truncated),completeness:'unknown'};
}
module.exports = { neighborhood, detail, disconnectedIndicators, engineeringMetrics };
