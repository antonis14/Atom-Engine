import { Box3, Matrix4, Vector3, Euler, Quaternion } from 'three'
import { normalize, fail, clone } from './util.js'
import { add, piece, validate } from './project.js'

const forms = new Map(
  Object.entries({
    quadrado: ['cubo', [1, 1, 0.08]],
    retangulo: ['cubo', [2, 1, 0.08]],
    circulo: ['círculo', [1, 1, 0.08]],
    triangulo: ['triângulo'],
    'triangulo com base': ['prisma'],
    cubo: ['cubo'],
    caixa: ['cubo'],
    esfera: ['esfera'],
    bola: ['esfera'],
    cilindro: ['cilindro'],
    cone: ['cone'],
    prisma: ['prisma'],
    piramide: ['pirâmide'],
    anel: ['anel'],
    plano: ['plano'],
    hexagono: ['hexágono'],
    capsula: ['cápsula'],
  }),
)
const colors = new Map(
  Object.entries({
    azul: '#408ef4',
    verde: '#42b883',
    vermelho: '#ef4444',
    vermelha: '#ef4444',
    branco: '#ffffff',
    branca: '#ffffff',
    preto: '#111111',
    preta: '#111111',
    laranja: '#ff9020',
    rosa: '#ef71bd',
    amarelo: '#ffdc32',
    amarela: '#ffdc32',
    roxo: '#984bea',
    roxa: '#984bea',
    cinza: '#888888',
  }),
)
const help =
  'Use uma forma simples em 3D, como “crie um cubo azul”, “triângulo”, “retângulo” ou “círculo”. Até 12 formas por pedido.'
function parse(raw) {
  const tokens = normalize(raw)
    .replace(/[.!]+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/^(?:crie|criar|gere|gerar|adicione|faca|insira) /, '')
    .replace(/^(?:um|uma) /, '')
    .replace(/\b3d\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
  const cor = colors.get(tokens.at(-1))
  if (cor) tokens.pop()
  const name = tokens.join(' '),
    form = forms.get(name)
  if (!form) fail(help)
  return { name, tipo: form[0], dim: form[1], cor }
}
export function intent(text) {
  try {
    return parse(text).tipo
  } catch {
    return null
  }
}
export function plan(project, ids, text) {
  if (project.mode === '2D') fail('O assistente só cria formas em 3D e Modelo. No modo 2D use a biblioteca.')
  if (typeof text !== 'string' || text.length > 512) fail(help)
  const list = text.split(/;|\n/).map(parse)
  if (list.length > 12) fail(help)
  const p = clone(project),
    sel = []
  validate(p)
  const objects = new Map(p.items.map((o) => [o.id, o])),
    world = new Map()
  function matrix(o) {
    if (!world.has(o.id)) {
      const m = new Matrix4().compose(
        new Vector3(...o.pos),
        new Quaternion().setFromEuler(new Euler(...o.rot.map((n) => (n * Math.PI) / 180))),
        new Vector3(...o.dim),
      )
      if (o.parent) m.premultiply(matrix(objects.get(o.parent)))
      world.set(o.id, m)
    }
    return world.get(o.id)
  }
  function bounds(o) {
    const b = new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5))
    if (o.mesh) b.setFromArray(o.mesh.v)
    return b.applyMatrix4(matrix(o))
  }
  const occupied = p.items.filter((o) => o.tipo !== 'grupo').map(bounds)
  let x = 0
  for (const { name, tipo, dim, cor } of list) {
    const o = piece(tipo, {}, p.mode)
    if (dim) {
      o.dim = [...dim]
      o.nome = { quadrado: 'Quadrado', retangulo: 'Retângulo', circulo: 'Círculo' }[name]
    }
    if (cor) o.cor = cor
    o.pos = [x, o.dim[1] / 2, 0]
    const spans = occupied
      .filter((b) => b.max.z > -o.dim[2] / 2 && b.min.z < o.dim[2] / 2 && b.max.y > 0 && b.min.y < o.dim[1])
      .map((b) => [b.min.x - o.dim[0] / 2, b.max.x + o.dim[0] / 2])
      .sort((a, b) => a[0] - b[0])
    for (const [start, end] of spans) if (x > start && x < end) x = end + 0.25
    if (x > 99999) fail('Sem espaço disponível perto da origem.')
    o.pos[0] = x
    sel.push(add(p, o).id)
    occupied.push(bounds(o))
  }
  validate(p)
  return { p, sel }
}
export function runCommand(a, text) {
  a.assertEdit()
  const { p, sel } = plan(a.p, a.selected, text)
  a.change(
    'Adicionar formas',
    () => {
      a.p = p
      a.selected = sel
      a.editMode = 'objeto'
    },
    { focus: true },
  )
  return sel
}
export function respond(a, text) {
  a.messages.push({ role: 'user', text: text.slice(0, 512) })
  try {
    const reply =
      normalize(text) === 'ajuda'
        ? help
        : 'Adicionei ' +
          runCommand(a, text)
            .map((id) => a.get(id).nome)
            .join(', ') +
          '.'
    a.messages.push({ role: 'atom', text: reply })
  } catch (e) {
    a.messages.push({ role: 'erro', text: e.message })
  }
  a.messages = a.messages.slice(-80)
  a.ui.chat()
}
