import { publishDownloads, supervise } from '../automation-runtime.mjs'
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import http from 'node:http'
import { piece, validate, empty, migrate } from '../src/project.js'
import { startServer } from '../server.mjs'
import { launch } from './head.mjs'
let wrote = false
await assert.rejects(
  () =>
    publishDownloads(
      { errors: ['pageerror'] },
      [
        [
          {
            saveAs() {
              wrote = true
            },
          },
          'bad.glb',
        ],
      ],
      'test-results/rejected',
    ),
  /pageerror/,
)
assert(!wrote)
const version = JSON.parse(fs.readFileSync('package.json')).version
const p = empty()
p.items = [piece('cubo')]
for (const props of [
  { metal: -1 },
  { rough: 1.1 },
  { alpha: 2 },
  { pose: { Cauda: [0, 0, 0] } },
  { tex: 'missing' },
  { easing: 5 },
  { joint: p.items[0].id },
  { seed: Infinity },
  { loop: 1 },
  { cols: 2048 },
]) {
  const bad = structuredClone(p)
  Object.assign(bad.items[0], props)
  assert.throws(() => validate(bad))
}
assert.throws(() => validate({ ...p, settings: { ...p.settings, speed: -1 } }))
assert.equal(
  migrate({ mode: '2D', items: [{ tipo: 'cubo' }], scenes: [{ id: 'a', items: [] }] }).scenes[0].script,
  '',
)
assert.equal(migrate({ mode: '2D', items: [{ tipo: 'cubo' }] }).items[0].tipo, 'cubo')
const schema = JSON.parse(fs.readFileSync('tools.json'))
for (const t of schema)
  for (const o of t.inputSchema.properties.operations?.items.oneOf || [])
    if (o.properties.id) assert.equal(o.properties.id.maxLength, 100)
const wasm = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('native/core.wasm'))).exports
const mem = new Float32Array(wasm.memory.buffer, wasm.buffer(), wasm.limit())
mem.set([1, 2, 3, 0, 1, 0])
for (const radius of [NaN, 0, -1, Infinity]) assert.equal(wasm.brush(1, 1, 2, 3, radius, 1, 1, 1, 1), 0)
wasm.terrain(3, 1, 4, Infinity, NaN)
assert.deepEqual([...mem.slice(0, 3)], [1, 2, 3])
mem[7] = NaN
assert.equal(wasm.skin(1, 2), 0)
assert.equal(wasm.blendFrame(4, 0.5, 1), 0)
mem.set([
  0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1, 2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 1,
  0, 0, 0, 0, 1, 0, 4, 0, 0, 1,
])
assert.equal(wasm.skin4(1, 2), 1)
assert.equal(mem[0], 2)
assert(Math.abs(mem[4] - 2 * mem[3]) < 1e-6)
console.log('PASS validation, migration, WASM NaN and bounds')
const pe = fs.readFileSync('native/player.exe')
assert.equal(pe.toString('ascii', 0, 2), 'MZ')
assert.equal(pe.readUInt32LE(pe.readUInt32LE(60)), 0x4550)
if (process.platform === 'win32') {
  const footer = Buffer.from('ATOMHTML0000')
  footer.writeUInt32LE(30, 8)
  for (const [kind, body] of [
    ['truncated', footer.subarray(0, 9)],
    ['corrupt', footer],
  ]) {
    const name = 'test-results/' + kind + '.exe'
    fs.writeFileSync(name, Buffer.concat([pe, Buffer.alloc(30), body]))
    const result = spawnSync(name, [], { windowsHide: true, timeout: 20000 })
    assert.equal(result.status, 3, result.error?.message)
  }
  console.log('PASS PE and Windows rejection of truncated or corrupt payloads')
} else console.log('SKIP Windows execution')
const badJob = 'test-results/invalid.json'
fs.writeFileSync(badJob, JSON.stringify({ operations: [{ op: 'unknown' }] }))
const cli = spawnSync(process.execPath, ['agent.mjs', badJob], {
  encoding: 'utf8',
  env: { ...process.env, ATOM_CHROME: 'missing' },
})
assert.equal(cli.status, 1)
assert.match(cli.stderr, /Uso: node agent/)
const busy = http.createServer((req, res) => res.end('occupied')).listen(0, '127.0.0.1')
await once(busy, 'listening')
const port = busy.address().port
const conflict = spawnSync(process.execPath, ['./server.mjs'], {
  encoding: 'utf8',
  env: { ...process.env, ATOM_PORT: String(port) },
  timeout: 20000,
})
busy.close()
assert.match(conflict.stderr, new RegExp('porta ' + port + ' já'))
const b = await launch(),
  server = startServer()
