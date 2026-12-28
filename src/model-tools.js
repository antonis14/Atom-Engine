import * as T from 'three'
import {
  toMesh,
  fromMesh,
  geometry,
  connected,
  faceGroup,
  extrude,
  subdivide,
  touchMesh,
  loopSubdivision,
  taubin,
  compact,
  projectUV,
  sculpt,
  smoothField,
  joinObjects,
} from './mesh.js'
import { add, remove, piece, roots, descendants, lightTypes } from './project.js'
import { fail, clone, clamp, id } from './util.js'
const V = T.Vector3
function clean(group) {
  for (let m of [...group.children]) {
    group.remove(m)
    if (!m.userData.cachedWire) m.geometry?.dispose()
    m.material?.dispose()
  }
}
export class ModelTools {
  constructor(view) {
    this.v = view
    this.a = view.A
    this.overlay = new T.Group()
    view.editor.add(this.overlay)
    this.points = []
    this.faces = []
    this.indices = []
    this.pivot = new T.Object3D()
    view.scene.add(this.pivot)
    this.circle = new T.Mesh(
      new T.RingGeometry(0.975, 1, 72),
      new T.MeshBasicMaterial({
        color: 0xf6ba65,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
      }),
    )
    this.circle.renderOrder = 940
    view.editor.add(this.circle)
    this.circle.visible = false
  }
  clear() {
    this.faces = []
    this.indices = []
    this.points = []
    this.circle.visible = false
    clean(this.overlay)
  }
  get entry() {
    return this.v.entries.get(this.a.item?.id)
  }
  require() {
    const o = this.a.item
    if (o?.skin) fail('Desvincule o esqueleto antes de editar a malha.')
    if (!o || o.locked || lightTypes.includes(o.tipo)) fail('Selecione uma malha desbloqueada.')
    return o
  }
  convert(o) {
    if (o.mesh) return
    const e = this.v.entries.get(o.id)
    if (e.model.isMesh) o.mesh = toMesh(e.model.geometry)
    else {
      o.mesh = joinObjects([e.model], e.group)
      o.pose = {}
      for (const key of o.keys) key.pose = {}
      o.tipo = 'malha'
      o.cor = '#ffffff'
      o.anim = 'parado'
      o.source = ''
      o.clip = ''
    }
    o.bevel = 0
    o.forma = [1, 0, 0]
  }
  switch(mode) {
    this.a.assertEdit()
    this.a.stopTimeline()
    const a = this.a
    let o
    if (mode !== 'objeto') {
      o = this.require()
      if (a.selected.length !== 1) a.select(o.id)
      if (!o.mesh) {
        a.change(mode === 'esculpir' ? 'Superfície preparada para escultura' : 'Malha editável', () => {
          this.convert(o)
        })
      }
    }
    a.editMode = mode
    this.clear()
    a.tool = 'translate'
    this.v.selection()
    a.ui.render()
  }
  pickedVertices() {
    let m = this.a.item.mesh
    if (this.a.editSelect === 'face') return this.faces.flatMap((i) => m.f.slice(i * 3, i * 3 + 3))
    return this.points
  }
  pick(hit, shift, single) {
    let a = this.a,
      o = this.require(),
      m = o.mesh,
      fi = hit.faceIndex
    if (fi == null || !m) return
    const ids = m.f.slice(fi * 3, fi * 3 + 3),
      p = hit.point
    const xyz = (i) => new V().fromArray(m.v, i * 3).applyMatrix4(this.entry.model.matrixWorld)
    if (!shift) {
      this.points = []
      this.faces = []
    }
    if (a.editSelect === 'face') {
      const faces = faceGroup(m, fi, single || a.singleFace)
      if (shift && this.faces.includes(fi)) this.faces = this.faces.filter((x) => !faces.includes(x))
      else this.faces = Array.from(new Set([...this.faces, ...faces]))
    } else {
      let choices = ids.map((i, k) => (a.editSelect === 'vértice' ? [i] : [i, ids[(k + 1) % 3]]))
      const distance = (arr) =>
        arr.length === 1
          ? xyz(arr[0]).distanceTo(p)
          : new T.Line3(xyz(arr[0]), xyz(arr[1])).closestPointToPoint(p, true, new V()).distanceTo(p)
      choices.sort((a, b) => distance(a) - distance(b))
      let selected = choices[0]
      if (shift && selected.every((i) => this.points.includes(i)))
        this.points = this.points.filter((i) => !selected.includes(i))
      else this.points = Array.from(new Set([...this.points, ...selected]))
    }
    this.v.selection()
    a.ui?.modelStatus()
  }
  display() {
    const a = this.a,
      ent = this.entry,
      o = a.item
    clean(this.overlay)
    this.circle.visible = false
    if (a.editMode !== 'editar' || !o?.mesh || !ent?.active) return
    const m = o.mesh,
      model = ent.model
    if (!model.isMesh) return
    this.overlay.matrixAutoUpdate = false
    this.overlay.matrix.copy(model.matrixWorld)
    this.overlay.matrixWorldNeedsUpdate = true
    const lines = new T.LineSegments(
      this.wireFor(model.geometry),
      new T.LineBasicMaterial({
        color: 0x1b2029,
        opacity: 0.65,
        transparent: true,
        depthTest: !a.xray,
        depthWrite: false,
      }),
    )
    lines.renderOrder = 832
    lines.userData.cachedWire = true
    this.overlay.add(lines)
    const make = (color, size, arr) => {
      const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(arr, 3))
      const pts = new T.Points(
        g,
        new T.PointsMaterial({
          size,
          sizeAttenuation: false,
          color,
          depthTest: false,
          depthWrite: false,
          transparent: true,
        }),
      )
      pts.renderOrder = 890
      this.overlay.add(pts)
    }
    if (a.editSelect === 'vértice' && m.v.length >= 95000)
      a.say('Pontos ocultos em malha densa. Selecione por faces.')
    if (a.editSelect === 'vértice' && m.v.length < 95000) make(0x292d34, 4, m.v)
    this.indices = connected(m, this.pickedVertices())
    if (!this.indices.length) return
    if (this.faces.length) {
      const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(m.v, 3))
      g.setIndex(this.faces.flatMap((i) => m.f.slice(i * 3, i * 3 + 3)))
      const face = new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          color: 0xff922e,
          side: T.DoubleSide,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
        }),
      )
      face.renderOrder = 878
      this.overlay.add(face)
    }
    let pts = [],
      p = new V()
    for (let i of this.indices) {
      let v = new V().fromArray(m.v, i * 3)
      pts.push(v.x, v.y, v.z)
      p.add(v)
    }
    make(0xff9721, 7, pts)
    this.pivot.position.copy(p.divideScalar(this.indices.length).applyMatrix4(model.matrixWorld))
    this.pivot.scale.setScalar(1)
    this.pivot.quaternion.identity()
    this.pivot.updateMatrixWorld(true)
    if (['translate', 'rotate', 'scale'].includes(a.tool)) this.v.gizmo.attach(this.pivot)
  }
  wireFor(g) {
    if (this.wireSource !== g) {
      this.wire?.dispose()
      this.wireSource = g
      this.wire = new T.WireframeGeometry(g)
    }
    return this.wire
  }
  beginTransform() {
    this.brushFaces = null
    this.original = this.a.item.mesh.v.slice()
    this.inverse = this.pivot.matrixWorld.clone().invert()
  }
  applyTransform() {
    const model = this.entry.model,
      m = this.a.item.mesh
    this.pivot.updateMatrixWorld(true)
    const M = model.matrixWorld
      .clone()
      .invert()
      .multiply(this.pivot.matrixWorld)
      .multiply(this.inverse)
      .multiply(model.matrixWorld)
    const changes = []
    for (const i of this.indices) {
      const p = new V().fromArray(this.original, i * 3).applyMatrix4(M)
      if (!p.toArray().every((v) => Number.isFinite(v) && Math.abs(v) < 1e6)) {
        this.a.say('Arraste fora dos limites da malha.', 'error')
        return
      }
      changes.push([i, p])
    }
    for (const [i, p] of changes) p.toArray(m.v, i * 3)
    this.liveGeometry()
    clean(this.overlay)
  }
  liveGeometry() {
    const g = this.entry.model.geometry
    const pos = g.attributes.position.array,
      next = this.a.item.mesh.v
    const affected = new Set(),
      indices = g.index.array
    if (this.brushFaces)
      for (let i = 0; i < pos.length; i++)
        if (pos[i] !== Math.fround(next[i])) {
          for (const t of this.brushFaces[Math.floor(i / 3)])
            for (let j = t; j < t + 3; j++) affected.add(indices[j])
        }
    pos.set(next)
    g.attributes.position.needsUpdate = true
    if (!this.brushFaces) g.computeVertexNormals()
    else {
      const a = new V(),
        b = new V(),
        c = new V(),
        sum = new V()
      for (const i of affected) {
        sum.set(0, 0, 0)
        for (const t of this.brushFaces[i]) {
          a.fromArray(pos, indices[t] * 3)
          b.fromArray(pos, indices[t + 1] * 3)
          c.fromArray(pos, indices[t + 2] * 3)
          sum.add(b.sub(a).cross(c.sub(a)))
        }
        sum.normalize().toArray(g.attributes.normal.array, i * 3)
      }
      g.attributes.normal.needsUpdate = true
    }
    g.computeBoundingBox()
    g.computeBoundingSphere()
    delete this.a.item.mesh.normals
    touchMesh(this.a.item.mesh)
    this.entry.fxBounds = null
    this.v.invalidate()
  }
  hover(h) {
    this.circle.visible = !!h && h.entry === this.entry
    if (this.circle.visible) {
      this.circle.position.copy(h.point)
      this.circle.quaternion.setFromUnitVectors(
        new V(0, 0, 1),
        h.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(h.object.matrixWorld)),
      )
      this.circle.scale.setScalar(this.a.radius)
    }
    this.v.invalidate()
  }
  startBrush(h) {
    this.previous = h.point.clone()
    this.strokeNormals = null
    const { v, f } = this.a.item.mesh
    this.brushFaces = Array.from({ length: v.length / 3 }, () => [])
    for (let i = 0; i < f.length; i++) this.brushFaces[f[i]].push(i - (i % 3))
  }
  stroke(h, e) {
    const a = this.a,
      m = a.item.mesh,
      model = this.entry.model,
      inv = model.matrixWorld.clone().invert()
    this.hover(h)
    const center = h.point.clone().applyMatrix4(inv),
      delta = center.clone().sub(this.previous.clone().applyMatrix4(inv)),
      scale = model.getWorldScale(new V()).toArray()
    let normal = h.face.normal.clone(),
      force = e.ctrlKey ? -a.force : a.force,
      kind = e.shiftKey ? 'suavizar' : a.brush
    if (kind === 'inflar') this.strokeNormals ??= this.entry.model.geometry.attributes.normal.array.slice()
    let hits = sculpt(m, center, a.radius, force, scale, kind, normal, delta, this.strokeNormals)
    if (a.symmetry && Math.abs(center.x) > 0.001) {
      center.x *= -1
      normal.x *= -1
      delta.x *= -1
      hits += sculpt(m, center, a.radius, force, scale, kind, normal, delta, this.strokeNormals)
    }
    this.previous.copy(h.point)
    this.liveGeometry()
    return !!hits
  }
  operation(op, amount) {
    const a = this.a,
      o = this.require()
    if (['unir', 'cortar', 'somar', 'interseção'].includes(op)) {
      let selected = a.selected.map((k) => this.v.entries.get(k)).filter((e) => e?.active)
      if (selected.length < 2) fail('Use Shift + clique para selecionar ao menos duas malhas.')
      if (
        selected.some(
          (e) =>
            e.o.skin ||
            e.o.locked ||
            lightTypes.includes(e.o.tipo) ||
            a.p.items.some((i) => i.parent === e.o.id),
        )
      )
        fail('Use peças individuais e desbloqueadas.')
      let first = selected[0],
        mesh = joinObjects(
          selected.map((e) => e.model),
          first.group,
          op,
        )
      a.editMode = 'objeto'
      a.change('Operação de sólidos • ' + op + ' • materiais e scripts secundários descartados', (p) => {
        remove(
          p,
          selected.slice(1).map((e) => e.o.id),
        )
        let x = first.o
        x.pose = {}
        for (const key of x.keys) key.pose = {}
        x.tipo = 'malha'
        x.cor = '#ffffff'
        x.mesh = mesh
        x.forma = [1, 0, 0]
        x.smooth = false
        x.anim = 'parado'
        a.selected = [x.id]
      })
      return
    }
    a.change(
      'Malha • ' + op,
      () => {
        this.convert(o)
        let m = o.mesh
        delete m.normals
        switch (op) {
          case 'extrudar':
            extrude(m, this.faces, amount ?? 0.2)
            break
          case 'inserir':
            extrude(m, this.faces, 0, amount ?? 0.23)
            break
          case 'loop':
            loopSubdivision(m)
            o.smooth = true
            break
          case 'taubin':
            taubin(m)
            o.smooth = true
            break
          case 'subdividir':
            subdivide(m)
            break
          case 'suavizar': {
            const field = smoothField(m, new Float32Array(m.v.length))
            m.v = m.v.map((v, i) => v + field[i] * (amount ?? 0.4))
            o.smooth = true
            break
          }
          case 'espelhar': {
            let i = amount ?? 0
            m.v = m.v.map((x, j) => (j % 3 === i ? -x : x))
            for (let j = 0; j < m.f.length; j += 3) [m.f[j], m.f[j + 1]] = [m.f[j + 1], m.f[j]]
            break
          }
          case 'soldar':
            o.mesh = compact(m, true)
            break
          case 'apagar': {
            if (!this.indices.length) fail('Selecione faces ou vértices.')
            const del = new Set(this.faces),
              vertices = new Set(this.indices)
            if (!del.size)
              for (let j = 0; j < m.f.length; j++) if (vertices.has(m.f[j])) del.add(Math.floor(j / 3))
            m.f = m.f.filter((x, i) => !del.has(Math.floor(i / 3)))
            if (!m.f.length) fail('Para remover o objeto inteiro, use o modo Objeto.')
            o.mesh = compact(m)
            break
          }
          case 'uv':
            projectUV(m, amount)

            break
          case 'uv-girar':
          case 'uv-escala':
          case 'uv-mover': {
            if (op === 'uv-escala' && (!Number.isFinite(amount) || amount === 0))
              fail('Use uma escala UV finita e diferente de zero.')
            if (!m.uv) projectUV(m, 'frente')
            for (let i = 0; i < m.uv.length; i += 2) {
              let x = m.uv[i] - 0.5,
                y = m.uv[i + 1] - 0.5
              if (op === 'uv-girar') {
                m.uv[i] = 0.5 - y
                m.uv[i + 1] = 0.5 + x
              }
              if (op === 'uv-escala') {
                m.uv[i] = 0.5 + x * amount
                m.uv[i + 1] = 0.5 + y * amount
              }
              if (op === 'uv-mover') {
                m.uv[i] += amount[0]
                m.uv[i + 1] += amount[1]
              }
            }
            break
          }
          case 'converter':
            break
          default:
            fail('Operação de malha desconhecida')
        }
        touchMesh(o.mesh)
        if (!['extrudar', 'inserir'].includes(op)) this.clear()
      },
      { keepMode: true },
    )
  }
}
