import { validate } from "./language.mjs";
const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[char]));
const nodeColor=type=>({start:"#dbeee4",end:"#f5dedb",check:"#fff1c9",read:"#dce9fb",operation:"#e8eff2",outcome:"#e7f4f0"}[type]??"#eef3f4");
function layout(ast){
  const positions=new Map(),ranks=new Map([[ast.nodes[0].id,0]]),rows=new Map();
  for(const node of ast.nodes){
    const rank=ranks.get(node.id);
    if(!rows.has(rank))rows.set(rank,[]);
    rows.get(rank).push(node);
    for(const edge of node.edges)ranks.set(edge.to,Math.max(ranks.get(edge.to)??0,rank+1));
  }
  const width=Math.max(780,...[...rows.values()].map(row=>row.length*250+80));
  for(const [rank,row] of rows){
    const occupied=(row.length-1)*250+180;
    row.forEach((node,index)=>positions.set(node.id,{x:(width-occupied)/2+index*250,y:60+rank*155}));
  }
  return {positions,width,height:Math.max(360,155*rows.size+45)};
}
export function renderSvg(ast){validate(ast);const {positions,width,height}=layout(ast),markers=`<defs><marker id="arrow" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 Z" fill="#526d78"/></marker></defs>`;const edges=ast.nodes.flatMap(node=>(node.edges??[]).map(edge=>{const from=positions.get(node.id),to=positions.get(edge.to),x1=from.x+90,y1=from.y+(node.type==="check"?88:58),x2=to.x+90,y2=to.y;const label=edge.label?`<text x="${(x1+x2)/2+8}" y="${(y1+y2)/2-6}" class="edge-label">${esc(edge.label)}</text>`:"";return`<path d="M${x1} ${y1} C${x1} ${y1+42}, ${x2} ${y2-42}, ${x2} ${y2}" class="edge" marker-end="url(#arrow)"/>${label}`})).join("");const nodes=ast.nodes.map(node=>{const p=positions.get(node.id),fill=nodeColor(node.type),label=esc(node.label);if(node.type==="check")return`<g transform="translate(${p.x},${p.y})"><path d="M90 0 L180 44 L90 88 L0 44 Z" fill="${fill}" stroke="#46636c" stroke-width="2"/><text x="90" y="48" text-anchor="middle" class="node-text">${label}</text></g>`;const rounded=node.type==="start"||node.type==="end"?30:10;return`<g transform="translate(${p.x},${p.y})"><rect width="180" height="58" rx="${rounded}" fill="${fill}" stroke="#46636c" stroke-width="2"/><text x="90" y="34" text-anchor="middle" class="node-text">${label}</text></g>`;}).join("");return`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Diagram Script flowchart"><style>.edge{fill:none;stroke:#526d78;stroke-width:2}.edge-label{font:700 13px system-ui;fill:#694b12}.node-text{font:600 14px system-ui;fill:#203741}</style>${markers}<rect width="100%" height="100%" fill="#f8fbfc"/>${edges}${nodes}</svg>`;}
// Mermaid numeric entity syntax protects punctuation that would otherwise become graph syntax.
const mermaidText=value=>String(value).replace(/[^\p{L}\p{N} _.-]/gu,char=>"#"+char.codePointAt(0)+";");
export function renderMermaid(ast){
  validate(ast);
  const shape=node=>{const label='"'+mermaidText(node.label)+'"';return node.type==="check"?'{'+label+'}':node.type==="start"||node.type==="end"?'(['+label+'])':'['+label+']';};
  const rows=["flowchart TD",...ast.nodes.map(node=>'  '+node.id+shape(node)),...ast.nodes.flatMap(node=>node.edges.map(edge=>'  '+node.id+' '+(edge.label?'-- '+mermaidText(edge.label)+' -->':'-->')+' '+edge.to))];
  return rows.join("\n")+"\n";
}
export function renderHtml(ast){const svg=renderSvg(ast),mermaid=renderMermaid(ast);return`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Diagram Script render</title><style>body{margin:0;background:#eef4f5;color:#1d313a;font-family:system-ui,sans-serif}.wrap{max-width:1100px;margin:auto;padding:28px 18px}header{padding:24px;border-radius:16px;color:#fff;background:linear-gradient(135deg,#294454,#3c7770)}.panel{margin-top:18px;padding:16px;border:1px solid #d4e1e2;border-radius:14px;background:#fff}.diagram{overflow:auto}.diagram svg{min-width:760px;width:100%;height:auto}pre{overflow:auto;padding:12px;border-radius:9px;background:#f0f5f5;color:#31565e;line-height:1.45}p{line-height:1.5;color:#526c73}</style></head><body><main class="wrap"><header><h1>Diagram Script render</h1><p>Offline technical flowchart generated from a validated Diagram Script AST.</p></header><section class="panel"><h2>SVG diagram</h2><div class="diagram">${svg}</div></section><section class="panel"><h2>Mermaid export</h2><pre>${esc(mermaid)}</pre></section></main></body></html>`;}
