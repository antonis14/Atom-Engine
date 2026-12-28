import { strict as assert } from 'node:assert'
import { launch, open, localFile } from './head.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { unzipSync } from 'fflate'
const b = await launch(),
  passed = []
let p
try {
  p = await open(b, process.env.ATOM_URL || 'index.html', 1158, 909)
  p.setDefaultTimeout(18000)
  const ev = (fn, arg) => p.evaluate(fn, arg)
  const click = (act) =>
    p
      .locator('[data-act="' + act + '"]:visible')
      .first()
      .click()
  const ask = async (text) => {
    await p.locator('#cmd').fill(text)
    await p.locator('#cmd').press('Enter')
    await p.waitForTimeout(90)
  }
  const state = () => ev(() => atom.state())
  const project = () => ev(() => atom.projeto())
  const item = () => ev(() => atom.projeto().items.find((o) => o.id === atom.state().selected.at(-1)))
  const newP = async (mode) => {
    await ev((t) => atom.novo(t), mode)
    await p.waitForTimeout(150)
  }
  const mark = (t) => {
    passed.push(t)
    console.log('PASS', t)
  }
  const drag = async (x, y, x2, y2) => {
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x2, y2, { steps: 7 })
    await p.mouse.up()
    await p.waitForTimeout(160)
  }
  const safe = async (script, args) => ev(script, args)
  await p.waitForFunction(() => window.atom, null, { timeout: 35000 })
  assert.equal((await project()).sceneName, 'Ilha da Aurora')
  await p.waitForTimeout(500)
  await p.locator('[data-act="new"]').first().click()
  await click('newMode:3D')
  await p.locator('#renameValue').fill('Banco de ensaio')
  await click('confirm')
  await p.waitForFunction(() => atom.projeto().title === 'Banco de ensaio')
  mark('Novo projeto pela interface')
  await ev(() => atom.create('emissor', { efeito: 'fogo' }))
  assert.equal((await item()).tipo, 'emissor')
  assert.equal((await item()).efeito, 'fogo')
  await p.screenshot({ path: 'test-results/flame-empty.png' })
  await ev(() => atom.edit(atom.state().selected[0], { efeito: 'nenhum' }))
  assert.equal((await item()).efeito, 'nenhum')
  await click('undo')
  assert.equal((await item()).efeito, 'fogo')
  await click('redo')
  assert.equal((await item()).efeito, 'nenhum')
  mark('Fogo em cena vazia, remoção, desfazer e refazer')
  await newP('3D')
  await ask('cubo azul')
  assert.equal((await item()).cor, '#408ef4')
  await ev(() => atom.edit(atom.state().selected[0], { efeito: 'fogo' }))
  assert.equal((await item()).efeito, 'fogo')
  await ask('fogo')
  assert.equal((await project()).items.length, 1)
  await click('focus')
  await p.waitForTimeout(250)
  await p.screenshot({ path: 'test-results/flame-cube.png' })
  mark('Fogo na seleção sem criar cubos repetidos')
  let r = await p.locator('#cv').boundingBox()
  let cx = r.x + r.width / 2,
    cy = r.y + r.height / 2
  let before = await item()
  const center = await ev(() => atom.screen())
  cx = center.x
  cy = center.y
  await drag(cx - 56, cy + 14, cx + 19, cy + 57)
  let after = await item()
  console.log('direct', before.pos, after.pos)
  assert.notDeepEqual(before.pos, after.pos)
  assert(Math.abs(after.pos[0] - before.pos[0]) > 0.04)
  assert(Math.abs(after.pos[2] - before.pos[2]) > 0.04)
  await click('undo')
  assert.deepEqual((await item()).pos, before.pos)
  await click('focus')
  await p.waitForTimeout(220)
  await drag(cx, cy - 45, cx, cy - 115)
  after = await item()
  console.log('gizmo', after.pos)
  assert(after.pos[1] > before.pos[1])
  mark('Arraste direto 3D e alça Y')
  await p.locator('[data-prop="pos"][data-idx="0"]').fill('3.25')
  await p.locator('[data-prop="pos"][data-idx="0"]').press('Enter')
  await p.keyboard.press('Tab')
  assert.equal((await item()).pos[0], 3.25)
  await ask('pirâmide; esfera vermelha; triângulo; triângulo com base')
  assert.deepEqual(
    (await project()).items.map((o) => o.tipo),
    ['cubo', 'pirâmide', 'esfera', 'triângulo', 'prisma'],
  )
  mark('Inspetor e sólidos distintos')
  let linked = await ev(() =>
    atom.batch([
      { op: 'add', tipo: 'cubo', props: { nome: 'Caixa', pos: [0, 1, 0] } },
      { op: 'set', props: { cor: '#aa4400' } },
    ]),
  )
  assert.equal(linked.created.length, 1)
  let invalid = await ev(() => {
    let old = atom.projeto().items.length
    try {
      atom.batch([
        { op: 'add', tipo: 'mesa' },
        { op: 'add', tipo: 'cubo', props: { dim: [0, 0, 0] } },
      ])
    } catch {
      return old === atom.projeto().items.length
    }
  })
  assert.equal(invalid, true)
  mark('API em lote, rollback e validação')
  await newP('studio')
  await click('meshEdit')
  await p.waitForTimeout(300)
  r = await p.locator('#cv').boundingBox()
  cx = r.x + r.width / 2
  cy = r.y + r.height / 2
  await p.mouse.click(cx - 53, cy + 30)
  const tris = async () => ev(() => atom.projeto().items[0].mesh?.f.length)
  console.log('face', await p.locator('#viewLabel').innerText())
  const t0 = await tris()
  await click('mod:extrudar')
  assert((await tris()) > t0)
  await click('mod:inserir')
  assert((await tris()) > t0 + 24)
  await click('modMenu')
  await click('mod:subdividir')
  const t1 = await tris()
  assert(t1 > 100)
  await click('uv')
  await click('map')
  await click('uvTurn')
  let uv = await item()
  assert.equal(uv.mesh.uv.length, (uv.mesh.v.length * 2) / 3)
  await p.screenshot({ path: 'test-results/uv.png' })
  await click('uv')
  await p.locator('#meshMode').selectOption('esculpir')
  await p.waitForTimeout(250)
  const vertices = await ev(() => JSON.stringify(atom.projeto().items[0].mesh.v))
  await drag(cx - 46, cy + 23, cx + 58, cy + 21)
  assert.notEqual(vertices === (await ev(() => JSON.stringify(atom.projeto().items[0].mesh.v))), true)
  mark('Modelagem • extrusão, contorno, subdivisão, projeção UV e pincel')
  await newP('2D')
  await ev(() => atom.create('retângulo', { cor: '#42b883' }))
  assert.equal((await item()).tipo, 'retângulo')
  await click('focus')
  await p.waitForTimeout(210)
  r = await p.locator('#cv').boundingBox()
  cx = r.x + r.width / 2
  cy = r.y + r.height / 2
  await drag(cx - 45, cy + 40, cx + 52, cy + 102)
  after = await item()
  assert(after.pos[0] > 0.05 && after.pos[1] < 0.5)
  assert.equal(after.pos[2], 0)
  await click('tab:tiles')
  await click('tile:moeda')
  await drag(cx - 160, cy - 32, cx + 135, cy - 32)
  assert((await project()).items.some((t) => t.tile))
  await click('tool:erase')
  await drag(cx - 160, cy - 32, cx + 135, cy - 32)
  assert(!(await project()).items.some((t) => t.tile))
  mark('Mapa de blocos, borracha e arraste em 2D')
  await newP('studio')
  await click('space:animar')
  await click('addKey')
  await p.locator('#tlFrame').fill('30')
  await p.locator('#tlFrame').press('Tab')
  await click('poseKey')
  await p.locator('[data-prop="pos"][data-idx="0"]').fill('4')
  await p.keyboard.press('Tab')
  await click('addKey')
  assert.equal((await item()).keys.length, 2)
  await p.locator('#tlFrame').fill('15')
  await p.locator('#tlFrame').press('Tab')
  await p.waitForTimeout(230)
  assert(Math.abs((await state()).objects[0].position[0] - 2) < 0.02)
  await click('space:cena')
  mark('Linha do tempo e interpolação')
  await newP('side')
  await click('space:codigo')
  await p.locator('.cm-content').click()
  await p.keyboard.press('Control+a')
  await p.keyboard.insertText(
    'function start(){addScore(6); log("script ativo")}\\nfunction update(dt){ if (hit("f")) addScore(1) }'.replace(
      '\\n',
      '\n',
    ),
  )
  await click('applyCode')
  await p.waitForFunction(() => atom.projeto().script.includes('script ativo'))
  await click('play')
  await p.waitForFunction(() => atom.state().time > 0.15)
  assert.equal((await state()).score, 6)
  await p.keyboard.press('f')
  await p.waitForFunction(() => atom.state().score === 7)
  await click('pause')
  const time = (await state()).time
  await p.waitForTimeout(200)
  assert.equal((await state()).time, time)
  await click('step')
  assert((await state()).time > time)
  await click('stop')
  assert(!(await state()).running)
  mark('Programação JS, teclado, Play, pausa, passo e parada')
  let safeRun = await ev(async () => {
    try {
      await atom.script('while(true){}')
      return false
    } catch (e) {
      return e.message
    }
  })
  console.log('timeout', safeRun)
  assert(safeRun)
  mark('Interrupção de script infinito')
  await newP('island')
  let old = await project()
  await click('play')
  await p.waitForFunction(() => atom.state().time > 0.3)
  await p.keyboard.down('d')
  await p.waitForTimeout(550)
  await p.keyboard.up('d')
  await p.keyboard.press('Space')
  await p.waitForTimeout(150)
  const changed = await state(),
    hero = changed.objects.find((o) => o.name === 'Luma')
  console.log('Luma', hero.position)
  assert(hero.position[0] > -3.33)
  await click('stop')
  assert.deepEqual(await project(), old)
  mark('Movimento 3D e restauração íntegra')
  await newP('studio')
  await ev(() => atom.edit(atom.state().selected[0], { efeito: 'fogo' }))
  await ev(() => atom.save())
  await p.reload()
  await p.waitForFunction(() => window.atom)
  assert.equal((await item()).efeito, 'fogo')
  mark('Persistência em recarga')
  await click('export')
  const download = p.waitForEvent('download')
  await click('deliver:glb')
  const glb = await download
  await glb.saveAs('test-results/export-test.glb')
  assert.equal(fs.readFileSync('test-results/export-test.glb').toString('ascii', 0, 4), 'glTF')
  await p.locator('#importFile').setInputFiles('test-results/export-test.glb')
  await p.waitForFunction(() => atom.projeto().items.at(-1).tipo === 'modelo')
  mark('Download e reimportação GLB')
  for (let type of ['obj', 'stl', 'json', 'png']) {
    const m = await ev(async (t) => (await atom.export(t)).size, type)
    console.log(type, m)
    assert(m > 20)
  }
  mark('OBJ, STL, JSON e imagem')
  await newP('island')
  for (let type of ['html', 'zip', 'exe']) {
    const d = p.waitForEvent('download', { timeout: 65000 })
    await ev(async (t) => {
      await atom.download(t)
    }, type)
    await (await d).saveAs('test-results/runtime.' + type)
  }
  const web = fs.readFileSync('test-results/runtime.html'),
    zip = unzipSync(fs.readFileSync('test-results/runtime.zip')),
    exe = fs.readFileSync('test-results/runtime.exe')
  assert(Buffer.from(zip['index.html']).equals(web))
  assert.equal(exe.toString('ascii', 0, 2), 'MZ')
  const sz = exe.readUInt32LE(exe.length - 4)
  assert.equal(sz, web.length)
  assert.equal(exe.toString('ascii', exe.length - 12, exe.length - 4), 'ATOMHTML')
  assert(web.equals(exe.subarray(exe.length - 12 - sz, exe.length - 12)))
  const app = await open(b, 'test-results/runtime.html', 950, 680)
  await app.waitForFunction(() => document.getElementById('gameHUD')?.textContent.includes('3'))
  await app.screenshot({ path: 'test-results/runtime.png' })
  await app.locator('[data-act="pause"]:visible').first().click()
  await app.waitForFunction(() => document.getElementById('gameHUD').textContent.includes('Pausa'))
  assert.deepEqual(app.errors, [])
  mark('HTML em execução, ZIP e conteúdo do executável')
  assert.deepEqual(p.errors, [])
  console.log('OK', passed.length)
} catch (e) {
  await p?.screenshot({ path: 'test-results/failure.png' }).catch(() => {})
  console.error('After', passed.length, e.stack?.slice(0, 1100))
  console.error(
    await p
      ?.evaluate(() => [
        document.querySelector('#msg')?.textContent,
        document.querySelector('#warning')?.textContent,
        document.querySelector('#viewLabel')?.textContent,
      ])
      .catch(() => []),
  )
  process.exitCode = 1
} finally {
  fs.writeFileSync('test-results/passed.json', JSON.stringify(passed, null, 2))
  await b.close()
}
