import { graphCanvas } from './material-graph.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { clone as rigClone } from 'three/addons/utils/SkeletonUtils.js'
import { piece, add, descendants, roots, duplicate, validateItems } from './project.js'
import { readData, from64, id, fail, clone, round, rand, unique } from './util.js'
import { geometry, toMesh, normalizeGeometry } from './mesh.js'
import { artwork } from './art.js'
import { animateEntry } from './animate.js'
import { jointsOf } from './project.js'

const glbCache = new Map(),
  images = new Map()
const paints = new Map(),
  sharedMaps = new Map()
function sharedTexture(image, tiling) {
  let maps = sharedMaps.get(image)
  if (!maps) sharedMaps.set(image, (maps = new Map()))
  if (!maps.has(tiling)) {
    const tex = canvasTex(image)
    tex.repeat.setScalar(tiling)
    tex.userData.sharedTex = true
    maps.set(tiling, tex)
  }
  return maps.get(tiling)
}
export function evictAssets(p) {
  const ids = new Set(p.assets.map((a) => a.id))
  for (const id of images.keys()) if (!ids.has(id)) images.delete(id)
  for (const [id, g] of glbCache)
    if (!ids.has(id)) {
      g.scene.traverse((n) => {
        if (n.isMesh) {
          n.geometry.dispose()
          for (const m of [].concat(n.material)) {
            for (const t of Object.values(m)) if (t?.isTexture) t.dispose()
            m.dispose()
          }
        }
      })
      glbCache.delete(id)
    }
  for (const maps of sharedMaps.values()) for (const tex of maps.values()) tex.dispose()
  sharedMaps.clear()
}
export function texturePaint(mode) {
  if (paints.has(mode)) return paints.get(mode)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d'),
    r = rand(42)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 256, 256)
  if (mode === 'xadrez' || mode === 'listras') {
    ctx.fillStyle = '#71767e'
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++)
        if ((x + (mode === 'xadrez' ? y : 0)) % 2) ctx.fillRect(x * 32, y * 32, 32, 32)
  } else if (mode === 'tijolos') {
    ctx.fillStyle = '#717071'
    ctx.fillRect(0, 0, 256, 256)
    for (let j = 0; j < 8; j++)
      for (let i = -1; i < 4; i++) {
        let l = 184 + r() * 71
        ctx.fillStyle = 'rgb(' + [l, l * 0.89, l * 0.84].join(',') + ')'
        ctx.fillRect(i * 64 + 32 * (j % 2), j * 32, 61, 29)
      }
  } else {
    const pix = ctx.getImageData(0, 0, 256, 256)
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        let s = (Math.PI * 2) / 256,
          u = x * s,
          v = y * s,
          z = r()
        let val =
          mode === 'madeira'
            ? 202 +
              26 * Math.sin(v * 17 + 2 * Math.cos(3 * u) * Math.sin(v)) +
              21 * Math.sin(v * 33 + Math.sin(u * 5)) +
              z * 12
            : mode === 'mármore'
              ? 238 -
                82 * Math.abs(Math.sin(u * 4 + v * 2 + Math.cos(v * 4) + Math.sin(3 * u + v))) ** 22 -
                12 * z
              : mode === 'grama'
                ? 155 + z * 95
                : mode === 'areia'
                  ? 180 + z * 75
                  : 196 + 12 * Math.sin(u * 8 + v * 2) + z * 44
        let i = (y * 256 + x) * 4
        pix.data[i] = val
        pix.data[i + 1] = val
        pix.data[i + 2] = val
      }
    ctx.putImageData(pix, 0, 0)
  }
  paints.set(mode, canvas)
  return canvas
}
export function canvasTex(canvas) {
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
export function surface(o, flat) {
  const basic = flat || o.tipo === 'texto' || o.tipo === 'sprite'
  let color = new T.Color(o.cor)
  let opts = {
    color,
    vertexColors: !!o.mesh?.c,
    side: T.DoubleSide,
    transparent: o.alpha < 1 || ['sprite', 'texto'].includes(o.tipo) || o.mat === 'vidro',
    opacity: o.mat === 'vidro' ? Math.min(0.42, o.alpha) : o.alpha,
    alphaTest: 0.003,
  }
  let mat = basic
    ? new T.MeshBasicMaterial(opts)
    : new T.MeshStandardMaterial({
        ...opts,
        metalness: o.mat === 'metal' ? Math.max(0.8, o.metal) : o.metal,
        roughness: ['metal', 'vidro'].includes(o.mat) ? Math.min(o.rough, 0.24) : o.rough,
        flatShading: !o.smooth,
        emissive: color,
        emissiveIntensity: o.mat === 'neon' ? 1.16 : o.glow,
      })
  if (o.tipo === 'texto') {
    let canvas = document.createElement('canvas')
    canvas.width = 1024
    const lines = String(o.text || 'Texto').split(/\r?\n/)
    canvas.height = Math.min(4096, 256 * lines.length)
    let c = canvas.getContext('2d')
    c.fillStyle = 'white'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const lineHeight = (canvas.height - 32) / lines.length
    c.font = 'bold ' + Math.max(1, Math.floor(lineHeight * 0.8)) + 'px system-ui, sans-serif'
    lines.forEach((line, i) => c.fillText(line, 512, 16 + lineHeight * (i + 0.5), 976))
    mat.map = canvasTex(canvas)
  } else if (o.matGraph?.some((n) => ['checker', 'noise'].includes(n.op))) {
    mat.color.set(0xffffff)
    mat.map = canvasTex(graphCanvas(o.matGraph))
    mat.map.repeat.setScalar(o.tiling)
  } else if (o.tex && images.has(o.tex)) {
    mat.map = o.tipo === 'sprite' ? canvasTex(images.get(o.tex)) : sharedTexture(images.get(o.tex), o.tiling)
    mat.map.repeat.setScalar(o.tiling)
    if (o.tipo === 'sprite') mat.map.magFilter = T.NearestFilter
  } else if (!['liso', 'neon', 'metal', 'vidro'].includes(o.mat)) {
    mat.map = sharedTexture(texturePaint(o.mat), o.tiling)
    mat.map.repeat.setScalar(o.tiling)
  }
  return mat
}
export function spriteFrame(o, mat, t) {
  const columns = o.cols || 1,
    rows = o.rows || 1
  if (!mat.map || columns * rows < 2) return
  const total = columns * rows,
    frame = ((Math.floor(t * (o.spriteFPS || 8)) % total) + total) % total
  mat.map.repeat.set(1 / columns, 1 / rows)
  mat.map.offset.set((frame % columns) / columns, 1 - (1 + Math.floor(frame / columns)) / rows)
}
async function parseGLB(bytes) {
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/.test(url))
      fail('Exporte um arquivo GLB com texturas incorporadas, sem links externos.')
    return url
  })
  const gltf = await new GLTFLoader(manager).parseAsync(bytes, '')
  let n = 0
  gltf.scene.traverse((node) => {
    if (node.isMesh) n++
  })
  if (!n) fail('O modelo não contém malhas.')
  return gltf
}
export async function prime(a) {
  if (a.type === 'image') {
    if (images.get(a.id)?.src === a.data) return
    const image = new Image()
    image.src = a.data
    await image.decode()
    images.set(a.id, image)
  }
  if (a.type === 'glb') {
    if (glbCache.get(a.id)?.raw === a.data) return
    const g = await parseGLB(from64(a.data).buffer)
    glbCache.set(a.id, { ...g, raw: a.data })
  }
}
export async function prepare(p) {
  for (let a of p.assets) await prime(a)
}
export function importedModel(o) {
  const g = glbCache.get(o.source)
  if (!g) fail('Modelo não encontrado na biblioteca do projeto.')
  let content = rigClone(g.scene),
    root = new T.Group()
  const b = new T.Box3().setFromObject(content),
    c = b.getCenter(new T.Vector3()),
    s = b.getSize(new T.Vector3())
  const holder = new T.Group()
  holder.scale.set(1 / (s.x || 1), 1 / (s.y || 1), 1 / (s.z || 1))
  holder.position.copy(c).multiply(holder.scale).negate()
  root.add(holder)
  holder.add(content)
  content.traverse((m) => {
    if (!m.isMesh) return
    m.userData.shared = true
    let remap = (src) => {
      let mat = src.clone()
      if (mat.color) mat.color.multiply(new T.Color(o.cor))
      mat.opacity *= o.alpha
      if (mat.opacity < 1) mat.transparent = true
      return mat
    }
    m.material = Array.isArray(m.material) ? m.material.map(remap) : remap(m.material)
  })
  let clips = g.animations,
    mixer = clips.length ? new T.AnimationMixer(content) : null
  if (mixer && o.clip) {
    let clip = clips.find((t) => t.name === o.clip) || clips[0]
    mixer.clipAction(clip).play()
  }
  return { root, mixer, clips }
}
export function clips(o) {
  return glbCache.get(o.source)?.animations?.map((t) => t.name) || []
}
function exportBinary(root, animations = []) {
  return new GLTFExporter().parseAsync(root, {
    binary: true,
    animations,
    onlyVisible: true,
    trs: true,
    maxTextureSize: 4096,
  })
}
export async function importFile(file, mode) {
  if (file.size > 32 * 1024 * 1024) fail('Use arquivos individuais de até 32 MB.')
  const ext = file.name.toLowerCase().split('.').pop(),
    name = file.name.replace(/\.[^.]+$/, '').slice(0, 90)
  let asset = { id: id(), name, type: 'image' },
    obj
  if (['jpg', 'png', 'jpeg', 'gif', 'webp'].includes(ext)) {
    asset.data = await readData(new Blob([file], { type: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) }))
    await prime(asset)
    const im = images.get(asset.id),
      aspect = im?.height > 0 && im.width > 0 ? im.width / im.height : fail('Dimensões inválidas da imagem.')
    obj = piece('sprite', { nome: name, tex: asset.id, dim: [2 * aspect, 2, 0.05], pos: [0, 1, 0] }, mode)
  } else if (['wav', 'mp3', 'ogg', 'm4a'].includes(ext)) {
    asset.type = 'audio'
    asset.data = await readData(
      new Blob([file], { type: 'audio/' + ({ mp3: 'mpeg', m4a: 'mp4' }[ext] || ext) }),
    )
  } else if (ext === 'js') {
    if (file.size > 200000) fail('Script grande demais.')
    asset.type = 'script'
    asset.data = await file.text()
  } else if (['glb', 'gltf', 'obj', 'stl'].includes(ext)) {
    let binary = await file.arrayBuffer()
    if (ext === 'obj' || ext === 'stl') {
      let root =
        ext === 'obj'
          ? new OBJLoader().parse(new TextDecoder().decode(binary))
          : new T.Mesh(new STLLoader().parse(binary), new T.MeshStandardMaterial({ color: 0xdddfe1 }))
      binary = await exportBinary(root)
    } else if (ext === 'gltf') {
      const g = await parseGLB(binary)
      binary = await exportBinary(g.scene, g.animations)
    }
    asset.type = 'glb'
    asset.data = await readData(new Blob([binary], { type: 'model/gltf-binary' }))
    await prime(asset)
    let gl = glbCache.get(asset.id),
      s = new T.Box3().setFromObject(gl.scene).getSize(new T.Vector3())
    let f = 2 / Math.max(0.0001, s.x, s.y, s.z)
    asset.dim = s.toArray().map((x) => Math.max(0.005, round(x * f)))
    asset.clips = gl.animations.map((a) => a.name)
    obj = piece(
      'modelo',
      {
        source: asset.id,
        cor: '#ffffff',
        nome: name,
        dim: asset.dim.slice(),
        pos: [0, asset.dim[1] / 2, 0],
        clip: asset.clips[0] || '',
      },
      mode,
    )
  } else fail('Use GLB, glTF incorporado, OBJ, STL, imagem, áudio, script JS ou JSON Atom.')
  if (obj) asset.defaults = clone(obj)
  return { asset, obj }
}
export function storePrefab(p, ids, title) {
  const targets = roots(p.items, ids),
    all = clone(
      descendants(
        p.items,
        targets.map((o) => o.id),
      ),
    )
  if (!all.length) fail('Selecione pelo menos uma peça.')
  const set = new Set(all.map((o) => o.id))
  all.forEach((o) => {
    if (!set.has(o.parent)) o.parent = ''
    if (!set.has(o.joint)) o.joint = ''
  })
  validateItems(all)
  const asset = {
    id: id(),
    name: unique(
      title || targets[0].nome,
      p.assets.map((t) => t.name),
    ),
    type: 'prefab',
    data: all,
  }
  p.assets.push(asset)
  return asset
}
export function instantiate(p, asset, pos, selected) {
  if (asset.type === 'material' || asset.type === 'script') {
    if (!selected) fail('Selecione o objeto de destino.')
    if (asset.type === 'material') Object.assign(selected, { matGraph: null }, clone(asset.data))
    else selected.script = asset.data
    return [selected]
  }
  if (asset.type === 'audio') {
    p.settings.music = asset.id
    return []
  }
  if (asset.type === 'prefab') {
    validateItems(asset.data)
    if (!asset.data.some((o) => !o.parent)) fail('Prefab sem raiz.')
    const group = duplicate(p, asset.data, [0, 0, 0]),
      root = group.find((o) => !o.parent)
    if (!root) fail('Prefab sem raiz ou com ciclo.')
    const base = root.pos.slice()
    for (let o of group)
      if (!o.parent) {
        o.pos = o.pos.map((x, i) => x + pos[i] - base[i])
        o.prefab = asset.id
      }
    return group.filter((o) => !o.parent)
  }
  const n = clone(asset.defaults)
  if (!n) fail('O arquivo não contém um objeto.')
  n.id = id()
  n.pos = pos.slice()
  return [add(p, n)]
}
export function materialData(o) {
  return Object.fromEntries(
    ['mat', 'cor', 'metal', 'rough', 'alpha', 'glow', 'tex', 'tiling', 'matGraph'].map((k) => [k, o[k]]),
  )
}
// Bake procedural and authored animation onto the same nodes used by the glTF.
function clipTracks(A, o, node, model, worldParent) {
  const procedural = ['girar', 'flutuar', 'balançar', 'pular', 'pulsar'].includes(o.anim)
  const rig = jointsOf(o)
  const movement = o.anim !== 'parado' || o.keys.length > 0
  if (!o.keys.length && !procedural && !(movement && rig.length)) return []
  const output = [],
    length = A.settings.duration
  const frames = Math.max(2, Math.min(1200, Math.ceil(length * Math.min(60, A.settings.fps))))
  const times = new Set(Array.from({ length: frames + 1 }, (_, i) => (i * length) / frames))
  if (o.rate > 0) for (let k of o.keys) if (k.t / o.rate <= length) times.add(k.t / o.rate)
  const ts = [...times].sort((a, b) => a - b)
  const pairs = []
  const group = new T.Group(),
    animator = { o, group, model: model || new T.Group() }
  const mat = new T.Matrix4(),
    world = new T.Object3D()
  function collect(subject, target, position = true, scale = true) {
    pairs.push({ target, subject, rotations: [], positions: position ? [] : null, scales: scale ? [] : null })
  }
  if (procedural || o.keys.length) collect(world, node)
  const restore = []
  if (model && rig.length) {
    for (let name of rig) {
      const bone = model.getObjectByName(name)
      if (!bone) continue
      collect(bone, bone, false, name === 'Torso')
      restore.push([
        bone,
        bone.quaternion.clone(),
        bone.scale.clone(),
        bone.position.clone(),
        bone.rotation.clone(),
      ])
    }
  }
  for (const time of ts) {
    animateEntry(animator, time, A, false)
    group.updateMatrix()
    if (worldParent) mat.multiplyMatrices(worldParent, group.matrix)
    else mat.copy(group.matrix)
    mat.decompose(world.position, world.quaternion, world.scale)
    for (let { subject, rotations, positions, scales } of pairs) {
      positions?.push(...subject.position.toArray())
      rotations.push(...subject.quaternion.toArray())
      scales?.push(...subject.scale.toArray())
    }
  }
  for (let [joint, q, s, p, r] of restore) {
    joint.position.copy(p)
    joint.rotation.copy(r)
    joint.quaternion.copy(q)
    joint.scale.copy(s)
  }
  for (let { target, rotations, positions, scales } of pairs) {
    if (positions) output.push(new T.VectorKeyframeTrack(target.uuid + '.position', ts, positions))
    output.push(new T.QuaternionKeyframeTrack(target.uuid + '.quaternion', ts, rotations))
    if (scales) output.push(new T.VectorKeyframeTrack(target.uuid + '.scale', ts, scales))
  }
  return output
}
export async function exportModel(A, format = 'glb', selected = false) {
  const choose = selected ? A.selected : A.p.items.filter((o) => !o.parent).map((o) => o.id)
  if (!choose.length) fail('Nada selecionado para exportar.')
  const root = new T.Group(),
    tracks = [],
    animations = []
  root.name = A.p.title
  function walk(o, parent, isRoot) {
    const ent = A.view.entries.get(o.id)
    if (!ent || !ent.active) return
    let g = new T.Group(),
      model
    g.name = o.nome
    if (isRoot) ent.group.matrixWorld.decompose(g.position, g.quaternion, g.scale)
    else {
      g.position.copy(ent.group.position)
      g.quaternion.copy(ent.group.quaternion)
      g.scale.copy(ent.group.scale)
    }
    if (!['grupo', 'câmera', 'luz', 'emissor'].includes(o.tipo)) {
      model = rigClone(ent.model)
      model.name = o.nome + ' • malha'
      model.traverse((m) => {
        if (m.userData.helper) m.visible = false
      })
      g.add(model)
      if (ent.clips?.length)
        for (const [i, source] of ent.clips.entries()) {
          const clip = source.clone()
          clip.name = o.id + '_' + i + '_' + (source.name || 'Clip')
          const root = model.children[0]?.children[0] || model
          for (const track of clip.tracks) {
            const { nodeName } = T.PropertyBinding.parseTrackName(track.name)
            const target = T.PropertyBinding.findNode(root, nodeName)
            if (target) track.name = target.uuid + track.name.slice(track.name.indexOf('.'))
          }
          animations.push(clip)
        }
    }
    parent.add(g)
    if (format === 'glb')
      tracks.push(...clipTracks(A, o, g, model, isRoot ? ent.group.parent?.matrixWorld : null))
    if (model)
      model.traverse((m) => {
        m.userData = {}
      })
    for (let child of A.p.items) if (child.parent === o.id) walk(child, g, false)
  }
  roots(A.p.items, choose).forEach((o) => walk(o, root, true))
  root.updateMatrixWorld(true)
  let count = 0
  root.traverseVisible((m) => {
    if (m.isMesh) count++
  })
  if (!count) fail('Selecione uma malha visível.')
  if (format === 'obj') return new OBJExporter().parse(root)
  if (format === 'stl') return new STLExporter().parse(root, { binary: true })
  if (tracks.length) animations.push(new T.AnimationClip('Atom', -1, tracks))
  return await exportBinary(root, animations)
}
