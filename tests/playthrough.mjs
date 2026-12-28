import { strict as assert } from 'node:assert'
import { launch, open } from './head.mjs'
const b = await launch()
try {
  const p = await open(b, process.env.ATOM_URL || 'index.html', 1240, 800)
  await p.waitForFunction(() => window.atom != null, null, { timeout: 40000 })
  let report = await p.evaluate(async () => {
    let entries = []
    for (const [mode, name] of [
      ['maze', 'Sol'],
      ['side', 'Pipa'],
      ['island', 'Luma'],
    ]) {
      await atom.novo(mode)
      const start = JSON.stringify(atom.projeto())
      await atom.play()
      atom.pause()
      const player = () => atom.state().objects.find((o) => o.name === name)
      let s = 0,
        list = [],
        last = -1
      let snap = () => {
        let [x, y, z] = player().position
        return [s, ...[x, y, z].map((n) => Math.round(n * 100) / 100), atom.state().score]
      }
      const steps = (n, ...keys) => {
        for (let k of keys) atom.key(k)
        for (let i = 0; i < n; i++) {
          atom.step()
          if (i === 0 && keys.includes('Space')) atom.key('Space', false)
          if (s % 12 === 0 || last !== atom.state().score) {
            list.push(snap())
            last = atom.state().score
          }
          s++
        }
        for (let k of keys) atom.key(k, false)
      }
      const right = 'KeyD',
        up = 'KeyW',
        jump = 'Space'
      steps(12)
      if (mode === 'maze') {
        for (let k of [up, right, 'KeyS', right, up, right, 'KeyS']) {
          steps(k === right ? 56 : 78, k)
          steps(9)
        }
      } else if (mode === 'side') {
        steps(60, right)
        steps(64, right, jump)
        steps(50, right, jump)
        steps(61, right, jump)
      } else {
        steps(32, right)
        steps(7, right, up, jump)
        steps(8, right, up)
        steps(10, right)
        steps(9)
        steps(12, right, up)
        steps(12, up)
        steps(14, right, up)
      }
      steps(15)
      let state = atom.state(),
        hud = document.getElementById('gameHUD').textContent
      if (!hud.includes('venceu')) console.log(mode, JSON.stringify(list))
      entries.push({
        mode,
        score: state.score,
        position: snap(),
        hud,
        errors: atom.logs().filter((e) => e.type === 'error'),
      })
      atom.stop()
      if (JSON.stringify(atom.projeto()) !== start) throw Error('Projeto modificado ao encerrar.')
    }
    return entries
  })
  console.log(JSON.stringify(report))
  for (let r of report) {
    assert.equal(r.score, r.mode === 'side' ? 4 : 3)
    assert.match(r.hud, /venceu/)
    assert.deepEqual(r.errors, [])
  }
  assert.deepEqual(p.errors, [])
  console.log('PASS finais 2D e 3D por controle real da simulação')
} finally {
  await b.close()
}
