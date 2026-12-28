import { strict as assert } from 'node:assert'
import { AudioBus } from '../src/audio.js'
import { piece, migrate } from '../src/project.js'
import { particles } from '../src/effects.js'
import { plan } from '../src/assistant.js'
import fs from 'node:fs'

const old = migrate(JSON.parse(fs.readFileSync('examples/Triangulo.atom.json')))
assert.deepEqual(old.items[0].fxWind, [0, 0, 0])
assert.throws(() => plan(old, [], 'floresta'))
const batch = plan(old, [], 'Crie um quadrado 3D azul; triângulo; retângulo; círculo')
assert.equal(batch.sel.length, 4)
assert.equal(batch.p.items.length, old.items.length + 4)
assert.ok(batch.p.items.slice(-4).every((o) => o.dim.every((n) => n > 0)))

function sample(props) {
  const fx = particles(piece('emissor', { intensidade: 3, ...props }), false)
  fx.update(0.2, 360)
  const { position, size } = fx.node.geometry.attributes
  const result = [position.getX(0), position.getY(0), size.getX(0)]
  fx.node.material.dispose()
  fx.node.geometry.dispose()
  return result
}
const initial = sample({})
assert.deepEqual(initial, sample({}))
const changed = sample({ fxWind: [2, 0, 0], fxGravity: 2, fxEndSize: 0 })
assert(changed[0] > initial[0] && changed[1] < initial[1] && changed[2] < initial[2])

// Simulate the browser audio API without changing device settings.
globalThis.Audio = class {
  async play() {
    this.paused = false
  }
  pause() {
    this.paused = true
  }
}
const bus = new AudioBus()
const session = { p: { assets: [{ type: 'audio', name: 'test', id: '1' }] }, settings: { volume: 0.5 } }
bus.play(session, 'absent')
assert.equal(bus.active.size, 0)
for (let i = 0; i < 12; i++) bus.play(session, 'test')
assert.equal(bus.active.size, 8)
const first = [...bus.active][0]
assert.equal(first.volume, 0.5)
bus.pause(true)
assert(first.paused)
bus.pause(false)
assert(!first.paused)
first.onended()
assert.equal(bus.active.size, 7)
bus.stop()
assert.equal(bus.active.size, 0)
console.log('PASS project migration, shapes, particle motion and simulated audio lifecycle')
