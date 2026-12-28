import { id, rand } from './util.js'
import { empty, add, piece } from './project.js'

// An overhead 2D sample. The painted layers are ordinary PNG sprites so that
// they remain editable in the same project, including after a JSON roundtrip.
export function garden() {
  const p = empty('2D', 'Jardim das Lanternas')
  p.sceneName = 'Pátio das Raposas'
  Object.assign(p.settings, {
    goal: 3,
    style: 'superior',
    cam: 'fixa',
    distance: 16.4,
    viewWidth: 19.55,
    camX: 0,
    camY: 0,
    sky: '#173c40',
    horizon: '#214d43',
    speed: 4.8,
    accel: 65,
  })
  const r = rand(8281)
  function group(nome) {
    return add(p, piece('grupo', { nome })).id
  }
  const ground = group('Jardim'),
    maze = group('Cercas vivas'),
    treasures = group('Lanternas'),
    watch = group('Guardiões')
  const create = (type, nome, x, y, w, h, extra = {}) =>
    add(p, piece(type, { nome, pos: [x, y, 0], dim: [w, h, 0.09], ...extra }, '2D'))
  const pick = (colors) => colors[Math.floor(r() * colors.length)]
  function texture(name, w, h, draw) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')
    const rect = (x, y, w, h, color, rad = 0) => {
      g.fillStyle = color
      g.beginPath()
      g.roundRect(x, y, w, h, rad)
      g.fill()
    }
    const oval = (x, y, rx, ry, color, angle = 0) => {
      g.fillStyle = color
      g.beginPath()
      g.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2)
      g.fill()
    }
    draw(g, rect, oval)
    let key = id()
    p.assets.push({ type: 'image', id: key, name: name + '.png', data: c.toDataURL() })
    return key
  }
  function flower(oval, x, y, s, color) {
    for (let i = 0; i < 5; i++) {
      let a = i * Math.PI * 0.4
      oval(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.89, s * 0.7, color, a)
    }
    oval(x, y, s * 0.72, s * 0.72, '#fbbe4c')
  }
  const groundTex = texture('Pátio', 960, 576, (g, rect, oval) => {
    let grass = g.createLinearGradient(0, 0, 0, 576)
    grass.addColorStop(0, '#96bb60')
    grass.addColorStop(0.65, '#7fb461')
    grass.addColorStop(1, '#659650')
    rect(0, 0, 960, 576, grass, 50)
    for (let i = 0; i < 2650; i++) {
      const x = r() * 960,
        y = r() * 576,
        s = 1 + r() * 4
      oval(x, y, s, s * 0.5, pick(['#d0e36e66', '#41945166', '#c9e88070', '#347b5155']))
      if (i % 4 === 0) oval(x + 2, y - 2, s * 0.6, s, '#31744255', -0.8)
    }
    // Worn stone bands follow the playable route between the hedges.
    const path = [
      [156, 438],
      [156, 140],
      [372, 140],
      [372, 438],
      [588, 438],
      [588, 140],
      [804, 140],
      [804, 438],
    ]
    g.lineCap = g.lineJoin = 'round'
    for (const [width, color] of [
      [83, '#7d944a'],
      [75, '#ccaa68'],
      [71, '#e1c076'],
    ]) {
      g.beginPath()
      for (const [x, y] of path) g.lineTo(x, y)
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke()
    }
    for (let j = 1; j < path.length; j++) {
      let [x0, y0] = path[j - 1],
        [x1, y1] = path[j],
        count = Math.round(Math.hypot(x1 - x0, y1 - y0) / 20)
      for (let i = 0; i < count; i++) {
        const x = x0 + ((x1 - x0) * (i + 0.5)) / count,
          y = y0 + ((y1 - y0) * (i + 0.5)) / count
        for (let k = -1; k <= 1; k++) {
          let dx = x + (x0 === x1 ? k * 21 : 0) + r() * 3,
            dy = y + (x0 === x1 ? 0 : k * 21) + r() * 3
          rect(dx - 9, dy - 8, 18, 16, pick(['#e9cd89', '#e5c47d', '#f4d999', '#eacc88']), 5)
          if (r() < 0.5) oval(dx - 5, dy - 4, 3, 1, '#fff6b88f', -0.3)
        }
      }
    }
    for (let x of [90, 220, 308, 445, 512, 652, 735, 871]) {
      for (let i = 0; i < 23; i++) {
        let dx = x + r() * 25 - 12,
          dy = 93 + r() * 392
        if (Math.abs(140 - dy) < 43 || Math.abs(438 - dy) < 43) continue
        const s = 2 + r() * 2
        oval(dx - 3, dy + 3, s * 1.7, s * 0.8, '#3b8751', 0.4)
        oval(dx + 4, dy + 2, s * 1.7, s * 0.8, '#62a54b', -0.6)
        if (r() > 0.32) flower(oval, dx, dy, s, pick(['#ffe6a5', '#fb8773', '#fff4da', '#ffacaa']))
      }
    }
    for (const [x, y] of path) {
      oval(x, y + 4, 30, 29, '#8d704943')
      oval(x, y, 29, 29, '#c79956')
      oval(x, y, 25, 25, '#f5de97')
      oval(x, y, 19, 19, '#e7c17a')
      for (let j = 0; j < 8; j++) {
        let a = (j * Math.PI) / 4
        oval(x + Math.cos(a) * 21, y + Math.sin(a) * 21, 2.5, 2.5, '#fff3c6')
      }
    }
    g.globalCompositeOperation = 'destination-in'
    rect(0, 0, 960, 576, 'white', 50)
  })
  create('sprite', 'Trilha de arenito', 0, 0, 20, 12, {
    parent: ground,
    cor: '#ffffff',
    tex: groundTex,
    layer: -5,
    locked: true,
    fisica: 'visual',
  })
  function hedgeTexture(w, h, index) {
    return texture('Folhagem ' + index, w, h, (g, rect, oval) => {
      rect(3, 6, w - 6, h - 6, '#16413875', 21)
      rect(3, 2, w - 6, h - 7, '#244c35', 20)
      rect(4, 2, w - 8, h - 13, '#347240', 21)
      let n = Math.ceil((w - 8) / 17),
        m = Math.ceil((h - 12) / 17)
      for (let j = m - 1; j >= 0; j--)
        for (let i = 0; i < n; i++) {
          let x = 10 + ((w - 20) * i) / Math.max(1, n - 1) + r() * 3,
            y = 10 + ((h - 26) * j) / Math.max(1, m - 1) + r() * 3
          let s = 7 + r() * 4
          oval(x, y + 3, s, s, '#194c38')
          oval(x, y, s, s, pick(['#296744', '#398549', '#428d49', '#3c924c', '#3b8255']))
          oval(x - s * 0.25, y - 3, s * 0.62, s * 0.46, pick(['#5fa04b', '#6fb947', '#85bd56']), -0.56)
          oval(x + s * 0.4, y + 2, s * 0.45, s * 0.25, '#80b75b', 0.58)
          if (r() < 0.09) flower(oval, x, y, 2.2, pick(['#ffcf62', '#fe8385', '#fff5d0']))
        }
    })
  }
  const horiz = hedgeTexture(912, 54, 'horizontal'),
    vert = hedgeTexture(54, 456, 'vertical'),
    wall = hedgeTexture(54, 316, 'interna')
  for (const [x, y, w, h, key] of [
    [0, 5.26, 19, 1.125, horiz],
    [0, -5.26, 19, 1.125, horiz],
    [-8.99, 0, 1.125, 9.5, vert],
    [8.99, 0, 1.125, 9.5, vert],
    [-4.5, -1.55, 1.125, 6.58, wall],
    [0, 1.55, 1.125, 6.58, wall],
    [4.5, -1.55, 1.125, 6.58, wall],
  ]) {
    create('sprite', 'Cerca viva', x, y, w, h, {
      tex: key,
      parent: maze,
      cor: '#ffffff',
      fisica: 'fixo',
      layer: 0,
    })
  }
  const flame = texture('Lanterna', 64, 80, (g, rect, oval) => {
    rect(23, 0, 18, 21, '#88512c', 7)
    rect(27, 4, 10, 11, '#ffc462', 6)
    rect(30, 46, 4, 29, '#e26e35')
    oval(32, 74, 6, 6, '#fcb740')
    oval(32, 38, 29, 28, '#793738')
    oval(32, 36, 26, 26, '#e64b33')
    oval(32, 35, 20, 25, '#ff7435')
    oval(32, 34, 12, 25, '#ffad45')
    oval(32, 34, 8, 21, '#ffdc70')
    oval(23, 29, 5, 7, '#fff8c5', 0.4)
    for (const y of [8, 58]) {
      rect(15, y, 34, 8, '#753b34', 3)
      rect(16, y, 30, 4, '#ffe178', 2)
    }
  })
  for (let [x, y] of [
    [-6.75, 3.1],
    [-2.25, -3.1],
    [2.25, 3.1],
  ]) {
    create('sprite', 'Lanterna', x, y, 0.81, 0.99, {
      parent: treasures,
      tex: flame,
      cor: '#ffffff',
      fisica: 'sensor',
      acao: 'coletar',
      layer: 2,
      anim: 'flutuar',
      efeito: 'faíscas',
      fxSize: 0.25,
      intensidade: 35,
    })
  }
  create('portal', 'Portão', 6.75, -3.1, 1.85, 1.84, {
    parent: treasures,
    layer: 2,
    fxOffset: [0, -0.89, 0],
    fxSize: 0.64,
  })
  for (const [name, x, y, dy, spd] of [
    ['Canela', -1.38, 1.8, -3.5, 1.35],
    ['Jade', 5.65, -1.25, 3.55, 1.6],
  ]) {
    create('raposa', name, x, y, 1.05, 0.92, {
      parent: watch,
      layer: 3,
      navMode: 'patrulhar',
      navOffset: [0, dy, 0],
      navSpeed: spd,
      acao: 'perigo',
      fisica: 'livre',
      fixRot: true,
    })
  }
  create('personagem', 'Sol', -6.75, -3.1, 0.88, 1.28, { layer: 4, cor: '#5153ac', tag: 'Player' })
  p.script =
    'function start(){hud("Pegue 3 lanternas e evite as raposas!", 3)}\nfunction onCollect(item){sound("coin");if(score>=3)hud("Siga para o portão!",2)}'
  return p
}
