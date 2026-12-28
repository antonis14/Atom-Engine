import { bakeMaterial } from './material-graph.js'
import { clone, id, normalize, clamp, arr3, colorTest, fail, unique } from './util.js'

export const VERSION = 4
export const shapes = {
  cubo: 'Cubo',
  esfera: 'Esfera',
  triângulo: 'Triângulo',
  prisma: 'Prisma triangular',
  pirâmide: 'Pirâmide',
  cilindro: 'Cilindro',
  cone: 'Cone',
  anel: 'Toro',
  plano: 'Plano',
  cápsula: 'Cápsula',
  icosfera: 'Icosfera',
  estrela: 'Estrela',
  hexágono: 'Hexágono',
  rosca: 'Nó toroidal',
  terreno: 'Terreno',
  vaso: 'Vaso',
  engrenagem: 'Engrenagem',
  personagem: 'Explorador',
  raposa: 'Raposa',
  robô: 'Robô',
  árvore: 'Pinheiro',
  pedra: 'Rocha',
  casa: 'Casa',
  castelo: 'Castelo',
  baú: 'Baú',
  ponte: 'Ponte',
  fogueira: 'Fogueira',
  poste: 'Lanterna',
  espada: 'Espada',
  flor: 'Flores',
  cogumelo: 'Cogumelo',
  ilha: 'Ilha',
  cristal: 'Cristal',
  moeda: 'Moeda',
  portal: 'Portal',
  mesa: 'Mesa',
  cadeira: 'Cadeira',
  barril: 'Barril',
  nuvem: 'Nuvem',
  água: 'Água',
  montanha: 'Montanha',
  foguete: 'Foguete',
  caneca: 'Caneca',
  retângulo: 'Retângulo',
  círculo: 'Círculo',
  losango: 'Losango',
  coração: 'Coração',
  plataforma: 'Plataforma',
  sprite: 'Sprite',
  texto: 'Texto',
  emissor: 'Emissor',
  câmera: 'Câmera',
  luz: 'Luz',
  grupo: 'Grupo',
  malha: 'Malha',
  modelo: 'Modelo externo',
}
export const primitives = Object.keys(shapes).slice(0, 17)
export const artTypes = Object.keys(shapes).slice(17, Object.keys(shapes).indexOf('retângulo'))
export const flatTypes = [
  'retângulo',
  'círculo',
  'triângulo',
  'losango',
  'estrela',
  'hexágono',
  'coração',
  'plataforma',
  'personagem',
  'moeda',
  'árvore',
  'nuvem',
  'cogumelo',
  'raposa',
  'casa',
  'cristal',
  'portal',
  'montanha',
  'fogueira',
  'texto',
]
export const lightTypes = ['grupo', 'câmera', 'luz', 'emissor']
export const effects = [
  'nenhum',
  'fogo',
  'faíscas',
  'neve',
  'magia',
  'fumaça',
  'chuva',
  'explosão',
  'poeira',
  'bolhas',
  'vagalumes',
  'confete',
  'raio',
]
export const animations = [
  'parado',
  'girar',
  'flutuar',
  'andar',
  'correr',
  'pular',
  'respirar',
  'acenar',
  'pulsar',
  'balançar',
]
export const rigParts = ['Cabeça', 'Torso', 'Braço E', 'Braço D', 'Perna E', 'Perna D', 'Cauda']
export function jointsOf(o) {
  return o?.skin?.bones.map((b) => b.name) ?? rigOf(o?.tipo)
}
function validateSkin(o) {
  const { bones, indices, weights } = o.skin
  if (o.tipo !== 'malha' || !o.mesh || !Array.isArray(bones) || !bones.length || bones.length > 128)
    fail('Vincule de 1 a 128 ossos a uma malha.')
  const names = new Set()
  for (const [i, b] of bones.entries()) {
    if (
      typeof b?.name !== 'string' ||
      !/^[-\p{L}\d_ ]{1,60}$/u.test(b.name) ||
      !b.name.trim() ||
      names.has(b.name) ||
      Object.hasOwn(Object.prototype, b.name) ||
      !arr3(b.pos) ||
      !Number.isInteger(b.parent) ||
      b.parent < -1 ||
      b.parent >= i
    )
      fail('Nome, posição ou hierarquia de ossos inválidos.')
    names.add(b.name)
  }
  if (
    !Array.isArray(indices) ||
    !Array.isArray(weights) ||
    indices.length !== (4 * o.mesh.v.length) / 3 ||
    weights.length !== indices.length ||
    !indices.every((x) => Number.isInteger(x) && x >= 0 && x < bones.length) ||
    !weights.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
  )
    fail('Use quatro índices e quatro pesos por vértice.')
  for (let i = 0; i < weights.length; i += 4)
    if (weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3] < 1e-6) fail('Vértice sem peso.')
}
export function rigOf(tipo) {
  return ['personagem', 'robô'].includes(tipo) ? rigParts.slice(0, -1) : tipo === 'raposa' ? rigParts : []
}
export const bodies = ['fixo', 'livre', 'jogador', 'cinemático', 'sensor', 'visual']
export const behaviors = ['nenhum', 'seguir', 'perseguir', 'patrulhar', 'vigiar', 'fugir']
export const events = ['nenhuma', 'coletar', 'perigo', 'impulso', 'vitória', 'checkpoint', 'próxima cena']
export const mats = [
  'liso',
  'madeira',
  'pedra',
  'xadrez',
  'metal',
  'grama',
  'listras',
  'mármore',
  'tijolos',
  'areia',
  'neon',
  'vidro',
]
export const aliases = {
  quadrado: 'cubo',
  caixa: 'cubo',
  bola: 'esfera',
  toro: 'anel',
  pinheiro: 'árvore',
  triangulo: 'triângulo',
  piramide: 'pirâmide',
  bloco: 'cubo',
  cilindro: 'cilindro',
  disco: 'círculo',
  jogador: 'personagem',
  fogo: 'emissor',
  monte: 'montanha',
  plataforma: 'plataforma',
}
export const defaults = {
  rosca: [1.5, 1.5, 0.8, '#e7ac43'],
  hexágono: [1.2, 1.4, 0.15, '#619ac7'],
  círculo: [1, 1, 0.08, '#83a7d5'],
  losango: [1, 1.3, 0.05, '#e19843'],
  emissor: [1, 1, 1, '#ff8844'],
  câmera: [1, 1, 1, '#94a7bd'],
  grupo: [1, 1, 1, '#83a7d5'],
  malha: [1, 1, 1, '#ffffff'],
  modelo: [1, 1, 1, '#ffffff'],
  icosfera: [1, 1, 1, '#83a7d5'],
  cubo: [1, 1, 1, '#a9b9ca'],
  esfera: [1, 1, 1, '#e78054'],
  triângulo: [1.6, 1.386, 0.05, '#ec9251'],
  prisma: [1.6, 1.386, 0.8, '#67b0d1'],
  pirâmide: [1.5, 1.3, 1.5, '#e7b870'],
  plano: [3, 0.05, 3, '#909baa'],
  cilindro: [1, 1.4, 1, '#598ebb'],
  cone: [1, 1.5, 1, '#eba653'],
  anel: [1.3, 1.3, 0.35, '#e9ac4a'],
  cápsula: [0.9, 1.8, 0.9, '#5eafbb'],
  terreno: [12, 2, 12, '#87b85a'],
  vaso: [1, 1.5, 1, '#ad654c'],
  engrenagem: [1.4, 1.4, 0.3, '#718da4'],
  personagem: [0.98, 1.72, 0.84, '#e06f33'],
  robô: [1.1, 1.5, 0.88, '#559ed5'],
  árvore: [1.85, 3.4, 1.85, '#388868'],
  flor: [0.65, 0.45, 0.52, '#fff1b5'],
  cogumelo: [0.65, 0.73, 0.65, '#d7573c'],
  casa: [3.8, 3.6, 3.1, '#bd5441'],
  castelo: [5, 5, 5, '#a7acb8'],
  ilha: [6, 1.5, 5, '#7bb74f'],
  moeda: [0.65, 0.65, 0.15, '#ffbc29'],
  fogueira: [1.15, 0.46, 1.15, '#92573b'],
  cristal: [0.65, 1.1, 0.65, '#33dccc'],
  portal: [2.5, 3, 1, '#56dded'],
  pedra: [1.4, 0.96, 1.3, '#8e949e'],
  água: [8, 0.12, 6, '#39aac6'],
  ponte: [4, 0.9, 1.8, '#b47c46'],
  poste: [0.7, 2.5, 0.7, '#d19849'],
  espada: [0.8, 2, 0.22, '#b5d8eb'],
  baú: [1.5, 1, 1, '#af6132'],
  mesa: [2, 1, 1.25, '#b57a4d'],
  cadeira: [0.86, 1.6, 0.86, '#965d3d'],
  raposa: [1.35, 1.35, 1.75, '#df632f'],
  nuvem: [3, 1, 1.25, '#fff6ed'],
  montanha: [7, 5, 6, '#7d95af'],
  foguete: [1.5, 3, 1.5, '#d95139'],
  caneca: [1.4, 1.25, 1, '#488993'],
  plataforma: [4, 1, 0.28, '#82b858'],
  estrela: [1, 1, 0.25, '#ffc533'],
  coração: [1, 1, 0.22, '#ff4866'],
  texto: [3, 1, 0.03, '#ffffff'],
  luz: [1, 1, 1, '#ffe4bd'],
  sprite: [1, 1, 0.05, '#ffffff'],
}
export const kind = (t) =>
  Object.hasOwn(shapes, t)
    ? t
    : (Object.hasOwn(aliases, normalize(t)) && aliases[normalize(t)]) ||
      Object.keys(shapes).find((k) => normalize(k) === normalize(t))
