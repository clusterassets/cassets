'use strict';
// Explicit, bounded sampling. Provider results remain candidates.
async function discoverProjectCalls(graph, request, current, progress=()=>{}) {
  const files=graph.nodes.filter(n=>['javascript','typescript','python','go','rust','java','csharp','cpp','c'].includes(n.type)).map(n=>n.id).sort();
  const result={status:'available',eligible:files.length,attempted:0,available:0,queried:0,incoming:0,outgoing:0,relationships:[],symbols:[],completeness:'unknown',truncated:false};
  const deadline=Date.now()+20000;
  const active=()=>current()&&Date.now()<deadline;
  const finish=()=>{result.truncated=result.truncated||result.attempted<files.length||result.queried>=24||!active();if(!current())result.status='cancelled';return result;};
  for(const file of files.slice(0,12)){
    if(!active()||result.queried>=24)break;
    result.attempted++;progress(result.attempted,Math.min(files.length,12));
    const snapshot=await request(file,{});
    if(!active())break;
    if(snapshot.status==='busy'||snapshot.status==='timeout'){result.truncated=true;break;}
    if(snapshot.status!=='available'){result.truncated=true;continue;}
    result.available++;
    const callable=snapshot.symbols.filter(s=>[5,8,11].includes(s.kind));
    if(callable.length>4||snapshot.truncated)result.truncated=true;
    for(const symbol of callable.slice(0,4)){
      if(!active()||result.queried>=24)break;
      for(const direction of ['outgoing','incoming']){
      if(!active()||result.queried>=24){result.truncated=true;break;}
      result.queried++;result[direction]++;
      const response=await request(file,{relationship:direction,symbol,documentVersion:snapshot.documentVersion});
      if(!active())break;
      result.symbols.push({file,name:symbol.name,status:response.status,direction});
      if(response.status==='busy'||response.status==='timeout'){result.truncated=true;return finish();}
      if(response.status!=='available'){result.truncated=true;continue;}
      for(const r of response.relationships.slice(0,20)){
        result.relationships.push(direction==='incoming'?{sourceFile:r.file||null,sourceName:r.name,sourceRange:r.targetRange,targetFile:file,targetName:symbol.name,targetRange:symbol.selectionRange,targetDocumentVersion:snapshot.documentVersion,callsiteFile:r.callsiteFile,callsites:r.callsites,direction}:{sourceFile:file,sourceName:symbol.name,sourceRange:symbol.selectionRange,documentVersion:snapshot.documentVersion,callsiteFile:r.callsiteFile,callsites:r.callsites,targetFile:r.file||null,targetName:r.name,targetRange:r.targetRange,direction});
      }
      if(response.truncated||response.relationships.length>20)result.truncated=true;
      }
    }
  }
  return finish();
}
// Projection of sampled provider evidence; never merge overloads by name alone.
function projectCallGraph(overlay, file='', relation='all', component='') {
  const matches=p=>typeof p==='string'&&(!component||p.startsWith(component+'/'));
  const admitted=(a,b)=>(!file||a===file||b===file)&&(!component||matches(a)||matches(b));
  const byId=new Map(overlay.entities.filter(e=>e.kind==='SYMBOL').map(e=>[e.id,e]));
  const nodes=new Map(),edges=[];
  const versions=new Map();
  const recordVersion=(id,v)=>{if(id&&Number.isSafeInteger(v))versions.set(id,versions.has(id)&&versions.get(id)!==v?null:v);};
  for(const r of [...overlay.relationships,...overlay.unresolved])if(r.kind==='CALLS'){for(const e of r.evidence?.observations||[r.evidence]){recordVersion(r.source,e?.documentVersion);recordVersion(r.target,e?.targetDocumentVersion);}}
  const add=e=>{nodes.set(e.id,{id:e.id,file:e.path,name:e.name,range:e.selectionRange,documentVersion:versions.get(e.id)});};
  for(const r of overlay.relationships){
    if(r.kind!=='CALLS'||relation==='unresolved')continue;
    const a=byId.get(r.source),b=byId.get(r.target);
    if(!a||!b||!admitted(a.path,b.path)||(relation==='recursive'&&a.id!==b.id))continue;
    add(a);add(b);edges.push({from:a.id,to:b.id,kind:'candidate call'});
  }
  for(const [i,r] of overlay.unresolved.entries()){
    if(r.kind!=='CALLS'||!['all','unresolved'].includes(relation))continue;
    const a=byId.get(r.source),b=byId.get(r.target);
    const known=a||b;
    if(!known||!admitted(a?.path,b?.path))continue;
    add(known);const id='unresolved:'+i;
    nodes.set(id,{id,file:null,name:(a?r.evidence?.targetName:r.evidence?.sourceName)||'Unknown'});
    edges.push({from:a?a.id:id,to:b?b.id:id,kind:'unresolved call'});
  }
  return {nodes:[...nodes.values()],edges,truncated:Boolean(overlay.completeness.truncated),completeness:'unknown'};
}
// Live overlay uses admitted file identities, not scanned content hashes.
function projectCallSemantic(base,sample) {
  const {createHash}=require('node:crypto');
  const files=new Map(base.entities.filter(e=>e.kind==='FILE').map(e=>[e.path,e]));
  const entities=[...base.entities],relationships=[...base.relationships],unresolved=[...base.unresolved];
  const seen=new Set(entities.map(e=>e.id));
  const valid=p=>Number.isSafeInteger(p?.line)&&p.line>=0&&Number.isSafeInteger(p?.character)&&p.character>=0;
  const symbol=(path,name,range)=>{
    const file=files.get(path);
    if(!file||typeof name!=='string'||!valid(range?.start)||!valid(range?.end))return null;
    const {start:a,end:b}=range;
    if(a.line>b.line||(a.line===b.line&&a.character>b.character))return null;
    range={start:{line:a.line,character:a.character},end:{line:b.line,character:b.character}};
    const id=createHash('sha256').update(JSON.stringify([file.id,'sample-symbol',name,range])).digest('hex');
    if(!seen.has(id)){
      seen.add(id);entities.push({id,kind:'SYMBOL',path,name,selectionRange:range,contentHash:null});
      relationships.push({source:file.id,target:id,kind:'CONTAINS',resolution:'candidate',provenance:'derived',evidence:{file:path,range,method:'language-provider',contentHash:null}});
    }
    return id;
  };
  const calls=new Map();
  for(const r of (sample.relationships||[]).slice(0,480)){
    const source=symbol(r.sourceFile,r.sourceName,r.sourceRange);
    const target=symbol(r.targetFile,r.targetName,r.targetRange);
    if(!source&&!target)continue;
    const evidence={file:r.sourceFile,range:r.sourceRange,targetRange:r.targetRange,targetName:r.targetName,callsiteFile:r.callsiteFile,callsites:r.callsites,method:'language-provider',documentVersion:r.documentVersion,targetDocumentVersion:r.targetDocumentVersion,direction:r.direction,sourceName:r.sourceName,contentHash:null};
    if(source&&target){
      const key=JSON.stringify([source,target]);
      const prior=calls.get(key);
      if(prior){prior.evidence.observations.push(evidence);}
      else {const edge={source,target,kind:'CALLS',resolution:'candidate',provenance:'derived',evidence:{...evidence,observations:[evidence]}};calls.set(key,edge);relationships.push(edge);}
    }
    else unresolved.push({source,target,kind:'CALLS',resolution:'unresolved',provenance:'derived',evidence});
  }
  return {...base,entities,relationships,unresolved,completeness:{...base.completeness,scope:'file-graph-and-sampled-live-calls',semanticCompleteness:'unknown',truncated:Boolean(base.completeness.truncated||sample.truncated)}};
}
function validCallNavigation(node,document) {
  if(!node||!Number.isSafeInteger(node.documentVersion)||node.documentVersion!==document.version)return false;
  const valid=p=>Number.isSafeInteger(p?.line)&&p.line>=0&&p.line<document.lineCount&&Number.isSafeInteger(p.character)&&p.character>=0&&p.character<=document.lineAt(p.line).text.length;
  const a=node.range?.start,b=node.range?.end;
  return valid(a)&&valid(b)&&(a.line<b.line||(a.line===b.line&&a.character<=b.character));
}
module.exports={discoverProjectCalls,projectCallGraph,projectCallSemantic,validCallNavigation};
