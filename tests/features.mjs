import { launch, open } from './head.mjs'
import assert from 'node:assert/strict'
const b = await launch()
try {
  const p = await open(b)
  await p.waitForFunction(() => window.atom)
  const url = p.url()
  const r = await fetch(url + 'editor.js')
  await r.arrayBuffer()
  assert.equal(
    (await fetch(url + 'editor.js', { headers: { 'If-None-Match': r.headers.get('etag') } })).status,
    304,
  )
  assert.equal((await fetch(url + 'src/main.js')).status, 404)
  assert.equal((await fetch(url, { method: 'POST' })).status, 403)
  const data = await p.evaluate(async () => {
    await atom.novo('3D')
    const rejects = (fn) => {
      let old = JSON.stringify(atom.project())
      try {
        fn()
      } catch {
        return old === JSON.stringify(atom.project())
      }
      return false
    }
    const tests = [
      'cubo; floresta',
      'raposa',
      'jogo',
      'fogo',
      'script',
      'cubo; apagar',
      'planeje uma vila',
      'quadrado;'.repeat(13) + 'cubo',
    ].map((s) => rejects(() => atom.command(s)))
    atom.command('Crie um quadrado verde; triângulo; retangulo; circulo')
    const dims = atom.project().items.map((o) => o.dim)
    const box = atom.create('cubo', {
      bevel: 0,
      efeito: 'fogo',
      fxWind: [1, 0, 0],
      fxGravity: 1,
      fxEndSize: 0.4,
    })
    atom.batch([{ op: 'convert' }, { op: 'subdivide' }])
    if (atom.inspectMesh(box).triangles !== 48) throw Error('Subdivisão')
    tests.push(rejects(() => atom.edit(box, { fxEndSize: -1 })))
    const robot = atom.create('robô')
    const fox = atom.create('raposa')
    atom.batch([
      { op: 'pose', angles: { Cabeça: [10, 20, 30], Cauda: [5, 6, 7] } },
      { op: 'keyframe', time: 0 },
      { op: 'retarget', id: robot, from: fox },
    ])
    const pose = atom.project().items.find((o) => o.id === robot).keys[0].pose
    atom.batch([
      { op: 'add', tipo: 'malha', props: { mesh: { v: [0, 0, 0, 1, 0, 0, 0, 1, 0], f: [0, 1, 2] } } },
      {
        op: 'material',
        nodes: [
          { op: 'color', value: '#ff0000' },
          { op: 'color', value: '#0000ff' },
          { op: 'mix', a: 0, b: 1, factor: 0.5 },
          { op: 'surface', color: 2 },
        ],
      },
    ])
    const mat = (x) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]
    const op = { op: 'skin', links: [0, 1, 0, 0, 1, 0.5, 0, 1, 1], matrices: [...mat(0), ...mat(2)] }
    tests.push(rejects(() => atom.batch([{ ...op, links: [1, 2, 3] }])))
    const info = atom.inspectMesh()
    atom.batch([op])
    const mesh = atom.project().items.at(-1)
    await atom.novo('2D')
    tests.push(rejects(() => atom.command('quadrado')))
    return { tests, dims, pose, info, mesh }
  })
  assert(data.tests.every(Boolean))
  assert.equal(data.dims.length, 4)
  assert(data.dims.every((d) => d[2] > 0))
  assert.deepEqual(data.pose, { Cabeça: [10, 20, 30] })
  assert.equal(data.info.area, 0.5)
  assert.deepEqual(data.mesh.mesh.v, [0, 0, 0, 2, 0, 0, 2, 1, 0])
  assert.equal(data.mesh.cor, '#bc00bc')
  assert.deepEqual(p.errors, [])
  console.log('PASS HTTP, shapes, refusal, retarget, skinning, mesh analysis and PBR graph')
} finally {
  await b.close()
}
