import { garden } from './garden.js'
import { piece, empty, add } from './project.js'
import { rand, id } from './util.js'
export function scatter(p, t, x, y, z, dim, options = {}) {
  let d = piece(t, {}, p.mode)
  if (dim) d.dim = dim
  Object.assign(d, { pos: [x, y + d.dim[1] / 2, z] }, options)
  return add(p, d)
}
export function forest(p, x = 0, y = 0, z = 0, n = 12, extent = 6, seed = 571) {
  const r = rand(seed),
    folder = add(p, piece('grupo', { nome: 'Bosque', pos: [x, y, z] }))
  for (let i = 0; i < n; i++) {
    let s = 0.55 + r() * 0.68,
      ang = i * 2.39996,
      f = (Math.sqrt((i + 0.52) / n) * extent) / 2
    scatter(p, 'árvore', Math.cos(ang) * f, 0, Math.sin(ang) * f, [1.65 * s, 3.4 * s, 1.65 * s], {
      parent: folder.id,
      cor: ['#197866', '#478453', '#358461', '#568946'][i % 4],
      rot: [0, r() * 360, 0],
      seed: i,
    })
  }
  return folder
}
export function scene3D() {
  const p = empty('3D', 'Vale dos Cristais')
  p.sceneName = 'Ilha da Aurora'
  Object.assign(p.settings, {
    sky: '#659ece',
    horizon: '#ffedd2',
    initialFrame: { distance: 17.9, width: 24.6, target: [0, 0.29, 0] },
    goal: 3,
    camY: 4,
    distance: 8.7,
    jump: 8.1,
    gravity: 19,
    sun: 2.1,
    ambient: 1.43,
    style: 'livre',
  })
  const group = (nome, locked = false) => add(p, piece('grupo', { nome, locked })).id
  const floor = group('Terreno e trilha', true)
  const flora = group('Vegetação')
  const ruins = group('Santuário')
  const gems = group('Cristais de luz')
  let r = rand()
  function place(parent, t, x, z, d, extra = {}, y = 0) {
    return scatter(p, t, x, y, z, d, { parent, ...extra })
  }
  place(
    floor,
    'ilha',
    0,
    0,
    [13.5, 2.15, 8.6],
    { nome: 'Ilha • gramado', cor: '#8cbc59', locked: true },
    -2.15,
  )
  place(
    floor,
    'ilha',
    2.65,
    -1.97,
    [6.55, 0.98, 4.45],
    { nome: 'Terraço do portal', cor: '#9fc666', locked: true },
    -0.08,
  )
  place(
    floor,
    'cubo',
    0.75,
    0.47,
    [2.35, 0.43, 1.05],
    { nome: 'Degrau de granito', bevel: 0.09, cor: '#8a8577' },
    0,
  )
  for (let i = 0; i < 11; i++) {
    place(
      floor,
      'cubo',
      -4.1 + i * 0.53,
      1.12 + Math.sin(i * 0.39) * 0.52,
      [0.48 + r() * 0.22, 0.09, 0.67 + r() * 0.18],
      {
        nome: 'Laje',
        rot: [0, r() * 30 - 15, 0],
        bevel: 0.13,
        cor: i % 2 ? '#dfbd86' : '#dbca98',
        fisica: 'visual',
      },
      -0.048,
    )
  }
  for (let [i, [x, z, s, h = 0]] of [
    [-5.5, -2.25, 1.1],
    [-4.55, -2.99, 1.23],
    [-3.6, -2.55, 0.73],
    [-5.63, -0.48, 0.91],
    [-1.85, -3.35, 0.95],
    [-0.72, -2.93, 1.22],
    [0.16, -3.42, 0.79, 0.9],
    [1.3, -3.36, 0.9, 0.9],
    [4.78, -3.3, 0.82, 0.9],
    [5.85, -2.61, 1.06],
    [5.5, 1.67, 1.14],
    [5.99, 0.4, 0.65],
    [4.77, 2.88, 0.69],
    [-5.16, 2.8, 0.78],
    [-4.1, 3.36, 0.52],
  ].entries()) {
    place(
      flora,
      'árvore',
      x,
      z,
      [1.77 * s, 3.62 * s, 1.77 * s],
      { cor: ['#318062', '#236f68', '#51954d'][i % 3], seed: i + 3, rot: [0, 67 * i, 0] },
      h,
    )
  }
  for (let i = 0; i < 32; i++) {
    const x = r() * 10.9 - 5.45,
      z = i < 19 ? 2.5 + r() * 1.23 : -2.9 + r() * 1.6
    if ((x > -0.65 && z < 0) || (Math.abs(x + 2.35) < 1 && z < 0)) continue
    let s = 0.25 + r() * 0.5
    place(flora, i % 4 === 0 ? 'pedra' : i % 5 === 0 ? 'cogumelo' : 'flor', x, z, [s * 1.34, s * 0.87, s], {
      cor: i % 4 === 0 ? '#87939b' : i % 5 === 0 ? '#c94d30' : i % 2 ? '#faf1d6' : '#ffb846',
      fisica: 'visual',
      seed: i + 1,
      rot: [0, 130 * i, 0],
    })
  }
  place(
    ruins,
    'portal',
    3.17,
    -1.97,
    [2.55, 2.95, 0.8],
    { nome: 'Portão solar', cor: '#5ee6ff', fxSize: 0.81 },
    0.9,
  )
  for (let x of [1.33, 5.03]) {
    place(
      ruins,
      'poste',
      x,
      -1,
      [0.52, 1.85, 0.52],
      { nome: 'Tocha', efeito: 'fogo', fxSize: 0.44, fxOffset: [0, -0.05, 0], intensidade: 66 },
      0.9,
    )
    place(ruins, 'pedra', x - 0.33, -0.37, [0.8, 0.53, 0.55], { seed: Math.round(10 * x) }, 0.9)
  }
  place(ruins, 'baú', -3.98, -0.74, [1.28, 0.86, 0.86], { rot: [0, 28, 0] })
  place(ruins, 'fogueira', -2.24, -1.3, [1.15, 0.45, 1.15], {
    fisica: 'visual',
    intensidade: 132,
    fxSize: 0.95,
  })
  for (let [i, [x, y, z]] of [
    [-1.55, 0.69, 1.6],
    [0.86, 1.08, 0.55],
    [2.2, 1.68, -0.73],
  ].entries()) {
    place(
      gems,
      'cristal',
      x,
      z,
      [0.5, 0.86, 0.5],
      {
        nome: 'Cristal ' + (i + 1),
        acao: 'coletar',
        fisica: 'sensor',
        anim: 'flutuar',
        cor: '#6af8fc',
        efeito: 'magia',
        fxSize: 0.42,
        fxOffset: [0, -0.43, 0],
        intensidade: 22,
        glow: 0.68,
      },
      y,
    )
  }
  add(
    p,
    piece('personagem', {
      nome: 'Luma',
      pos: [-3.33, 0.89, 1.58],
      rot: [0, 24, 0],
      tag: 'Player',
      cor: '#f28439',
    }),
  )
  p.script =
    '// O portal abre quando todos os cristais são coletados.\nfunction start() {\n  hud("Colete os 3 cristais e entre no portal", 4)\n}\n\nfunction onCollect(item) {\n  sound("coin")\n  if (score >= 3) hud("Portal aberto!", 3)\n}'
  return p
}
export function scene2D() {
  const p = empty('2D', 'Caminho das Nuvens')
  p.sceneName = 'Vale do Vento'
  Object.assign(p.settings, {
    goal: 4,
    style: 'lateral',
    distance: 10.5,
    camY: 1.1,
    sky: '#419de0',
    horizon: '#fef2d0',
    gravity: 20,
    jump: 8.6,
  })
  const back = add(p, piece('grupo', { nome: 'Paisagem', locked: true })).id
  for (let i = 0; i < 10; i++) {
    scatter(p, 'montanha', i * 3.5 - 14, -2, -1, [7, 4 + (i % 3), 0.05], {
      cor: i % 2 ? '#6897aa' : '#6998b7',
      layer: -6 - i,
      parent: back,
      fisica: 'visual',
      locked: true,
    })
    scatter(p, 'nuvem', i * 4 - 16, 4.25 + Math.sin(i * 5) * 1.25, -0.5, [2.7, 1.1, 0.05], {
      parent: back,
      layer: -2,
      locked: true,
    })
  }
  for (let [x, y, w] of [
    [-5, 0, 8],
    [2, 0.85, 4],
    [6.3, 1.75, 3.45],
    [11, 2, 4],
  ]) {
    scatter(p, 'plataforma', x, y - 1, 0, [w, 1, 0.35], { cor: '#8acb68' })
    scatter(p, 'árvore', x - w * 0.34, y, 0, [1.4, 2.7, 0.25], { layer: -1, fisica: 'visual' })
    scatter(p, 'moeda', x + 0.29, y + 1.18, 0.03, [0.74, 0.74, 0.1], { layer: 3 })
    scatter(p, 'flor', x - 0.66, y, 0.03, [0.53, 0.42, 0.05], { layer: 1, fisica: 'visual' })
  }
  scatter(p, 'portal', 12, 2, 0, [1.65, 2.15, 0.2], { fxOffset: [0, -1.05, 0] })
  scatter(p, 'personagem', -7, 0.05, 0.03, [0.87, 1.55, 0.27], { nome: 'Pipa', layer: 4 })
  p.script =
    'function start(){ hud("Pegue as moedas. Espaço para pular!", 3) }\nfunction onCollect(item){ sound("coin") }'
  return p
}
export function workshop() {
  const p = empty('Modelo', 'Oficina 3D')
  p.sceneName = 'Estúdio'
  Object.assign(p.settings, { sky: '#515861', horizon: '#868c95', showHUD: false })
  add(
    p,
    piece('cubo', {
      nome: 'Cubo',
      pos: [0, 1, 0],
      dim: [2, 2, 2],
      cor: '#b0b6bf',
      bevel: 0,
      fisica: 'visual',
    }),
  )
  return p
}
export function buildScene(name) {
  if (name === 'island') return scene3D()
  if (name === 'side') return scene2D()
  if (name === 'maze') return garden()
  if (name === 'studio') return workshop()
  if (name === 'fox') {
    const p = workshop()
    p.title = 'Estudo de raposa'
    p.items = [piece('raposa', { pos: [0, 1, 0], dim: [2, 2, 2.35] })]
    return p
  }
  return empty(name, name === 'Modelo' ? 'Modelo sem título' : 'Jogo ' + name)
}
