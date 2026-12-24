import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { parse } from './language.mjs';
import { renderHtml } from './render.mjs';

const port=Number(process.env.PORT||4080);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535.');
const host=process.env.RENDER==='true'?'0.0.0.0':'127.0.0.1';
const source=await readFile(new URL('../examples/voltage-check.diagram',import.meta.url),'utf8');
const fullViewportCss='<style id="render-full-viewport">html,body{width:100%;min-height:100%;margin:0}body{min-height:100vh}main,.wrap,.app,.container{max-width:none;box-sizing:border-box}@media(max-width:640px){body{min-width:0;overflow-x:hidden}}</style>';
const html=renderHtml(parse(source)).replace('</head>',fullViewportCss+'</head>');
createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
  if(!['/','/voltage-check.html'].includes(new URL(req.url||'/','http://localhost').pathname)){res.writeHead(404);res.end('Report asset not found');return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':Buffer.byteLength(html),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:html);
}).listen(port,host,()=>console.log(JSON.stringify({port,host,mode:'synthetic-demo-report-host'})));
