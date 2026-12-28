import * as T from 'three'
import {
  piece,
  add,
  artTypes,
  primitives,
  flatTypes,
  lightTypes,
  effects,
  mats,
  shapes,
  migrate,
  roots,
  descendants,
} from './project.js'
import { icons, I, b, opt } from './icons.js'
import { buildModel } from './view.js'
import { particles } from './effects.js'
import { storePrefab, instantiate, importFile, prepare, materialData } from './assets.js'
import { $, $$, esc, clamp, normalize, fail, clone, id, unique } from './util.js'
const folders = [
  ['forms', 'Formas'],
  ['art', 'Modelos'],
  ['vfx', 'Efeitos'],
  ['mats', 'Materiais'],
  ['prefab', 'Prefabs'],
  ['media', 'Importados'],
  ['script', 'Scripts'],
  ['scenes', 'Cenas'],
]
const tints = [
  '#a1afc4',
  '#ed9961',
  '#6eb6dc',
  '#62bcac',
  '#dfb875',
  '#a799e9',
  '#f39c72',
  '#53adbe',
  '#99ab99',
  '#c0cbe7',
  '#7194da',
  '#ecc649',
  '#d490a1',
  '#71b7af',
  '#91b478',
  '#e79b6d',
  '#a1b1bc',
]
const fxTints = [
  '#f7924d',
  '#f7cf6a',
  '#a3d6ff',
  '#ab8ef0',
  '#9bacc5',
  '#589add',
  '#ee8455',
  '#c4a688',
  '#86d9e9',
  '#d2dd79',
  '#db77b0',
  '#799ce3',
]
const matTints = [
  '#b7bec5',
  '#b78052',
  '#808796',
  '#efebdf',
  '#8898ab',
  '#78a654',
  '#76b6c6',
  '#d0d3dd',
  '#c37857',
  '#f0bb75',
  '#3d99d8',
  '#b9f2fc',
]
function initThumbs() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(130, 110)
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1.18, 1.18, 1, -1, 0.02, 250)
  const sun = new T.DirectionalLight(0xfff2df, 2.3),
    rim = new T.DirectionalLight(0xaed3ff, 1.7)
  sun.position.set(-3.5, 7, 4)
  rim.position.set(3, 2, -4)
  scene.add(sun, rim, new T.HemisphereLight(0xf3f7ff, 0x858cbb, 1.55))
  return function thumb(o, flat, fx) {
    const m = fx ? particles(o, flat) : buildModel(o, flat)
    const model = fx ? m.node : m.model
    scene.add(model)
    if (fx) {
      m.update(0.27, 110)
      model.geometry.computeBoundingBox()
    } else model.scale.fromArray(o.dim)
    const box = new T.Box3().setFromObject(model),
      center = box.getCenter(new T.Vector3()),
      s = box.getSize(new T.Vector3())
    const d = Math.max(0.1, s.y + 0.28 * s.z, s.x * 0.94 + s.z * 0.27) * 0.6
    cam.position
      .set(
        ...(flat
          ? [0, 0, 9]
          : o.tipo === 'personagem' || o.tipo === 'raposa'
            ? [2.85, 1.86, 8]
            : [4, 3.6, 7.5]),
      )
      .multiplyScalar(Math.max(1, d))
      .add(center)
    cam.lookAt(center)
    cam.zoom = 1 / d
    cam.updateProjectionMatrix()
    renderer.render(scene, cam)
    const url = renderer.domElement.toDataURL('image/png')
    model.removeFromParent()
    model.traverse((n) => {
      if (!n.userData.shared) n.geometry?.dispose()
      if (n.material)
        for (let material of [].concat(n.material)) {
          if (!n.userData.shared && !material.map?.userData.sharedTex) material.map?.dispose()
          material.dispose()
        }
    })
    return url
  }
}
export class Library {
  constructor(ui) {
    this.a = ui.a
    this.ui = ui
    this.folder = 'forms'
    this.cache = new Map()
    this.list = $('#assetList')
    $('#assetFilter').oninput = () => this.render()
    this.list.ondragstart = (e) => {
      const el = e.target.closest('[data-asset]')
      if (el) {
        e.dataTransfer.setData('application/atom', el.dataset.asset)
        e.dataTransfer.effectAllowed = 'copy'
      }
    }
    this.list.oncontextmenu = (e) => {
      const el = e.target.closest('[data-asset]')
      e.preventDefault()
      if (!el) return
      const spec = this.displayed[+el.dataset.asset],
        asset = spec.a
      const list = [['asset:' + el.dataset.asset, 'Aplicar ou adicionar', 'Plus']]
      if (asset)
        list.push(
          ['renameAsset:' + asset.id, 'Renomear', 'PenLine'],
          ['deleteAsset:' + asset.id, 'Remover da biblioteca', 'Trash2'],
        )
      ui.popup(e, list)
    }
    const stage = $('#stage')
    stage.ondragover = (e) => {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
    stage.ondrop = (e) => {
      e.preventDefault()
      this.a.safe(async () => {
        const pt = this.a.view.dropPoint(e)
        if (e.dataTransfer.files.length) {
          await this.import(e.dataTransfer.files, pt)
          return
        }
        const index = e.dataTransfer.getData('application/atom')
        if (index) this.apply(+index, pt)
      })
    }
  }
  render() {
    let a = this.a,
      k = this.folder,
      q = normalize($('#assetFilter').value)
    $('#folders').innerHTML = folders
      .map(([f, n]) => b('folder:' + f, f === k ? 'FolderOpen' : 'Folder', n, n, f === k ? 'class="on"' : ''))
      .join('')
    $('#crumb').innerHTML = 'Recursos ' + I('ChevronRight', 12) + esc(folders.find((t) => t[0] === k)?.[1])
    let entries = []
    const forms = a.flat ? flatTypes : primitives
    if (k === 'forms' || q)
      for (let [i, t] of forms.entries())
        entries.push({
          name: shapes[t],
          t,
          props: !artTypes.includes(t) && t !== 'plataforma' ? { cor: tints[i % tints.length] } : {},
        })
    if (k === 'art' || q)
      for (let t of artTypes) if (!q || !forms.includes(t)) entries.push({ name: shapes[t], t, props: {} })
    if (k === 'vfx' || q)
      for (let [i, fx] of effects.slice(1).entries())
        entries.push({ name: fx[0].toUpperCase() + fx.slice(1), fx, color: fxTints[i] })
    if (k === 'mats' || q)
      for (let [i, mat] of mats.entries())
        entries.push({
          name: mat[0].toUpperCase() + mat.slice(1),
          mat,
          props: { mat, cor: matTints[i], smooth: true },
        })
    for (let asset of a.p.assets) {
      let f = { material: 'mats', script: 'script', prefab: 'prefab' }[asset.type] || 'media'
      if (k === f || q)
        entries.push({
          name: asset.name,
          a: asset,
          icon: {
            glb: 'FileBox',
            audio: 'Music',
            image: 'Image',
            material: 'Blend',
            script: 'Braces',
            prefab: 'Package',
          }[asset.type],
        })
    }
    if (k === 'scenes')
      for (let s of a.p.scenes) entries.push({ name: s.name, scene: s.id, icon: 'Clapperboard' })
    this.displayed = entries.filter((o) => !q || normalize(o.name + ' ' + (o.t || '')).includes(q))
    this.list.innerHTML =
      this.displayed
        .map((d, i) => {
          const tag = d.fx
            ? 'Aplica à seleção ou cria um emissor'
            : d.mat
              ? 'Aplica à seleção'
              : 'Clique para inserir ou arraste ao visor'
          let preview =
            d.a?.type === 'image'
              ? '<img src="' + esc(d.a.data) + '">'
              : I(d.icon || icons[d.t || d.fx] || 'Box', 28)
          return (
            '<button class="asset" title="' +
            esc(d.name + ' • ' + tag) +
            '" data-act="asset:' +
            i +
            '" draggable="true" data-asset="' +
            i +
            '"><span class="thumb" style="color:' +
            (d.color || '#b9cde9') +
            '">' +
            preview +
            '</span><span class="assetName">' +
            esc(d.t === 'prisma' ? 'Prisma' : d.name) +
            '</span><span class="miniPlus">' +
            I('Plus', 12) +
            '</span></button>'
          )
        })
        .join('') ||
      '<div class="empty">' +
        esc(
          q
            ? 'Nenhum recurso encontrado.'
            : {
                prefab: 'Selecione peças e clique no pacote com + para guardar uma cópia reutilizável.',
                media: 'Arraste GLB, OBJ, STL, imagens ou áudio aqui para importar.',
                script: 'Salve um script pelo Inspetor ou importe um arquivo .js.',
                scenes: 'Use Arquivo → Cenas para adicionar outras fases.',
              }[k] || 'Pasta vazia.',
        ) +
        '</div>'
    this.runThumbs()
  }
  runThumbs() {
    let batch = ++this.ticket || 1
    this.ticket = batch
    let queue = []
    this.displayed.forEach((spec, index) => {
      if (spec.a || spec.scene) return
      const key = this.a.flat + '-' + (spec.t || spec.fx || spec.mat)
      let box = $('[data-asset="' + index + '"] .thumb', this.list)
      if (this.cache.has(key)) box.innerHTML = '<img alt="" src="' + this.cache.get(key) + '">'
      else queue.push({ spec, key, box })
    })
    const next = () => {
      if (this.ticket !== batch || this.ui.bottom !== 'assets' || !queue.length) return
      let { box, spec, key } = queue.shift()
      if (box.isConnected) {
        try {
          this.thumb ??= initThumbs()
          let flat = this.a.flat && !spec.mat && !spec.fx
          const o = piece(
            spec.fx ? 'emissor' : spec.mat ? 'esfera' : spec.t,
            spec.fx ? { efeito: spec.fx } : spec.props,
            flat ? '2D' : '3D',
          )
          let url = this.thumb(o, flat, !!spec.fx)
          this.cache.set(key, url)
          box.innerHTML = '<img alt="" src="' + url + '">'
        } catch (e) {
          this.a.say('Falha na miniatura: ' + e.message, 'error')
        }
      }
      if (queue.length) requestAnimationFrame(next)
    }
    requestAnimationFrame(next)
  }
  apply(index, point) {
    const a = this.a,
      s = this.displayed[index]
    if (!s) return
    if (s.scene) {
      this.ui.action('switch:' + s.scene)
      return
    }
    if (s.fx) {
      if (!point && a.item && !a.item.locked) {
        a.change('Efeito • ' + s.name, () =>
          a.objects.forEach((o) => {
            if (!o.locked) {
              o.efeito = s.fx
              o.intensidade = Math.max(90, o.intensidade)
            }
          }),
        )
        this.ui.inspect.sectionOpen?.('fx')
        return
      }
      a.insert('emissor', { efeito: s.fx, nome: s.name }, point?.toArray())
      return
    }
    if (s.mat) {
      if (!a.item) fail('Selecione uma peça para aplicar o material.')
      a.change('Material aplicado', () =>
        a.objects.forEach((o) => {
          if (!o.locked) Object.assign(o, s.props, { tex: '' })
        }),
      )
      return
    }
    if (s.a) {
      a.change('Recurso aplicado', (p) => {
        const pos = point?.toArray() || a.view.spawn(s.a.defaults || piece('cubo'))
        const made = instantiate(p, s.a, pos, a.item)
        if (made.length) a.selected = made.map((o) => o.id)
      })
      return
    }
    let pos = point?.toArray()
    if (pos && !a.flat) pos[1] += piece(s.t).dim[1] / 2
    a.insert(s.t, s.props, pos)
  }
  async import(files, point) {
    const a = this.a
    a.assertEdit()
    for (let file of Array.from(files)) {
      if (file.name.toLowerCase().endsWith('.json')) {
        const data = migrate(JSON.parse(await file.text()))
        await prepare(data)
        a.change('Modelo Atom incorporado', (p) => {
          const src = clone(data.items)
          if (!src.length) fail('A cena importada está vazia.')
          for (let asset of data.assets) if (!p.assets.some((k) => k.id === asset.id)) p.assets.push(asset)
          const prefab = { type: 'prefab', id: id(), name: data.title, data: src }
          p.assets.push(prefab)
          let dest = point?.toArray() || src.find((o) => !o.parent).pos
          a.selected = instantiate(p, prefab, dest).map((o) => o.id)
        })
        this.folder = 'prefab'
      } else {
        const { asset, obj } = await importFile(file, a.p.mode)
        this.folder = asset.type === 'script' ? 'script' : 'media'
        a.change('Importado • ' + asset.name, (p) => {
          asset.name = unique(
            asset.name,
            p.assets.map((a) => a.name),
          )
          p.assets.push(asset)
          if (obj) {
            obj.pos = point?.toArray() || a.view.spawn(obj)
            if (point && !a.flat) obj.pos[1] += obj.dim[1] / 2
            add(p, obj)
            a.selected = [obj.id]
          }
        })
      }
    }
    this.ui.tab('assets')
  }
  save(kind) {
    const a = this.a
    if (!a.item) fail('Selecione uma peça.')
    a.change('Adicionado à biblioteca', (p) => {
      if (kind === 'prefab') storePrefab(p, a.selected)
      else {
        if (kind === 'script' && !a.item.script) fail('O objeto ainda não tem script aplicado.')
        p.assets.push({
          id: id(),
          type: kind,
          name: unique(
            a.item.nome,
            p.assets.map((m) => m.name),
          ),
          data: kind === 'material' ? materialData(a.item) : a.item.script,
        })
      }
    })
    this.folder = kind === 'material' ? 'mats' : kind
    this.ui.tab('assets')
  }
}
