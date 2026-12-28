import { strict as assert } from 'node:assert'
import fs from 'node:fs'
import { launch, open } from './head.mjs'
const cpp = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('native/core.wasm'))).exports
const arena = new Float32Array(cpp.memory.buffer, cpp.buffer(), cpp.limit())
arena.fill(0, 0, 25)
arena[1] = 1
arena[5] = 1
assert.equal(cpp.route(5, 5, 0, 24), 1)
arena.fill(0, 0, 25)
arena[2] = arena[7] = arena[12] = arena[17] = 1
const arr = [...arena.slice(0, cpp.route(5, 5, 0, 4))]
assert.equal(arr.at(-1), 4)
assert(arr.includes(22))
console.log('PASS A* C++ • quinas bloqueadas e desvio', arr)
const b = await launch()
try {
  const p = await open(b, process.env.ATOM_URL || 'index.html', 1300, 800)
  await p.waitForFunction(() => window.atom != null)
  const reports = await p.evaluate(async () => {
    const reports = []
    for (const dim of ['2D', '3D']) {
      const flat = dim === '2D',
        pos = (x, z) => (flat ? [x, z, 0] : [x, 0.54, z])
      await atom.novo(dim)
      if (!flat) atom.create('cubo', { nome: 'Chão', dim: [16, 1, 14], pos: [0, -0.5, 0], fisica: 'fixo' })
      else atom.batch([{ op: 'settings', props: { style: 'superior', cam: 'fixa', camY: 0 } }])
      atom.create('cubo', {
        nome: 'Parede',
        dim: flat ? [1.2, 4, 0.1] : [1.2, 3, 4],
        pos: flat ? [0, 0, 0] : [0, 1.5, 0],
      })
      const hero = atom.create('personagem', {
        nome: 'Alvo',
        pos: pos(4, 0),
        dim: [0.8, 1, 0.85],
        fisica: 'jogador',
      })
      atom.create('raposa', { navMode: 'seguir', fisica: 'livre' })
      const fox = atom.state().selected[0]
      if (atom.projeto().items.find((k) => k.id === fox).navMode !== 'seguir')
        throw Error('Configuração IA via API')
      atom.edit(fox, {
        nome: 'Acompanhante',
        pos: pos(-4, 0),
        dim: [0.85, 1, 0.85],
        navSpeed: 3,
        navRange: 16,
        navStop: 1.15,
      })
      let start = JSON.stringify(atom.projeto())
      const position = () => atom.state().objects.find((k) => k.id === fox).position
      const log = []
      let excursion = 0
      await atom.play()
      atom.pause()
      for (let i = 0; i < 370; i++) {
        atom.step()
        let [x, y, z] = position()
        if (i % 40 === 0) log.push([x, y, z].map((n) => +n.toFixed(2)))
        excursion = Math.max(excursion, Math.abs(flat ? y : z))
      }
      const last = position()
      atom.stop()
      if (start !== JSON.stringify(atom.projeto())) throw Error('Alterou o projeto.')
      atom.edit(fox, { navMode: 'patrulhar', navOffset: [1.9, 0, 0] })
      await atom.play()
      atom.pause()
      let low = Infinity,
        high = -Infinity
      for (let j = 0; j < 180; j++) {
        atom.step()
        if (j > 39) {
          low = Math.min(low, position()[0])
          high = Math.max(high, position()[0])
        }
      }
      atom.stop()
      atom.edit(fox, { navMode: 'fugir', pos: pos(2.5, 3) })
      await atom.play()
      atom.pause()
      for (let j = 0; j < 36; j++) atom.step()
      const escaped = position()
      atom.stop()
      reports.push({
        dim,
        last,
        log,
        patrol: [low, high],
        escaped,
        excursion,
        errors: atom.logs().filter((e) => e.type === 'error'),
      })
    }
    return reports
  })
  console.log(JSON.stringify(reports))
  for (let r of reports) {
    assert(r.excursion > 2)
    assert(r.last[0] > 2.75 && r.last[0] < 4)
    assert(r.patrol[1] - r.patrol[0] > 1.2)
    assert(r.escaped[r.dim === '2D' ? 1 : 2] > 3.65)
    assert.deepEqual(r.errors, [])
  }
  await p.locator('details[data-section="agent"] summary').click()
  await p.locator('[data-prop="navMode"]').selectOption('vigiar')
  await p.locator('[data-act="navPoint"]').click()
  await p.waitForFunction(() => atom.projeto().items.at(-1).navPath.length === 1)
  await p.screenshot({ path: 'test-results/nav-path.png' })
  assert.deepEqual(p.errors, [])
  console.log('PASS rotas 2D e 3D com obstáculos, perseguição, patrulha, fuga e Inspetor')
} finally {
  await b.close()
}
