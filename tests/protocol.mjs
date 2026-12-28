import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { unzipSync } from 'fflate'
const client = new Client({ name: 'atom-test', version: '1.0.0' })
await client.connect(new StdioClientTransport({ command: process.execPath, args: ['mcp.mjs'] }))
try {
  const list = await client.listTools()
  assert.equal(list.tools.length, 10)
  const call = async (name, args = {}, error = false) => {
    const out = await client.callTool({ name: 'atom_' + name, arguments: args })
    assert.equal(!!out.isError, error, out.content[0].text)
    if (!error) return JSON.parse(out.content[0].text)
  }
  const state = await call('new', { mode: '3D' })
  const revision = state.revision
  const operations = [
    { op: 'command', text: 'quadrado azul; retângulo; círculo; triângulo; esfera; cilindro' },
  ]
  assert.equal((await call('preview', { operations })).count, 6)
  assert.equal((await call('state')).objects.length, 0)
  await call('apply', { revision, operations: [{ op: 'bad' }] }, true)
  const result = await call('apply', { revision, operations })
  await call('apply', { revision, operations }, true)
  const id = result.created[0]
  assert.equal((await call('read', { id })).cor, '#408ef4')
  assert((await call('mesh', { id })).triangles > 0)
  assert((await call('schema')).shapes.cubo)
  assert((await call('script', { source: 'function update(){}' })).valid)
  if (fs.existsSync('clang-wasm-0.3.0.zip')) {
    const result = await call('script', {
      language: 'cpp',
      source: '#define ATOM_EXPLICIT_NAMESPACE\nvoid start(){atom::addScore(2);}',
    })
    assert(result.valid && result.bytes > 8)
    console.log('PASS MCP C++', result.bytes)
  } else await call('script', { language: 'cpp', source: 'void start(){}' }, true)
  const preview = await call('preview', { operations: [{ op: 'convert', id }, { op: 'subdivide' }] })
  assert.equal(preview.items[0].tipo, 'malha')
  const { file } = await call('export', { format: 'rojo' })
  const zip = unzipSync(fs.readFileSync(file))
  const project = JSON.parse(Buffer.from(zip['default.project.json']))
  assert.equal(Object.keys(project.tree).length, 6)
  fs.mkdirSync('test-results', { recursive: true })
  fs.writeFileSync('test-results/default.project.json', zip['default.project.json'])
  const wedges = await call('export', { format: 'rojo', wedges: true })
  const files = unzipSync(fs.readFileSync(wedges.file))
  assert.equal(JSON.parse(Buffer.from(files['report.json'])).wedges, 2)
  fs.writeFileSync('test-results/wedges.project.json', files['default.project.json'])
  assert.equal((await call('undo')).objects.length, 0)
  console.log('PASS MCP stdio, 10 tools, revision guard, schema, preview, rollback and Rojo export')
} finally {
  await client.close()
}