export function piece(t, props = {}, mode = '3D') {
  let tipo = kind(t)
  if (!tipo) fail('Forma desconhecida: ' + t)
  if (mode === '2D') tipo = { cubo: 'retângulo', esfera: 'círculo', plano: 'retângulo' }[tipo] || tipo
  const [x, y, z, cor] = defaults[tipo] || [1, 1, 1, '#83a7d5']
  const visual = lightTypes.includes(tipo) || ['nuvem', 'água', 'texto', 'flor', 'sprite'].includes(tipo)
  let o = {
    id: id(),
    tipo,
    nome: shapes[tipo],
    parent: '',
    visible: true,
    locked: false,
    cor,
    pos: [0, y / 2, 0],
    dim: [x, y, mode === '2D' ? 0.1 : z],
    rot: [0, 0, 0],
    forma: [1, 0, 0],
    bevel: 0,
    smooth: ['esfera', 'cápsula', 'cilindro', 'cone', 'anel', 'rosca', 'vaso'].includes(tipo),
    segments: 32,
    mat: 'liso',
    metal: 0,
    rough: 0.68,
    alpha: 1,
    glow: 0,
    tex: '',
    tiling: 1,
    layer: 0,
    shadow: true,
    fisica: visual ? 'visual' : tipo === 'personagem' ? 'jogador' : 'fixo',
    collider: 'auto',
    massa: 1,
    atrito: 0.55,
    quique: 0.05,
    damping: 0.12,
    gravity: 1,
    fixRot: false,
    navMode: 'nenhum',
    navSpeed: 2.2,
    navRange: 12,
    navTarget: '',
    navStop: 1.55,
    navOffset: [3, 0, 0],
    navPath: [],
    acao: 'nenhuma',
    valor: 1,
    anim: 'parado',
    rate: 1,
    pose: {},
    keys: [],
    easing: 1,
    slerp: false,
    loop: true,
    efeito: 'nenhum',
    intensidade: 90,
    fxSize: 1,
    fxSpeed: 1,
    fxWidth: 1,
    fxColor: '',
    fxOffset: [0, 0, 0],
    fxLife: 1,
    fxWind: [0, 0, 0],
    fxGravity: 0,
    fxEndSize: 1,
    script: '',
    tag: '',
    seed: 397,
    cols: 1,
    rows: 1,
    spriteFPS: 8,
    joint: '',
    link: 'corda',
    anchor: [0, 0, 0],
    remoteAnchor: [0, 0, 0],
    stiffness: 64,
    springDamping: 4,
    length: 1,
    destination: '',
    clip: '',
    camFov: 46,
    lightType: 'ponto',
    power: 10,
    range: 8,
  }
  if (tipo === 'grupo') Object.assign(o, { pos: [0, 0, 0], dim: [1, 1, 1] })
  if (tipo === 'emissor') Object.assign(o, { pos: [0, 0, 0], efeito: 'fogo' })
  if (tipo === 'fogueira') Object.assign(o, { efeito: 'fogo', fxSize: 1.05, fxOffset: [0, -0.13, 0] })
  if (tipo === 'luz') o.pos = [0, 3, 0]
  if (tipo === 'texto') o.text = 'Atom'
  if (tipo === 'moeda')
    Object.assign(o, { acao: 'coletar', fisica: 'sensor', anim: mode === '2D' ? 'flutuar' : 'girar' })
  if (tipo === 'portal')
    Object.assign(o, { acao: 'vitória', fisica: 'sensor', efeito: 'magia', fxOffset: [0, -1.5, 0] })
  if (tipo === 'água') Object.assign(o, { alpha: 0.72, rough: 0.22 })
  if (tipo === 'terreno') Object.assign(o, { segments: 48, freq: 3, height: 0.78 })
  if (tipo === 'câmera') o.pos = [0, 3, 7]
  if (tipo === 'cubo') o.bevel = 0.035
  if (tipo === 'cristal') o.glow = 0.32
  return Object.assign(o, props, { tipo })
}
export function empty(mode = '3D', title = 'Sem título') {
  return {
    version: VERSION,
    id: id(),
    mode,
    title,
    items: [],
    assets: [],
    scenes: [],
    sceneId: id(),
    sceneName: 'Cena principal',
    cpp: null,
    script: '',
    settings: {
      speed: 5,
      jump: 7.4,
      gravity: 17,
      goal: 0,
      kick: 0,
      killY: -20,
      accel: 42,
      duration: 5,
      fps: 30,
      sky: mode === '2D' ? '#82c2eb' : '#86bedf',
      horizon: '#f6dac0',
      haze: 0,
      sun: 2.2,
      ambient: 1.55,
      shadows: true,
      night: false,
      cam: 'seguir',
      viewWidth: 0,
      distance: 8,
      camY: 3.9,
      fov: 48,
      camX: 0,
      camZ: 0,
      style: mode === '2D' ? 'lateral' : 'livre',
      music: '',
      volume: 0.4,
      musicVolume: 1,
      sfxVolume: 1,
      showHUD: true,
    },
  }
}
export const sceneData = (p) => ({
  id: p.sceneId,
  name: p.sceneName,
  items: p.items,
  settings: p.settings,
  script: p.script,
  cpp: p.cpp,
})
export function switchScene(p, idNext) {
  const i = p.scenes.findIndex((s) => s.id === idNext)
  if (i < 0) fail('Cena ausente')
  const s = p.scenes.splice(i, 1, sceneData(p))[0]
  Object.assign(p, {
    sceneId: s.id,
    sceneName: s.name,
    items: s.items,
    settings: s.settings,
    script: s.script,
    cpp: s.cpp || null,
  })
}
export function nextScene(p, duplicate = false) {
  const s = clone(sceneData(p))
  p.scenes.push(s)
  p.sceneId = id()
  p.sceneName = unique(
    'Cena',
    p.scenes.map((s) => s.name),
  )
  if (!duplicate) {
    p.items = []
    p.script = ''
    p.cpp = null
    p.settings = { ...p.settings, goal: 0 }
  }
}
export function add(p, o) {
  o.nome = unique(
    o.nome,
    p.items.map((t) => t.nome),
  )
  p.items.push(o)
  return o
}
export function descendants(items, ids) {
  let set = new Set(ids),
    prev = -1
  while (set.size !== prev) {
    prev = set.size
    for (let o of items) if (o.parent && set.has(o.parent)) set.add(o.id)
  }
  return items.filter((o) => set.has(o.id))
}
export function roots(items, ids) {
  let set = new Set(ids),
    by = new Map(items.map((o) => [o.id, o]))
  return items.filter((o) => {
    if (!set.has(o.id)) return false
    for (let p = by.get(o.parent); p; p = by.get(p.parent)) if (set.has(p.id)) return false
    return true
  })
}
export function duplicate(p, objects, offset = [0.8, 0, 0.55]) {
  const ids = new Map(objects.map((o) => [o.id, id()]))
  const list = objects.map((o) => {
    const n = clone(o)
    n.id = ids.get(o.id)
    if (ids.has(o.parent)) n.parent = ids.get(o.parent)
    else n.pos = n.pos.map((v, i) => v + offset[i])
    if (ids.has(o.joint)) n.joint = ids.get(o.joint)
    if (ids.has(o.navTarget)) n.navTarget = ids.get(o.navTarget)
    return add(p, n)
  })
  return list
}
export function remove(p, ids) {
  const del = new Set(descendants(p.items, ids).map((o) => o.id))
  p.items = p.items.filter((o) => !del.has(o.id))
  for (let o of p.items) {
    if (del.has(o.joint)) o.joint = ''
    if (del.has(o.navTarget)) o.navTarget = ''
  }
}
export function parseRules(code, settings) {
  const names = { velocidade: 'speed', gravidade: 'gravity', salto: 'jump', meta: 'goal', impulso: 'kick' }
  for (const line of code.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    let [key, n, ...rest] = line.trim().split(/\s+/)
    if (!Object.hasOwn(names, key) || !Number.isFinite(+n) || +n < 0 || +n > 200 || rest.length)
      fail('Regra antiga inválida: ' + line)
    settings[names[key]] = +n
  }
}
function validId(s) {
  return typeof s === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(s)
}
export function validateItems(items) {
  if (!Array.isArray(items) || items.length > 1600) fail('O limite da cena é 1.600 objetos.')
  const by = new Map(items.map((o) => [o.id, o]))
  if (by.size !== items.length) fail('IDs repetidos.')
  for (let o of items) {
    if (
      !validId(o.id) ||
      !Object.hasOwn(shapes, o.tipo) ||
      typeof o.nome !== 'string' ||
      !o.nome.trim() ||
      o.nome.length > 128
    )
      fail('Identificação de objeto inválida.')
    let n = 0
    for (let a = o; a?.parent; a = by.get(a.parent)) {
      if (!by.has(a.parent) || ++n > 40) fail('Hierarquia inválida ou com ciclo.')
    }
    if (
      ![o.pos, o.dim, o.rot, o.forma, o.fxOffset].every(arr3) ||
      o.dim.some((x) => x < 0.001) ||
      !colorTest(o.cor)
    )
      fail(o.nome + ': revise os vetores XYZ e a cor.')
    if (
      !behaviors.includes(o.navMode) ||
      !arr3(o.navOffset) ||
      !Array.isArray(o.navPath) ||
      o.navPath.length > 50 ||
      !o.navPath.every(arr3) ||
      ![o.navSpeed, o.navStop, o.navRange].every((v) => Number.isFinite(v) && v >= 0 && v <= 10000) ||
      o.navSpeed > 80 ||
      typeof o.navTarget !== 'string' ||
      o.navTarget === o.id
    )
      fail('Configuração de navegação inválida em ' + o.nome)
    if (
      !effects.includes(o.efeito) ||
      !bodies.includes(o.fisica) ||
      !animations.includes(o.anim) ||
      !events.includes(o.acao) ||
      !mats.includes(o.mat)
    )
      fail('Componente desconhecido em ' + o.nome)
    for (let k of [
      'metal',
      'rough',
      'alpha',
      'glow',
      'segments',
      'bevel',
      'layer',
      'rate',
      'massa',
      'atrito',
      'quique',
      'intensidade',
      'fxSize',
      'fxSpeed',
      'fxLife',
      'fxWidth',
      'power',
      'range',
      'damping',
      'gravity',
      'valor',
      'tiling',
    ])
      if (!Number.isFinite(o[k])) fail(o.nome + ': valor inválido em ' + k)
    if (
      o.intensidade < 0 ||
      o.intensidade > 2000 ||
      o.segments < 3 ||
      o.segments > 128 ||
      o.massa <= 0 ||
      o.quique < 0 ||
      o.quique > 1 ||
      o.fxLife <= 0 ||
      o.fxSpeed < 0 ||
      o.fxSize < 0.001
    )
      fail(o.nome + ': propriedade fora do intervalo.')
    if (
      !Array.isArray(o.keys) ||
      o.keys.length > 1500 ||
      o.keys.some((k, i) => !k || (i > 0 && k.t <= o.keys[i - 1].t)) ||
      o.keys.some(
        (k) =>
          ![k.pos, k.rot, k.dim].every(arr3) || !Number.isFinite(k.t) || k.t < 0 || k.dim.some((v) => v <= 0),
      )
    )
      fail('Quadro-chave inválido')
    if (o.matGraph != null) bakeMaterial(o.matGraph)
    if (o.skin != null) validateSkin(o)
    for (const pose of [o.pose, ...o.keys.map((k) => k.pose)])
      if (
        pose != null &&
        (Array.isArray(pose) ||
          typeof pose !== 'object' ||
          Object.entries(pose).some(([joint, v]) => !jointsOf(o).includes(joint) || !arr3(v)))
      )
        fail('Ângulos inválidos na pose de ' + o.nome)
    if (
      [o.metal, o.rough, o.alpha].some((n) => n < 0 || n > 1) ||
      o.atrito < 0 ||
      o.atrito > 4 ||
      o.glow < 0 ||
      o.glow > 12 ||
      o.bevel < 0 ||
      o.bevel > 0.48 ||
      o.damping < 0 ||
      o.tiling <= 0 ||
      o.fxWidth < 0 ||
      o.power < 0 ||
      o.range < 0 ||
      !(o.fxColor === '' || colorTest(o.fxColor)) ||
      !['corda', 'mola'].includes(o.link) ||
      !['auto', 'tronco', 'caixa', 'esfera', 'cápsula', 'cilindro', 'cone', 'convexo', 'malha'].includes(
        o.collider,
      ) ||
      !['ponto', 'sol'].includes(o.lightType) ||
      !Number.isInteger(o.easing) ||
      o.easing < 0 ||
      o.easing > 4 ||
      ![o.cols, o.rows, o.spriteFPS].every((n) => Number.isInteger(n) && n > 0) ||
      o.cols * o.rows > 1024 ||
      o.spriteFPS > 240 ||
      (o.joint !== '' && (!by.has(o.joint) || o.joint === o.id)) ||
      !Number.isFinite(o.camFov) ||
      o.camFov <= 1 ||
      o.camFov >= 179 ||
      !Number.isFinite(o.seed) ||
      !['visible', 'locked', 'smooth', 'shadow', 'fixRot', 'loop', 'slerp'].every(
        (k) => typeof o[k] === 'boolean',
      ) ||
      ![o.stiffness, o.springDamping, o.length].every((n) => Number.isFinite(n) && n >= 0) ||
      !arr3(o.anchor) ||
      !arr3(o.remoteAnchor)
    )
      fail('Propriedades inválidas em ' + o.nome)
    if (typeof o.script !== 'string' || o.script.length > 200000) fail('Código de objeto inválido')
    if (
      !arr3(o.fxWind) ||
      !Number.isFinite(o.fxGravity) ||
      Math.abs(o.fxGravity) > 100 ||
      !Number.isFinite(o.fxEndSize) ||
      o.fxEndSize < 0 ||
      o.fxEndSize > 10
    )
      fail('Movimento de partículas inválido.')
    if (o.mesh) {
      let { v, f, uv, c } = o.mesh
      if (
        o.mesh.normals &&
        (!Array.isArray(o.mesh.normals) ||
          o.mesh.normals.length !== v?.length ||
          !o.mesh.normals.every(Number.isFinite))
      )
        fail('Normais inválidas.')
      if (c && (!Array.isArray(c) || c.length !== v.length || !c.every(Number.isFinite)))
        fail('Cores de vértice inválidas.')
      if (
        !v?.length ||
        !f?.length ||
        !Array.isArray(v) ||
        !Array.isArray(f) ||
        v.length % 3 ||
        f.length % 3 ||
        v.length > 500000 ||
        f.length > 1500000 ||
        !v.every((x) => Number.isFinite(x) && Math.abs(x) < 1e6) ||
        !f.every((x) => Number.isInteger(x) && x >= 0 && x < v.length / 3) ||
        (uv && (!Array.isArray(uv) || uv.length !== (v.length * 2) / 3 || !uv.every(Number.isFinite)))
      )
        fail('Malha inválida em ' + o.nome)
    }
  }
}
export function validate(p) {
  if (
    !['3D', '2D', 'Modelo'].includes(p.mode) ||
    !validId(p.id) ||
    !p.title?.trim() ||
    !Array.isArray(p.scenes) ||
    p.scenes.length > 60 ||
    !Array.isArray(p.assets)
  )
    fail('Projeto inválido')
  const assets = new Set(),
    images = new Set(p.assets.filter((a) => a.type === 'image').map((a) => a.id))
  for (const a of p.assets) {
    if (!validId(a.id) || assets.has(a.id)) fail('ID de recurso inválido ou repetido.')
    assets.add(a.id)
    if (a.type === 'script' && (typeof a.data !== 'string' || a.data.length > 200000))
      fail('Script inválido na biblioteca.')
    if (a.type === 'material') {
      const d = a.data
      if (
        !d ||
        !mats.includes(d.mat) ||
        !colorTest(d.cor) ||
        Object.keys(d).some(
          (k) => !['mat', 'cor', 'rough', 'metal', 'alpha', 'glow', 'tex', 'tiling', 'matGraph'].includes(k),
        ) ||
        (d.tex && !images.has(d.tex))
      )
        fail('Material inválido na biblioteca.')
      validateItems([piece('cubo', d)])
    }
  }
  const sceneIds = new Set(),
    models = new Set(p.assets.filter((a) => a.type === 'glb').map((a) => a.id))
  for (const s of [p, ...p.scenes]) {
    const key = s === p ? p.sceneId : s.id
    if (!validId(key) || sceneIds.has(key)) fail('Identificação de cena inválida ou repetida.')
    sceneIds.add(key)
    validateItems(s.items)
    if (s.items.some((o) => o.tex !== '' && !images.has(o.tex))) fail('Textura ausente na biblioteca.')
    if (s.items.some((o) => o.tipo === 'modelo' && !models.has(o.source)))
      fail('Modelo externo ausente na biblioteca.')
    if (typeof s.script !== 'string' || s.script.length > 200000) fail('Código inválido na cena.')
    if (s !== p) validateSettings(s.settings)
    if (
      s.cpp != null &&
      (typeof s.cpp.source !== 'string' ||
        s.cpp.source.length > 150000 ||
        typeof s.cpp.wasm !== 'string' ||
        s.cpp.wasm.length > 2800000 ||
        !/^AGFzbQ[A-Za-z0-9+/=]+$/.test(s.cpp.wasm))
    )
      fail('Módulo C++ inválido. Recompile o código da cena.')
  }
  validateSettings(p.settings)
  return p
}
function validateSettings(settings) {
  const p = { settings }
  const frame = settings.initialFrame
  if (
    frame &&
    (!arr3(frame.target) || ![frame.distance, frame.width].every((v) => Number.isFinite(v) && v > 0))
  )
    fail('Enquadramento inválido.')
  if (
    ['speed', 'jump', 'gravity', 'sun', 'ambient', 'haze', 'goal'].some((k) => settings[k] < 0) ||
    settings.accel <= 0 ||
    [settings.volume, settings.musicVolume, settings.sfxVolume].some((x) => x < 0 || x > 1) ||
    settings.fov < 10 ||
    settings.fov > 150 ||
    typeof settings.night !== 'boolean'
  )
    fail('Configuração de mundo inválida.')
  if (!colorTest(p.settings.sky) || !colorTest(p.settings.horizon)) fail('Cor de cenário inválida')
  for (let [k, v] of Object.entries(empty().settings))
    if (typeof v === 'number' && !Number.isFinite(p.settings[k])) fail('Valor inválido de ' + k)
  if (
    p.settings.fps > 120 ||
    p.settings.duration > 600 ||
    p.settings.viewWidth < 0 ||
    p.settings.fps < 1 ||
    p.settings.duration < 0.05 ||
    p.settings.distance < 0.1
  )
    fail('Verifique câmera e duração.')
  return p
}
export function migrate(raw) {
  if (Array.isArray(raw))
    raw = {
      mode: 'Modelo',
      items: raw.map((o) => ({ ...o, tipo: o.tipo === 'triângulo' ? 'prisma' : o.tipo })),
    }
  if (!raw || !Array.isArray(raw.items)) fail('Esperado um projeto Atom ou uma lista de peças.')
  const p = empty(raw.mode || '3D', raw.title || 'Importado'),
    old = !raw.version
  const base = { ...p.settings }
  Object.assign(p, structuredClone(raw), { version: VERSION, settings: { ...base, ...raw.settings } })
  if (old && typeof raw.code === 'string') {
    parseRules(raw.code, p.settings)
    delete p.code
  }
  for (let s of [p, ...p.scenes]) {
    s.settings = { ...base, ...s.settings }
    s.script ??= ''
    s.cpp ??= null
    s.id ??= id()
    if (!validId(s.id) || typeof s.script !== 'string') fail('Verifique a identificação da cena.')
    s.items = s.items.map((o) => {
      let n = piece(o.tipo, { ...o }, '3D')
      if (old && n.tipo === 'plano') {
        n.rot = [n.rot[0] + 90, ...n.rot.slice(1)]
        n.dim = [n.dim[0], n.dim[2], n.dim[1]]
      }
      if (n.massa === 0) n.massa = 1
      if (n.quique > 1) n.quique = 1
      if (old && n.efeito !== 'nenhum') n.intensidade = Math.max(90, n.intensidade)
      return n
    })
    validateItems(s.items)
  }
  for (let a of p.assets) {
    if (
      !validId(a.id) ||
      typeof a.name !== 'string' ||
      !['image', 'audio', 'glb', 'prefab', 'material', 'script'].includes(a.type)
    )
      fail('Recurso inválido.')
    if (
      ['image', 'audio', 'glb'].includes(a.type) &&
      !(
        typeof a.data === 'string' &&
        /^data:(?:image\/(?:png|jpeg|webp|gif)|audio\/[\w.+-]+|model\/gltf-binary|application\/octet-stream);base64,/i.test(
          a.data,
        )
      )
    )
      fail('Use arquivos locais em vez de URL.')
    if (a.type === 'prefab') {
      a.data = a.data.map((o) => piece(o.tipo, o, '3D'))
      validateItems(a.data)
    }
  }
  return validate(p)
}
