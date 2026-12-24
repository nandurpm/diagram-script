import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp,writeFile,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn,spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { parse,validate } from '../src/language.mjs';
import { renderSvg, renderMermaid } from '../src/render.mjs';

test('empty flow connects START to END',()=>assert.deepEqual(parse('START\nEND').nodes[0].edges,[{to:'n2',label:null}]));
test('branch block rejoins at next statement regardless of outcome',()=>{
  const ast=parse('START\n -> CHECK state\n -> YES: Record\n -> NO: Skip\n -> Finish\nEND');
  const finish=ast.nodes.find(node=>node.label==='Finish');
  assert.deepEqual(ast.nodes.filter(node=>node.type==='outcome').map(node=>node.edges[0].to),[finish.id,finish.id]);
  const svg=renderSvg(ast);
  const ys=[...svg.matchAll(/translate\([\d.]+,([\d.]+)\)/g)].map(match=>Number(match[1]));
  assert.ok(ys[2]===ys[3]&&ys[4]>ys[3]+58);
});
test('duplicate branch labels fail explicitly',()=>assert.throws(()=>parse('START\n -> CHECK x\n -> YES: A\n -> yes: B\nEND'),/Duplicate CHECK branch/));
test('comments preserve embedded URL and numeric label characters',()=>{
  const ast=parse('START\n -> READ https://example.org/a#b // Remark\n -> note#1 # Comment\nEND');
  assert.equal(ast.nodes[1].label,'https://example.org/a#b');
  assert.equal(ast.nodes[2].label,'note#1');
});
test('Mermaid treats delimiters as label text, not graph syntax',()=>{
  const output=renderMermaid(parse('START\n -> READ x] --> pwn[extra\nEND'));
  assert.match(output,/n2\["x#93; --#62; pwn#91;extra"\]/);
  assert.doesNotMatch(output,/\] --> pwn\[/);
});
test('validate rejects unreachable and backward AST edges',()=>{
  const ast=parse('START\n -> Read\nEND');
  ast.nodes[0].edges[0].to='n1';
  assert.throws(()=>validate(ast),/forward/);
});
test('render refuses to overwrite original input',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'diagram-script-test-'));try{
    const input=join(dir,'example.diagram'),source='START\nEND';
    await writeFile(input,source);
    const result=spawnSync(process.execPath,['src/cli.mjs','render',input,'--format','html','--out',input],{encoding:'utf8'});
    assert.notEqual(result.status,0);assert.match(result.stderr,/must not overwrite/);assert.equal(await readFile(input,'utf8'),source);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('local preview serves only selected HTML, not neighboring synthetic files',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'diagram-preview-test-'));let child;
  try{
    const input=join(dir,'preview.html');await writeFile(input,'<h1>Demo</h1>');await writeFile(join(dir,'other.txt'),'synthetic fixture');
    child=spawn(process.execPath,['src/cli.mjs','serve',input,'--port','0'],{stdio:['ignore','pipe','pipe']});
    const ready=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Preview exited before ready');})]);
    const {url}=JSON.parse(ready[0].toString());assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
    const root=await fetch(url);assert.equal(root.status,200);assert.equal(await root.text(),'<h1>Demo</h1>');assert.equal(root.headers.get('x-content-type-options'),'nosniff');
    assert.equal((await fetch(url+'/other.txt')).status,404);assert.equal((await fetch(url,{method:'POST'})).status,405);
  }finally{if(child&&child.exitCode===null){child.kill();await once(child,'exit');}await rm(dir,{recursive:true,force:true});}
});
