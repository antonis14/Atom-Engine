import { launch, open } from './head.mjs'
import { strict as assert } from 'node:assert'
import fs from 'node:fs'
const b = await launch()
let p
try {
  p = await open(b, process.env.ATOM_URL || 'index.html', 1260, 800)
  await p.waitForFunction(() => window.atom)
  await p.evaluate(async () => {
    await atom.novo('3D')
    atom.create('personagem')
  })
  const click = (k) =>
    p
      .locator('[data-act="' + k + '"]:visible')
      .first()
      .click()
  await click('space:animar')
  await p.locator('#jointName').selectOption('Braço D')
  const set = async (v) => {
    let x = p.locator('input[data-bone="2"]')
    await x.fill(String(v))
    await x.press('Tab')
  }
  await set(0)
  await click('addKey')
  await p.locator('#tlFrame').fill('30')
  await p.keyboard.press('Tab')
  await click('poseKey')
  await set(145)
  await click('addKey')
  const keys = await p.evaluate(() => atom.projeto().items[0].keys)
  assert.deepEqual(
    keys.map((k) => k.pose['Braço D']?.[2] ?? 0),
    [0, 145],
  )
  await p.evaluate(() => atom.seek(0.5))
  await click('poseKey')
  assert.equal(await p.evaluate(() => atom.projeto().items[0].pose['Braço D'][2]), 72.5)
  await click('focus')
  await p.waitForTimeout(450)
  await p.screenshot({ path: 'test-results/pose.png' })
  const dl = p.waitForEvent('download')
  await p.evaluate(async () => {
    await atom.download('glb')
  })
  const file = 'test-results/pose.glb'
  await (await dl).saveAs(file)
  const binary = fs.readFileSync(file),
    json = JSON.parse(binary.toString('utf8', 20, 20 + binary.readUInt32LE(12)))
  const anim = json.animations[0],
    arm = json.nodes.findIndex((t) => t.name === 'Braço D')
  console.log('animação', anim.name, anim.channels.length, arm)
  assert(arm !== -1)
  const channel = anim.channels.find((c) => c.target.node === arm && c.target.path === 'rotation')
  assert(channel)
  const out = json.accessors[anim.samplers[channel.sampler].output]
  assert(out.count > 30)
  const start =
    28 + binary.readUInt32LE(12) + (json.bufferViews[out.bufferView].byteOffset || 0) + (out.byteOffset || 0)
  const z = (i) => binary.readFloatLE(start + i * 16 + 8)
  assert(Math.abs(z(0)) < 0.002)
  assert(Math.abs(z(30) - Math.sin((145 * Math.PI) / 360)) < 0.01)
  await p.locator('#importFile').setInputFiles(file)
  await p.waitForFunction(() => atom.projeto().items.at(-1)?.tipo === 'modelo')
  assert.equal(await p.evaluate(() => atom.projeto().assets.at(-1).clips[0]), 'Atom')
  await p.evaluate(() => atom.novo('island'))
  const total = await p.evaluate(async () => {
    let f = await atom.export('glb')
    return f.size
  })
  console.log('Cena total GLB', total)
  assert(total > 10000)
  assert.deepEqual(p.errors, [])
  console.log('PASS pose articulada, interpolação, GLB animado, reimportação de clipe e cena')
} catch (e) {
  await p?.screenshot({ path: 'test-results/anim-failure.png' }).catch(() => {})
  throw e
} finally {
  await b.close()
}
