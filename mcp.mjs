import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { supervise } from './automation-runtime.mjs'
import Ajv from 'ajv'
import { launch, open } from './browser.mjs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
const root = fileURLToPath(new URL('.', import.meta.url))
const tools = JSON.parse(await fs.readFile(path.join(root, 'tools.json'), 'utf8'))
const ajv = new Ajv({ ownProperties: true })
const checks = new Map(tools.map((t) => [t.name, ajv.compile(t.inputSchema)]))
const server = new Server({ name: 'atom-studio', version: '0.6.0' }, { capabilities: { tools: {} } })
let browser,
  page,
  queue = Promise.resolve()
async function session() {
  if (browser?.isConnected() && page && !page.isClosed()) return page
  if (browser?.isConnected()) await browser.close()
  browser = await launch()
  try {
    const p = await open(browser)
    await p.waitForFunction(() => window.atom, null, { timeout: 90000 })
    await p.evaluate(() => atom.novo('Modelo'))
    return (page = p)
  } catch (e) {
    await browser.close()
    throw e
  }
}
async function execute({ name, arguments: args = {} }) {
  const check = checks.get(name)
  if (!check || !check(args)) throw Error(check ? ajv.errorsText(check.errors) : 'Ferramenta desconhecida')
  const p = await session()
  if (name === 'atom_export') {
    const dir = path.join(root, 'exports')
    await fs.mkdir(dir, { recursive: true })
    const target = path.join(dir, randomUUID() + '.' + (args.format === 'rojo' ? 'rojo.zip' : args.format))
    const [dl] = await Promise.all([
      p.waitForEvent('download', { timeout: 90000 }),
      p.evaluate(async (f) => {
        await atom.download(f.format, false, { wedges: f.wedges })
      }, args),
    ])
    if (p.errors.length) throw Error(p.errors.join(' '))
    await dl.saveAs(target)
    return { file: target }
  }
  return p.evaluate(
    async ({ name, args }) => {
      switch (name) {
        case 'atom_state':
          return atom.state()
        case 'atom_schema':
          return atom.schema()
        case 'atom_read':
          return atom.project().items.find((o) => o.id === args.id) ?? null
        case 'atom_new':
          await atom.novo(args.mode)
          return atom.state()
        case 'atom_preview': {
          const { project, created, selected } = atom.preview(args.operations)
          return {
            created,
            selected,
            count: project.items.length,
            items: project.items.filter((o) => selected.includes(o.id)),
          }
        }
        case 'atom_apply':
          if (args.revision !== atom.state().revision) throw Error('Revisão desatualizada')
          return atom.batch(args.operations)
        case 'atom_mesh':
          return atom.inspectMesh(args.id)
        case 'atom_undo':
          atom.undo()
          return atom.state()
        case 'atom_script':
          if (args.language === 'cpp') {
            const module = await atom.exportCpp(args.source)
            return { valid: true, bytes: atob(module.wasm).length }
          }
          await atom.script(args.source)
          return { valid: true }
      }
    },
    { name, args },
  )
}
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }))
server.setRequestHandler(CallToolRequestSchema, ({ params }) => {
  const task = queue.then(() => execute(params))
  queue = task.catch(() => {})
  return task.then(
    (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] }),
    (e) => ({ isError: true, content: [{ type: 'text', text: e.message }] }),
  )
})
supervise(server, () => browser)
await server.connect(new StdioServerTransport())
