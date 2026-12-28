import { strict as assert } from 'node:assert'
import { launch, open } from './head.mjs'
const b = await launch()
let p
try {
  p = await open(b, process.env.ATOM_URL || 'index.html', 1158, 909)
  await p.waitForFunction(() => window.atom)
  const click = (k) =>
    p
      .locator('[data-act="' + k + '"]:visible')
      .first()
      .click()
  const px = (k) =>
    p
      .locator('[data-px="' + k + '"]:visible')
      .first()
      .click()
  await p.evaluate(() => atom.novo('2D'))
  await click('pixels')
  await click('confirm')
  assert.match(await p.locator('#warning').innerText(), /pixels/)
  await p.locator('#pxName').fill('Faísca')
  await p.locator('#pxPreset').selectOption('Fagulha')
  await px('copy')
  let c = await p.locator('#pxCanvas').boundingBox()
  let draw = async (u, v) => p.mouse.click(c.x + c.width * u, c.y + c.height * v)
  await px('mirror')
  await draw(0.19, 0.3)
  await px('ghost')
  await px('undo')
  await px('redo')
  await p.screenshot({ path: 'test-results/pixels.png' })
  await click('confirm')
  await p.waitForFunction(() => atom.projeto().items.length)
  const [v0, v1, w, h] = await p.evaluate(async () => {
    const a = atom.projeto().assets[0],
      im = new Image()
    im.src = a.data
    await im.decode()
    const c = document.createElement('canvas'),
      x = c.getContext('2d')
    x.drawImage(im, 0, 0)
    const pt = (i) => x.getImageData(i, 4, 1, 1).data[3]
    return [pt(19), pt(28), im.width, im.height]
  })
  assert.deepEqual([v0, v1, w, h], [255, 255, 32, 16])
  assert.equal(await p.evaluate(() => atom.projeto().items[0].cols), 2)
  await p.evaluate(() => atom.save())
  await p.reload()
  await p.waitForFunction(() => window.atom)
  await p.locator('details[data-section="shape"]>summary').click()
  await click('pixels:edit')
  await px('copy')
  await click('confirm')
  await p.waitForFunction(() => atom.projeto().items[0].cols === 3)
  assert.equal(await p.evaluate(() => atom.projeto().assets.length), 2)
  await p.evaluate(() => atom.novo('studio'))
  await click('pixels:texture')
  await px('bucket')
  await px('#3a70cb')
  await px('bucket')
  c = await p.locator('#pxCanvas').boundingBox()
  await draw(0.2, 0.4)
  await click('confirm')
  await p.waitForFunction(() => atom.projeto().items[0].tex)
  let glb = await p.evaluate(async () => {
    let blob = await atom.export('glb')
    return blob.size
  })
  assert(glb > 1800)
  assert.deepEqual(p.errors, [])
  console.log('PASS pintura, espelho, histórico, múltiplos quadros, persistência e textura 3D', glb)
} catch (e) {
  await p?.screenshot({ path: 'test-results/pixel-failure.png' }).catch(() => {})
  throw e
} finally {
  await b.close()
}
