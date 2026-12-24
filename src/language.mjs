const text=value=>String(value??"").trim();
export class DiagramSyntaxError extends Error{constructor(message,line,column=1){super(`${message} at line ${line}, column ${column}.`);this.name="DiagramSyntaxError";this.line=line;this.column=column;}}
export function lex(source){if(typeof source!=="string")throw new TypeError("Diagram source must be text.");return source.replace(/\r\n?/g,"\n").split("\n").map((raw,index)=>{const line=index+1,withoutComment=raw.replace(/(?:^|\s+)(#|\/\/).*$/,""),content=withoutComment.trim();if(!content)return{kind:"blank",line,column:1,raw};if(content==="START"||content==="END")return{kind:content.toLowerCase(),line,column:raw.indexOf(content)+1,raw};const arrow=/^->\s+(.+)$/.exec(content);if(!arrow)throw new DiagramSyntaxError("Expected START, END, or an indented -> statement",line,raw.search(/\S/)+1);const body=arrow[1].trim(),column=raw.indexOf("->")+1;const command=/^(READ|CHECK)\s+(.+)$/i.exec(body);if(command)return{kind:command[1].toLowerCase(),value:command[2].trim(),line,column,raw};const branch=/^([A-Za-z][A-Za-z0-9 _-]*):\s*(.+)$/.exec(body);if(branch)return{kind:"branch",label:branch[1].trim(),value:branch[2].trim(),line,column,raw};return{kind:"operation",value:body,line,column,raw};});}
const idFor=index=>`n${index+1}`;
export function parse(source) {
  const tokens=lex(source).filter(token=>token.kind!=="blank");
  if(!tokens.length)throw new DiagramSyntaxError("Diagram is empty",1);
  if(tokens[0].kind!=="start")throw new DiagramSyntaxError("Diagram must begin with START",tokens[0].line,tokens[0].column);
  if(tokens.at(-1).kind!=="end")throw new DiagramSyntaxError("Diagram must end with END",tokens.at(-1).line,tokens.at(-1).column);
  if(tokens.filter(token=>token.kind==="start").length!==1||tokens.filter(token=>token.kind==="end").length!==1)throw new DiagramSyntaxError("Diagram must contain exactly one START and one END",1);
  const nodes=[{id:idFor(0),type:"start",label:"START",line:tokens[0].line,edges:[]}];
  let tails=[nodes[0]],checkNode=null;
  function finishBranches(){
    if(checkNode&&!checkNode.edges.length)throw new DiagramSyntaxError("CHECK requires at least one labelled branch",checkNode.line);
    checkNode=null;
  }
  function connect(node){ for(const tail of tails)tail.edges.push({to:node.id,label:null}); tails=[node]; }
  for(const token of tokens.slice(1,-1)){
    if(token.kind==="branch"){
      if(!checkNode)throw new DiagramSyntaxError("A labelled branch must follow CHECK",token.line,token.column);
      if(checkNode.edges.some(edge=>edge.label.toLowerCase()===token.label.toLowerCase()))throw new DiagramSyntaxError("Duplicate CHECK branch label",token.line,token.column);
      const node={id:idFor(nodes.length),type:"outcome",label:token.value,line:token.line,edgeLabel:token.label,edges:[]};
      nodes.push(node);checkNode.edges.push({to:node.id,label:token.label});tails.push(node);continue;
    }
    finishBranches();
    const type=token.kind==="read"?"read":token.kind==="check"?"check":"operation";
    const node={id:idFor(nodes.length),type,label:token.value,line:token.line,edges:[]};
    nodes.push(node);connect(node);
    if(type==="check"){checkNode=node;tails=[];}
  }
  finishBranches();
  const end={id:idFor(nodes.length),type:"end",label:"END",line:tokens.at(-1).line,edges:[]};
  nodes.push(end);connect(end);
  return validate({type:"Diagram",version:1,nodes,source});
}
export function validate(ast){
  if(!ast||ast.type!=="Diagram"||!Array.isArray(ast.nodes)||ast.nodes.length<2)throw new Error("AST must contain Diagram nodes.");
  const ids=new Map(ast.nodes.map((node,index)=>[node.id,index]));
  if(ids.size!==ast.nodes.length)throw new Error("AST node ids must be unique.");
  if(ast.nodes[0].type!=="start"||ast.nodes.at(-1).type!=="end")throw new Error("AST must begin with start and end node.");
  const incoming=new Set();
  for(let index=0;index<ast.nodes.length;index++){
    const node=ast.nodes[index];
    if(!/^n[1-9][0-9]*$/.test(node.id)||!text(node.label)||!Array.isArray(node.edges))throw new Error("Invalid AST node id, label or edges.");
    if(!["start","end","check","operation","read","outcome"].includes(node.type)|| (node.type==="start"&&index!==0)||(node.type==="end"&&index!==ast.nodes.length-1))throw new Error("Invalid AST node type.");
    if(node.type==="end"?node.edges.length!==0:node.type!=="check"&&node.edges.length!==1)throw new Error("Invalid AST flow edge count.");
    if(node.type==="check"&&(!node.edges.length||node.edges.some(edge=>!text(edge.label))))throw new Error("CHECK requires labelled branches.");
    for(const edge of node.edges){if(!ids.has(edge.to)||ids.get(edge.to)<=index)throw new Error("AST edges must point forward to existing nodes.");incoming.add(edge.to);}
  }
  if(ast.nodes.slice(1).some(node=>!incoming.has(node.id)))throw new Error("AST contains an unreachable node.");
  return ast;
}
export function astJson(source){return JSON.stringify(parse(source),null,2);}
