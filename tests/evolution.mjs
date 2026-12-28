import assert from 'node:assert/strict'
import { launch, open } from './head.mjs'
const browser = await launch()
try {
  const page = await open(browser)
  await page.waitForFunction(() => window.atom)
  await page.evaluate(async () => {
    await atom.novo('3D')
    atom.create('cubo')
  })
  await page
    .locator('[data-act=graphEdit]')
    .first()
    .evaluate((b) => b.click())
  await page.waitForSelector('#graphNodes')
  await page.selectOption('#kind', 'noise')
  await page.click('#appendNode')
  await page.click('#confirmButton')
  await page.waitForFunction(() => atom.project().items[0].matGraph?.length === 5)
  const report = await page.evaluate(async () => {
    const mesh = { v: [0, 0, 0, 1, 0, 0, 0, 1, 0], f: [0, 1, 2], uv: [0, 0, 1, 0, 0, 1] }
    const skin = {
      bones: ['root', 'arm', 'hand', 'tip'].map((name, i) => ({
        name,
        parent: i - 1,
        pos: [0, i ? 0.2 : 0, 0],
      })),
      indices: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3],
      weights: [1, 0, 0, 0, 0.5, 0.5, 0, 0, 0.1, 0.2, 0.3, 0.4],
    }
    const from = atom.create('malha', { mesh, skin, slerp: true })
    atom.batch([
      { op: 'keyframe', time: 0 },
      { op: 'pose', angles: { hand: [0, 0, 65] } },
      { op: 'keyframe', time: 1 },
    ])
    const other = structuredClone(skin)
    other.bones.forEach((b, i) => (b.name = 'bone' + i))
    const id = atom.create('malha', { mesh, skin: other })
    atom.batch([{ op: 'retarget', id, from }])
    const p = atom.project()
    await atom.load(p)
    atom.seek(0.5)
    const glb = await (await atom.export('glb')).arrayBuffer()
    const data = JSON.parse(
      new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))),
    )
    const channel = data.animations[0].channels.find(
      (c) => data.nodes[c.target.node].name === 'bone2' && c.target.path === 'rotation',
    )
    const sampler = data.animations[0].samplers[channel.sampler]
    return [
      data.skins.length,
      data.skins.every((s) => s.joints.length === 4 && s.inverseBindMatrices != null),
      data.meshes.filter((m) => m.primitives[0].attributes.WEIGHTS_0 != null).length,
      data.images.length,
      p.items[2].pose.bone2[2],
      data.accessors[sampler.output].count > 1,
      atom.project().items[2].mesh.v.join() === mesh.v.join(),
    ]
  })
  console.log('GLB', report)
  assert.deepEqual(report, [2, true, 2, 1, 65, true, true])
  assert.deepEqual(page.errors, [])
  console.log('PASS visual material graph, persistent skin, hierarchy retarget and animated textured GLB')
} finally {
  await browser.close()
}
