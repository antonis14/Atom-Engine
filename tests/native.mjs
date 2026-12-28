import { strict as assert } from 'node:assert'
import { launch, open } from './head.mjs'
import { readFileSync } from 'node:fs'
const b = await launch()
let p
try {
  p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 400))
  })
  const { startServer } = await import('../server.mjs')
  const server = startServer()
  await new Promise((ok) => server.once('listening', ok))
  server.unref()
  b.once('disconnected', () => server.close())
  await p.goto('http://127.0.0.1:' + server.address().port + '/')
  await p.waitForFunction(() => window.atom)
  await p.evaluate(() => atom.novo('side'))
  const click = async (k) =>
    p
      .locator('[data-act="' + k + '"]:visible')
      .first()
      .click()
  await click('space:codigo')
  await click('cppEdit')
  const cm = p.locator('.cm-content')
  await cm.click()
  const source = [
    'int n=0;',
    'void start() { addScore(5); log("Código C++ válido!"); }',
    'void update(float dt){',
    '  if (++n==4) addScore(2);',
    '  if (hit("F") && player!=none){',
    '    effect(player, "fogo");',
    '    addScore(4);',
    '    impulse(player, 0, 8);',
    '  }',
    '}',
  ].join('\n')
  await p.keyboard.insertText(source)
  await click('applyCode')
  await p.waitForFunction(
    () => atom.projeto().cpp || document.querySelector('#codeStatus').classList.contains('error'),
    null,
    { timeout: 95000 },
  )
  const info = await p.locator('#codeStatus').innerText()
  console.log('CPP', info)
  assert.equal(await p.evaluate(() => !!atom.projeto().cpp), true)
  await p.screenshot({ path: 'test-results/cpp.png' })
  await click('play')
  await p.waitForFunction(() => atom.state().time > 0.11 || atom.logs().at(-1)?.type === 'error')
  console.log(await p.evaluate(() => atom.logs().slice(-3)))
  assert.equal(await p.evaluate(() => atom.state().score), 7)
  await p.keyboard.press('f')
  await p.waitForFunction(() => atom.state().score === 11)
  assert.equal(await p.evaluate(() => atom.state().objects.find((o) => o.name === 'Pipa').effect), 'fogo')
  await click('stop')
  assert.equal(await p.evaluate(() => atom.projeto().items.find((o) => o.nome === 'Pipa').efeito), 'nenhum')
  console.log('PASS compilação C++20, contador persistente, teclado, pontuação e efeito na partida')
  const html = p.waitForEvent('download')
  await p.evaluate(async () => {
    await atom.download('html')
  })
  await (await html).saveAs('test-results/native-game.html')
  const game = await open(b, 'test-results/native-game.html', 920, 690)
  await game.waitForFunction(() => document.querySelector('#gameHUD')?.textContent.startsWith('7 / 4'))
  await game.keyboard.press('f')
  await game.waitForFunction(() => document.querySelector('#gameHUD')?.textContent.startsWith('11 / 4'))
  assert.deepEqual(game.errors, [])
  await game.close()
  console.log('PASS jogo C++ autossuficiente')
  const err = await p.evaluate(async () => {
    try {
      await atom.cpp('void update(float dt){ erro(); }')
    } catch (e) {
      return e.message
    }
  })
  console.log('erro proposital', err?.slice(0, 220))
  assert.match(err, /Cena.cpp:1/)
  assert.equal(await p.evaluate(() => atom.projeto().cpp.source), source)
  await p.evaluate(() => atom.cpp('void update(float dt){volatile int n=0;while(true){n=n+1;}}'))
  await p.evaluate(() => atom.play())
  await p.waitForFunction(() => atom.state().paused)
  assert.match(await p.evaluate(() => atom.logs().at(-1).text), /Tempo de execução/)
  await p.evaluate(() => atom.stop())
  assert.deepEqual(errors, [])
  console.log('PASS diagnóstico de C++ e interrupção de laço infinito')
} catch (e) {
  if (p)
    console.log(
      await p
        .evaluate(() => [document.querySelector('#codeStatus')?.textContent, window.atom?.logs().slice(-2)])
        .catch(() => null),
    )
  throw e
} finally {
  await b.close()
}
