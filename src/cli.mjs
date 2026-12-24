#!/usr/bin/env node
import { readFile,writeFile,mkdir,stat,realpath } from "node:fs/promises";import { createServer } from "node:http";import { basename,resolve,dirname } from "node:path";import { astJson,parse } from "./language.mjs";import { renderHtml,renderMermaid,renderSvg } from "./render.mjs";
const usage=`Diagram Script — offline technical flowchart DSL\n\nUsage:\n  diagram-script parse <file.diagram>\n  diagram-script validate <file.diagram>\n  diagram-script render <file.diagram> --format svg|html|mermaid --out <output-file>\n  diagram-script serve <html-file-or-directory> [--port 4075]`;
function parseArgs(args){const values=new Map(),positional=[];for(let i=0;i<args.length;i+=1){const token=args[i];if(!token.startsWith('--')){positional.push(token);continue}const[key,inline]=token.split('=',2);values.set(key,inline??args[++i])}return{values,positional}}const print=value=>process.stdout.write(`${JSON.stringify(value,null,2)}\n`);
async function render(file,format,out){const source=await readFile(file,"utf8"),ast=parse(source),content=format==="svg"?renderSvg(ast):format==="mermaid"?renderMermaid(ast):format==="html"?renderHtml(ast):null;if(!content)throw new Error("format must be svg, html, or mermaid.");const target=resolve(out);const sourcePath=await realpath(file);const targetPath=await realpath(target).catch(error=>{if(error.code==="ENOENT")return target;throw error;});if(sourcePath===targetPath)throw new Error("Output must not overwrite the input diagram.");await mkdir(dirname(target),{recursive:true});await writeFile(target,content);return{output:target,format,nodes:ast.nodes.length};}
async function serve(input,port){
  if(!Number.isInteger(port)||port<0||port>65535)throw new Error("Port must be an integer from 0 to 65535.");
  let target=resolve(input);
  if((await stat(target)).isDirectory())target=resolve(target,"index.html");
  if(!target.toLowerCase().endsWith(".html")||!(await stat(target)).isFile())throw new Error("Render an HTML diagram first or pass an HTML file.");
  const body=await readFile(target);
  const server=createServer((req,res)=>{
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405,{Allow:"GET, HEAD"});res.end();return;}
    if(new URL(req.url||"/","http://localhost").pathname!=="/"){res.writeHead(404);res.end("File not found");return;}
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Content-Length":body.length,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(req.method==="HEAD"?undefined:body);
  });
  server.on("error",error=>{process.stderr.write(error.message+"\n");process.exitCode=1;});
  server.listen(port,"127.0.0.1",()=>print({url:"http://127.0.0.1:"+server.address().port,scope:"localhost only"}));
}
async function main(){const[command,...args]=process.argv.slice(2);if(!command||command==='help'||command==='--help')return process.stdout.write(`${usage}\n`);const input=parseArgs(args),file=input.positional[0];if(command==='parse')return process.stdout.write(`${astJson(await readFile(file,'utf8'))}\n`);if(command==='validate'){const ast=parse(await readFile(file,'utf8'));return print({valid:true,nodes:ast.nodes.length});}if(command==='render')return print(await render(file,input.values.get('--format')??'svg',input.values.get('--out')??`reports/${basename(file)}.svg`));if(command==='serve')return serve(file??'reports/demo/voltage-check.html',Number(input.values.get('--port')??process.env.PORT??'4075'));throw new Error(`Unknown command: ${command}`)}main().catch(error=>{process.stderr.write(`${error.name??'Error'}: ${error.message}\n`);process.exitCode=1});