await once(server, 'listening')
try {
  const page = await b.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 600))
  })
  await page.route('**/editor.js', (r) =>
    r.fulfill({ path: 'test-results/probe.js', contentType: 'text/javascript' }),
  )
  const response = await page.goto('http://127.0.0.1:' + server.address().port + '/')
  assert.match(response.headers()['content-security-policy'], /frame-ancestors 'none'/)
  assert.equal(response.headers()['x-frame-options'], 'DENY')
  await page.waitForFunction(() => window.__test)
  const ms = await page.evaluate(async (version) => {
    const a = window.__test,
      sim = a.sim
    const must = (ok, msg) => {
      if (!ok) throw Error(msg)
    }
    must(
      atom.version === version && document.querySelector('.statusBrand').textContent.includes(version),
      'version',
    )
    await atom.novo('3D')
    // Silent mono PCM fixture tests real decoding, concurrent voices and cleanup.
    const pcm = new Uint8Array(16044),
      header = new DataView(pcm.buffer)
    for (const [offset, tag] of [
      [0, 'RIFF'],
      [8, 'WAVEfmt '],
      [36, 'data'],
    ])
      pcm.set(new TextEncoder().encode(tag), offset)
    for (const [offset, value] of [
      [4, 16036],
      [16, 16],
      [20, 1],
      [22, 1],
      [24, 8000],
      [28, 16000],
      [32, 2],
      [34, 16],
      [40, 16000],
    ])
      header.setUint16(offset, value, true)
    const track = {
      id: 'silent',
      type: 'audio',
      data: 'data:audio/wav;base64,' + btoa(String.fromCharCode(...pcm)),
    }
    const bus = sim.bus,
      env = { p: { assets: [track] }, settings: { volume: 0.5, sfxVolume: 0.25, musicVolume: 0.75 } }
    await Promise.all(Array.from({ length: 12 }, () => bus.play(env, 'silent')))
    must(
      bus.sources.size === 12 &&
        bus.buffers.size === 1 &&
        bus.master.gain.value === 0.5 &&
        bus.music.gain.value === 0.75 &&
        bus.sfx.gain.value === 0.25,
      'Web Audio gain routing',
    )
    bus.stop()
    must(!bus.sources.size && !bus.buffers.size, 'audio release')
    const day = a.view.sun.intensity
    atom.batch([{ op: 'settings', props: { night: true } }])
    must(a.view.sun.intensity < day, 'night')
    const avatar = atom.create('personagem', { anim: 'andar' })
    const entry = a.view.entries.get(avatar)
    entry.mixer = {
      setTime() {
        throw Error('simulation')
      },
    }
    try {
      a.view.tick(0.01, 0.1)
    } catch (e) {
      must(e.message === 'simulation', 'idle exception')
    } finally {
      entry.mixer = null
    }
    must(a.get(avatar).anim === 'andar', 'idle mutation')
    const before = JSON.stringify(atom.project())
    for (const text of ['cubo' + ' '.repeat(510), 'cubo; efeitos', 'cubo;'.repeat(12) + 'esfera']) {
      let refused = false
      try {
        atom.command(text)
      } catch {
        refused = true
      }
      must(refused && JSON.stringify(atom.project()) === before, 'assistant bounds')
    }
    const box = atom.create('cubo', { mat: 'madeira', bevel: 0 })
    a.ui.inspect.change({ dataset: { prop: 'fisica' }, type: 'select-one', value: 'jogador' })
    must(a.get(avatar).fisica === 'fixo', 'previous player')
    atom.model('uv', 'cubo')
    must(a.get(box).mat === 'madeira', 'UV material')
    const { gridIndex, subdivide } = window.testOps
    must(gridIndex(128, 129, 128, 128) === 16383 && gridIndex(-1, -1, 128, 128) === 0, 'grid bounds')
    const huge = {
      v: Array(229998).fill(0),
      f: Array.from({ length: 360000 }, (_, i) => (i * 17 + Math.floor(i / 3) * 103) % 76666),
    }
    const sizeBefore = huge.v.length
    let rejected = false
    try {
      subdivide(huge)
    } catch {
      rejected = true
    }
    must(rejected && sizeBefore === huge.v.length, 'partial subdivision')
    await atom.novo('3D')
    const floor = atom.create('malha', {
      mesh: { v: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], f: [0, 2, 1, 0, 3, 2] },
      pos: [0, 0, 0],
    })
    const hero = atom.create('cubo', { fisica: 'jogador', pos: [0, 2, 0] })
    await atom.play()
    atom.pause()
    const phys = sim.phys
    must(a.view.entries.get(floor).collider.shapeType() === 6, 'fixed trimesh')
    const cast = phys.world.castRayAndGetNormal
    phys.world.castRayAndGetNormal = (r) => (r.origin.z > 0.1 ? { normal: { y: 1 } } : null)
    must(phys.grounded(phys.player), 'Z ground ray')
    phys.world.castRayAndGetNormal = cast
    let done
    sim.cpp = { call: () => new Promise((r) => (done = r)) }
    atom.pause()
    const pending = sim.step(1 / 60)
    atom.pause()
    done([['score', null, 100]])
    await pending
    sim.cpp = null
    must(sim.score === 0, 'late C++')
    const go = sim.go
    sim.go = async () => {
      await Promise.resolve()
      must(sim.busy, 'go unlocked')
      sim.next = ''
      await new Promise((r) => (done = r))
    }
    sim.next = 'next'
    const step = sim.step(1 / 60, true)
    await Promise.resolve()
    must(sim.busy, 'transition')
    done()
    await step
    sim.go = go
    for (let i = 0; i < 251; i++) {
      sim.applyCommands([
        ['spawn', null, 'cubo', 0, 0, 0, '#abcdef', 'tmp', 'visual'],
        ['destroy', 'tmp'],
      ])
    }
    must(!sim.spawned, 'spawn leak')
    atom.stop()
    await atom.novo('2D')
    const id = atom.create('retângulo', { fixRot: true })
    await atom.play()
    atom.pause()
    const item = a.view.entries.get(id)
    const turn = () => sim.applyCommands([['rotate', id, 40, 30, 25]])
    turn()
    must(item.group.rotation.z === 0, 'fixRot')
    item.o.fixRot = false
    turn()
    must(
      item.group.rotation.x === 0 && item.group.rotation.y === 0 && item.group.rotation.z > 0,
      '2D rotation',
    )
    atom.stop()
    await atom.novo('3D')
    atom.batch([
      { op: 'settings', props: { goal: 2 } },
      { op: 'script', source: 'function start(){addScore(2)}' },
    ])
    await atom.play()
    atom.pause()
    await atom.step()
    must(sim.finished && sim.score === 2, 'script goal')
    atom.stop()
    await atom.novo('3D')
    const v = [],
      f = []
    for (let y = 0; y <= 100; y++)
      for (let x = 0; x <= 100; x++) {
        const i = v.length / 3
        v.push(x / 100, y / 100, 0)
        if (x && y) f.push(i, i - 1, i - 101, i - 101, i - 1, i - 102)
      }
    const big = atom.create('malha', { mesh: { v, f } })
    const original = JSON.stringify
    const mesh = a.get(big).mesh
    JSON.stringify = (value, ...rest) => {
      if (value === mesh || (Array.isArray(value) && value.includes(mesh))) throw Error('mesh serialized')
      return original(value, ...rest)
    }
    const timings = []
    try {
      for (let i = 0; i < 15; i++) {
        const t = performance.now()
        a.view.sync()
        timings.push(performance.now() - t)
      }
    } finally {
      JSON.stringify = original
    }
    return timings.sort((a, b) => a - b)[7]
  }, version)
  console.log('PASS Web Audio • 12 simultaneous sources, one decoded buffer, three gains and stop')
  console.log('view.sync 20000 triangles median', ms, 'ms')
  assert(ms < 20)
  assert.deepEqual(errors, [])
  const signals = new EventEmitter(),
    exit = once(signals, 'exit')
  signals.exit = (code) => signals.emit('exit', code)
  supervise(
    {
      async close() {
        await this.onclose()
      },
    },
    () => b,
    signals,
  )
  signals.emit('SIGTERM')
  assert.deepEqual(await exit, [0])
  assert(!b.isConnected())
  console.log('PASS pageerror before write and SIGTERM handler closed Chromium')
  console.log('PASS UI, engine, physics, playback, server, CLI and mesh regression')
} finally {
  await b.close()
  server.close()
}
