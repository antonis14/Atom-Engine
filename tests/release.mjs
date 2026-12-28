import { launch, open } from './head.mjs'
import assert from 'node:assert/strict'
const b = await launch()
try {
  const p = await open(b, process.env.ATOM_URL || 'index.html', 1440, 900)
  await p.waitForFunction(() => window.atom, null, { timeout: 60000 })
  await p.waitForTimeout(800)
  await p.screenshot({ path: 'test-results/Editor.png' })
  await p.evaluate(async () => {
    await atom.novo('maze')
    await atom.play()
  })
  await p.waitForTimeout(950)
  await p.screenshot({ path: 'test-results/Jardim.png' })
  const r = await p.evaluate(async () => {
    atom.stop()
    await atom.novo('fox')
    atom.model('converter')
    atom.model('uv', 'cubo')
    let fox = atom.projeto().items[0].mesh
    const file = await (await atom.export('glb')).arrayBuffer()
    const json = JSON.parse(
      new TextDecoder().decode(new Uint8Array(file, 20, new DataView(file).getUint32(12, true))),
    )
    await atom.novo('studio')
    atom.model('uv', 'cubo')
    const { uv } = atom.projeto().items[0].mesh
    const areas = new Set()
    for (let i = 0; i < uv.length; i += 2) areas.add(Math.floor(uv[i] * 3) + 3 * Math.floor(uv[i + 1] * 2))
    atom.batch([
      { op: 'add', tipo: 'personagem' },
      { op: 'keyframe', time: 0 },
      { op: 'pose', angles: { Cabeça: [0, 20, 0] } },
      { op: 'keyframe', time: 1 },
    ])
    return [
      new Set(fox.c).size,
      json.meshes[0].primitives[0].attributes.COLOR_0,
      areas.size,
      atom.projeto().items.at(-1).keys.length,
    ]
  })
  console.log(r)
  assert(r[0] > 4 && r[1] != null && r[2] === 6 && r[3] === 2)
  assert.deepEqual(p.errors, [])
  console.log('PASS exportação das cores, seis áreas UV e animação em lote')
} finally {
  await b.close()
}
