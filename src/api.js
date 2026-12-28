import { RELEASE } from './version.js'
import { inspect } from './kernel.js'
import { toMesh, geometry, subdivide } from './mesh.js'
import { bakeSkin } from './skinning.js'
import { bakeMaterial } from './material-graph.js'
import { retarget } from './retarget.js'
import { clone, fail, id } from './util.js'
import {
  jointsOf,
  piece,
  add,
  duplicate,
  remove,
  descendants,
  roots,
  validate,
  shapes,
  effects,
  animations,
  bodies,
  behaviors,
  mats,
  parseRules,
  migrate,
} from './project.js'
import { getOutput, deliver } from './delivery.js'
import { plan, runCommand, intent } from './assistant.js'
import { buildScene } from './gallery.js'
import { compileCpp } from './cpp.js'
import { testScript } from './scripts.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'

export function expose(a) {
  const selected = () => a.selected.slice()
  const snap = () => clone(a.p)
  function transact(input, dry = false) {
    a.assertEdit()
    if (!Array.isArray(input) || !input.length || input.length > 500) fail('Envie até 500 operações por vez.')
    let p = snap(),
      ids = selected(),
      created = []
    for (let op of input) {
      let target = op.id ?? ids.at(-1)
      const o = p.items.find((t) => t.id === target) ?? p.items.find((t) => t.nome === target)
      switch (op.op) {
        case 'add': {
          if (typeof op.tipo !== 'string') fail('Tipo inválido.')
          const props = clone(op.props || {})
          if (
            Object.keys(props).some((k) =>
              ['id', 'tipo', '__proto__', 'prototype', 'constructor'].includes(k),
            )
          )
            fail('Propriedade reservada.')
          const n = add(p, piece(op.tipo, props, p.mode))
          ids = [n.id]
          created.push(n.id)
          break
        }
        case 'set': {
          if (!o) fail('Objeto ausente: ' + target)
          const props = clone(op.props)
          for (let k of Object.keys(props))
            if (['id', 'tipo', '__proto__', 'prototype', 'constructor'].includes(k))
              fail('Não é possível alterar ' + k)
          Object.assign(o, props)
          ids = [o.id]
          break
        }
        case 'select':
          if (!o) fail('Objeto ausente')
          ids = [o.id]
          break
        case 'remove':
          if (!o) fail('Objeto ausente')
          remove(p, [o.id])
          ids = []
          break
        case 'duplicate': {
          if (!o) fail('Objeto ausente')
          const list = duplicate(p, descendants(p.items, [o.id]), op.offset)
          ids = roots(
            p.items,
            list.map((i) => i.id),
          ).map((i) => i.id)
          created.push(...ids)
          break
        }
        case 'settings':
          for (let [k, v] of Object.entries(op.props))
            if (Object.hasOwn(p.settings, k)) p.settings[k] = v
            else fail('Regra desconhecida ' + k)
          break
        case 'script':
          if (op.id) {
            if (!o) fail('Objeto ausente')
            o.script = String(op.source)
          } else p.script = String(op.source)
          break
        case 'pose': {
          if (!o || !jointsOf(o).length) fail('Selecione um personagem articulado.')
          o.pose = clone(op.angles)
          ids = [o.id]
          break
        }
        case 'keyframe': {
          if (!o || !Number.isFinite(op.time) || op.time < 0 || op.time > p.settings.duration)
            fail('Revise o objeto e o tempo da chave.')
          const frame = clone({ t: op.time, pos: o.pos, rot: o.rot, dim: o.dim, pose: o.pose })
          o.keys = o.keys.filter((k) => Math.abs(k.t - frame.t) > 0.0001)
          o.keys.push(frame)
          o.keys.sort((a, b) => a.t - b.t)
          ids = [o.id]
          break
        }
        case 'convert': {
          if (
            !o ||
            ![
              'cubo',
              'esfera',
              'prisma',
              'cilindro',
              'anel',
              'cone',
              'triângulo',
              'círculo',
              'plano',
              'pirâmide',
              'terreno',
              'hexágono',
              'cápsula',
              'icosfera',
            ].includes(o.tipo)
          )
            fail('Selecione uma primitiva.')
          validate(p)
          const g = geometry(o, p.mode === '2D')
          try {
            o.mesh = toMesh(g)
          } finally {
            g.dispose()
          }
          o.tipo = 'malha'
          ids = [o.id]
          break
        }
        case 'subdivide':
          if (o?.skin) fail('Desvincule o esqueleto antes de subdividir.')
          if (!o?.mesh || o.mesh.f.length > 375000) fail('Converta em malha ou reduza as faces.')
          subdivide(o.mesh)
          ids = [o.id]
          break
        case 'retarget':
          retarget(
            p.items.find((t) => t.id === op.from),
            o,
            op.mapping,
          )
          ids = [o.id]
          break
        case 'material':
          if (!o) fail('Objeto ausente')
          Object.assign(o, bakeMaterial(op.nodes), { matGraph: clone(op.nodes) })
          ids = [o.id]
          break
        case 'skin':
          bakeSkin(o, op.links, op.matrices)
          ids = [o.id]
          break
        case 'command': {
          const before = new Set(p.items.map((o) => o.id))
          let r = plan(p, ids, op.text)
          p = r.p
          ids = r.sel
          created.push(...p.items.filter((o) => !before.has(o.id)).map((o) => o.id))
          break
        }
        default:
          fail('Operação desconhecida: ' + op.op)
      }
    }
    validate(p)
    if (dry) return { project: p, selected: ids, created }
    a.change('Transação • ' + input.length + ' operações', () => {
      a.p = p
      a.selected = ids
    })
    return { revision: a.revision, created, selected: ids }
  }
  const api = {
    version: RELEASE,
    inspectMesh(id = a.item?.id) {
      const e = a.view.entries.get(id)
      if (!e?.model.geometry) fail('Selecione uma malha simples.')
      return inspect(e.o.mesh || toMesh(e.model.geometry))
    },
    projeto: snap,
    project: snap,
    cena: () => clone(a.p.items),
    schema: () =>
      clone({
        shapes,
        effects,
        animations,
        bodies,
        behaviors,
        mats,
        example: piece('cubo'),
        settings: a.settings,
      }),
    state: () => ({
      title: a.p.title,
      scene: a.p.sceneName,
      revision: a.revision,
      mode: a.p.mode,
      running: a.running,
      paused: a.paused,
      selected: selected(),
      score: a.sim.score || 0,
      time: a.sim.time || 0,
      objects: [...a.view.entries.values()].map((e) => ({
        id: e.o.id,
        name: e.o.nome,
        type: e.o.tipo,
        position: e.group.getWorldPosition(e.group.position.clone()).toArray(),
        visible: !!(e.active && !e.collected),
        effect: e.o.efeito,
      })),
    }),
    novo: (mode) => a.open(buildScene(mode)),
    carregar: (p) => a.open(p),
    load: (p) => a.open(p),
    preview: (input) => transact(input, true),
    batch: (ops) => transact(ops),
    comando: (text) => runCommand(a, text),
    command: (text) => runCommand(a, text),
    classify: intent,
    selecionar: (key) => {
      let o = typeof key === 'number' ? a.p.items[key] : a.get(key) || a.p.items.find((t) => t.nome === key)
      if (!o) fail('Seleção inválida')
      a.select(o.id)
      return o.id
    },
    create: (tipo, props = {}) => transact([{ op: 'add', tipo, props }]).created[0],
    edit: (id, props) => transact([{ op: 'set', id, props }]),
    joints: () => jointsOf(a.item),
    pose: (angles) => {
      if (!a.item || !jointsOf(a.item).length) fail('Escolha um personagem com articulações.')
      a.change('Ajustar pose', () => (a.item.pose = clone(angles)))
    },
    seek: (seconds) => {
      a.assertEdit()
      if (!Number.isFinite(seconds)) fail('Tempo inválido.')
      a.ui.timeline.seek(seconds)
    },
    keyframe: (seconds) => {
      a.assertEdit()
      if (seconds != null) {
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > a.settings.duration) fail('Tempo inválido.')
        a.frame = seconds
      }
      a.ui.timeline.key()
    },
    screen: (id) => a.view.coordinates(id || a.item?.id),
    model: (op, value) => a.view.modeling.operation(op, value),
    fit: (selection = false) => a.view.frame(selection),
    undo: () => a.history(),
    redo: () => a.history(true),
    jogar: () => a.sim.start(),
    pausar: () => a.sim.pause(),
    parar: () => a.sim.stop(),
    play: () => a.sim.start(),
    pause: () => a.sim.pause(),
    stop: () => a.sim.stop(),
    step: () => {
      if (a.paused) return a.sim.step(1 / 60, true)
    },
    key: (key, down = true) => {
      if (!a.running) fail('Inicie Play.')
      if (down) {
        a.sim.keys.add(key)
        a.sim.press.add(key)
        a.sim.queue.push(['key', key])
      } else a.sim.keys.delete(key)
    },
    exportCpp: async (source = a.p.cpp?.source) => {
      if (typeof source !== 'string' || !source.trim()) fail('Forneça código C++ para compilar.')
      return compileCpp(source)
    },
    cpp: async (source) => {
      a.assertEdit()
      const rev = a.revision,
        compiled = await compileCpp(String(source))
      if (a.revision !== rev) fail('A cena mudou durante a compilação.')
      a.change('Módulo C++ atualizado', (p) => (p.cpp = compiled))
      return !!compiled
    },
    obj: () => new OBJExporter().parse(a.view.root),
    script: testScript,
    export: (type = 'glb', selected = false, options) => getOutput(a, type, selected, options),
    download: (type, selected = false, options) => deliver(a, type, selected, options),
    save: () => a.saveNow(),
    logs: () => clone(a.logs),
  }
  window.atom = Object.freeze(api)
}
