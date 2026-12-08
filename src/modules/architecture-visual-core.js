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
    const peers = new Map([...ids].map(id => [id, new Set()]));
    const incoming = new Map([...ids].map(id => [id, 0]));
    for (const e of edges) { peers.get(e.from).add(e.to); peers.get(e.to).add(e.from); incoming.set(e.to,incoming.get(e.to)+1); }
    const byId = new Map(graph.nodes.map(n => [n.id,n]));
    const visited = new Set(), nodes = [];
    let offset = 20, width = 260;
    const roots = [...ids].sort((a,b)=>incoming.get(a)-incoming.get(b)||a.localeCompare(b));
    for (const root of roots) {
      if (visited.has(root)) continue;
      const queue = [[root,0]], rows = new Map();
      visited.add(root);
      for (let i=0;i<queue.length;i++) {
        const [id,depth] = queue[i], col = Math.min(depth,4);
        const row = rows.get(col)||0; rows.set(col,row+1);
        nodes.push({...byId.get(id),x:20+col*240,y:offset+row*90,width:190,height:60});
        width=Math.max(width,260+col*240);
        for (const peer of [...peers.get(id)].sort()) if (!visited.has(peer)) {visited.add(peer);queue.push([peer,depth+1]);}
      }
      offset+=Math.max(...rows.values())*90+40;
    }
    return {nodes,edges,truncated:edges.length<candidates.length,width,height:Math.max(170,offset)};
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
// Project-level directory projection. Counts represent detected file edges, not runtime calls.
function projectArchitecture(graph) {
  const groups = new Map(), membership = new Map(), links = new Map();
  for (const n of graph.nodes) {
    const parts = n.id.split('/');
    const id = parts.length > 2 ? parts.slice(0,2).join('/') : parts.length > 1 ? parts[0] : '(root)';
    membership.set(n.id,id);
    if (!groups.has(id)) groups.set(id,{id,type:'directory',files:0,internal:0});
    groups.get(id).files++;
  }
  for (const e of graph.edges) {
    const from=membership.get(e.from),to=membership.get(e.to);
    if (!from || !to) continue;
    if (from===to) {groups.get(from).internal++;continue;}
    const key=JSON.stringify([from,to]);
    if (!links.has(key)) links.set(key,{from,to,kind:'file dependencies',count:0});
    links.get(key).count++;
  }
  const nodes=[...groups.values()].sort((a,b)=>a.id.localeCompare(b.id));
  const edges=[...links.values()].sort((a,b)=>a.from.localeCompare(b.from)||a.to.localeCompare(b.to));
  return {nodes,edges,truncated:Boolean(graph.truncated)};
}
function architectureEvidence(graph) {
  const known=new Set(graph.nodes.map(n=>n.id));
  const groups=new Map();
  for(const n of graph.nodes){
    const parts=n.id.split('/');
    const id=parts.length>2?parts.slice(0,2).join('/'):parts.length>1?parts[0]:'(root)';
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(n.id);
  }
  const boundaries=new Map();
  for(const e of graph.configuration?.entries||[]){
    if(!known.has(e.file)||!known.has(e.target))continue;
    if(!boundaries.has(e.file))boundaries.set(e.file,[]);
    boundaries.get(e.file).push({target:e.target,field:e.field});
  }
  return {groups:[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([id,files])=>({id,files:files.sort()})),
    boundaries:[...boundaries].sort(([a],[b])=>a.localeCompare(b)).map(([manifest,entries])=>({manifest,entries}))};
}
// Exact package identifiers only; a reference is not proof of runtime connectivity.
function integrationEvidence(graph) {
  const catalog = {
    api: ['express','fastify','koa','@nestjs/core','@nestjs/common','hono','@hapi/hapi'],
    persistence: ['pg','mysql2','mysql','mongodb','mongoose','@prisma/client','typeorm','sequelize','better-sqlite3','redis','ioredis'],
    messaging: ['amqplib','kafkajs','nats','bullmq'],
    external: ['axios','undici','@aws-sdk/client-s3','@aws-sdk/client-sqs','twilio','@sendgrid/mail']
  };
  const categories=new Map(Object.entries(catalog).flatMap(([category,packages])=>packages.map(p=>[p,category])));
  const known=new Set(graph.nodes.map(n=>n.id)), groups=new Map();
  for(const e of graph.external||[]){
    if(!known.has(e.from)||typeof e.specifier!=='string'||e.analyzer!=='javascript')continue;
    const parts=e.specifier.split('/');
    const name=parts[0].startsWith('@')?parts.slice(0,2).join('/'):parts[0];
    const category=categories.get(name);
    if(!category)continue;
    const key=JSON.stringify([category,name]);
    if(!groups.has(key))groups.set(key,{category,name,count:0,evidence:[]});
    const g=groups.get(key);g.count++;
    if(g.evidence.length<20)g.evidence.push({file:e.from,line:e.line,specifier:e.specifier});
  }
  return [...groups.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
}
module.exports = { layout, projectArchitecture, architectureEvidence, integrationEvidence };
