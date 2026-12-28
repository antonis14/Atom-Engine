import { launch, open } from './head.mjs'
const b = await launch()
try {
  const p = await open(b, 'index.html', 1659, 909)
  await p.waitForFunction(
    () => window.atom || document.body.innerText.includes('não conseguiu iniciar'),
    null,
    { timeout: 25000 },
  )
  console.log(
    await p.evaluate(() => ({
      msg: document.querySelector('#msg')?.textContent,
      markup: document.body.innerText.slice(0, 220),
      renderer: !!window.atom,
    })),
  )
  async function snap(name, width = 0, height = 909) {
    if (width) await p.setViewportSize({ width, height })
    await p.waitForTimeout(850)
    await p.screenshot({ path: 'test-results/' + name + '.png', timeout: 30000 })
  }
  await p
    .waitForFunction(() => document.querySelectorAll('.asset img').length >= 8, null, { timeout: 20000 })
    .catch(() => {})
  await snap('studio-wide')
  await snap('studio-mid', 1158)
  await snap('studio-short', 1280, 720)
  await p.locator('#play').click()
  await p.waitForFunction(() => window.atom.state().time > 0.3)
  await snap('studio-run')
  await p.locator('#stop').click()
  await p.locator('[data-act="space:codigo"]').click()
  await snap('studio-code')
  await p.locator('[data-act="space:cena"]').click()
  await p.evaluate(() => atom.novo('studio'))
  await p.locator('[data-act="meshEdit"]').first().click()
  await snap('studio-edit')
  await p.evaluate(() => atom.novo('side'))
  await snap('studio-side')
  console.log('errors', p.errors)
} finally {
  await b.close()
}
