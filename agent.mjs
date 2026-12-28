import { launch, open } from './browser.mjs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { publishDownloads } from './automation-runtime.mjs'
import Ajv from 'ajv'
const usage = 'Uso: node agent.mjs tarefa.json [pasta]'
if (!process.argv[2]) throw Error(usage)
const tools = JSON.parse(await fs.readFile(new URL('./tools.json', import.meta.url), 'utf8'))
const props = (name) => tools.find((t) => t.name === 'atom_' + name).inputSchema.properties
const check = new Ajv({ ownProperties: true }).compile({
  type: 'object',
  additionalProperties: false,
  required: ['operations'],
  properties: {
    operations: { ...props('apply').operations, minItems: 0 },
    template: { enum: [...props('new').mode.enum, 'side'] },
    project: { type: 'string', minLength: 1 },
    formats: { type: 'array', uniqueItems: true, items: { enum: [...props('export').format.enum, 'exe'] } },
  },
})
let config
try {
  config = JSON.parse(await fs.readFile(process.argv[2], 'utf8'))
} catch (e) {
  throw Error(usage + ' • ' + e.message)
}
if (!check(config)) throw Error(usage + ' • ' + JSON.stringify(check.errors))
const input = config.project ? JSON.parse(await fs.readFile(config.project, 'utf8')) : null
const out = path.resolve(process.argv[3] || 'exports')
const browser = await launch()
try {
  const page = await open(browser, 'index.html', 1440, 940)
  await page.waitForFunction(() => window.atom, null, { timeout: 60000 })
  const state = await page.evaluate(
    async ({ config, input }) => {
      if (input) await atom.load(input)
      else await atom.novo(config.template || 'Modelo')
      if (config.operations.length) atom.batch(config.operations)
      atom.fit()
      return atom.state()
    },
    { config, input },
  )
  console.log(state.title, state.scene, state.objects.length, 'objetos')
  const pending = []
  for (const type of config.formats || ['json', 'glb']) {
    if (!['png', 'glb', 'stl', 'obj', 'html', 'json', 'exe', 'zip', 'rojo'].includes(type))
      throw Error('Formato inválido')
    const ready = page.waitForEvent('download', { timeout: 90000 })
    await page.evaluate(async (type) => {
      await atom.download(type)
    }, type)
    const dl = await ready
    pending.push([dl, path.basename(dl.suggestedFilename())])
    await dl.path()
  }
  await publishDownloads(page, pending, out)
} finally {
  await browser.close()
}
