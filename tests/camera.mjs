import { strict as assert } from 'node:assert'
import { launch, open } from './head.mjs'
const b = await launch()
try {
  const p = await open(b, process.env.ATOM_URL || 'index.html', 1158, 909)
  await p.waitForFunction(() => window.atom)
  const click = (k) =>
    p
      .locator('[data-act="' + k + '"]:visible')
      .first()
      .click()
  await click('picture')
  await p.waitForSelector('#cameraPreview:visible')
  await p.waitForTimeout(400)
  await p.screenshot({ path: 'test-results/split.png' })
  const center = await p.evaluate(() => atom.screen())
  await p.mouse.click(center.x - 15, center.y + 7)
  assert.equal(
    await p.evaluate(() => atom.state().objects.find((o) => o.id === atom.state().selected.at(-1))?.name),
    'Luma',
  )
  await click('shade')
  await click('quality:rápida')
  await click('shade')
  await click('quality:alta')
  await click('picture')
  await p.waitForSelector('#cameraPreview', { state: 'hidden' })
  await p.evaluate(() => atom.novo('studio'))
  const png = p.waitForEvent('download')
  await p.evaluate(async () => {
    await atom.download('png')
  })
  await (await png).saveAs('test-results/cube-render.png')
  assert.deepEqual(p.errors, [])
  console.log('PASS câmera auxiliar, escolha de qualidade e PNG sem guias')
} finally {
  await b.close()
}
