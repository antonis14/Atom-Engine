import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg'
import { deform, influence } from './kernel.js'
import { clamp, round, fail } from './util.js'

const xyz = (a, i) => new T.Vector3().fromArray(a, i * 3)
const key = (v, i) =>
  Math.round(v[i * 3] * 1e5) + ':' + Math.round(v[i * 3 + 1] * 1e5) + ':' + Math.round(v[i * 3 + 2] * 1e5)
export function normalizeGeometry(g) {
  g.computeBoundingBox()
  const center = g.boundingBox.getCenter(new T.Vector3()),
    s = g.boundingBox.getSize(new T.Vector3())
  g.translate(-center.x, -center.y, -center.z)
  g.scale(s.x > 1e-5 ? 1 / s.x : 1, s.y > 1e-5 ? 1 / s.y : 1, s.z > 1e-5 ? 1 / s.z : 1)
  return g
}
function polygon(n, inner = 1, teeth = false, phase = Math.PI / 2) {
  const s = new T.Shape()
  let len = inner === 1 ? n : n * (teeth ? 4 : 2)
  for (let i = 0; i < len; i++) {
    let a = phase + (i * 2 * Math.PI) / len,
      r = inner === 1 || i % (teeth ? 4 : 2) < (teeth ? 2 : 1) ? 0.5 : 0.5 * inner
    s[i ? 'lineTo' : 'moveTo'](r * Math.cos(a), r * Math.sin(a))
  }
  s.closePath()
  if (teeth) {
    let hole = new T.Path()
    hole.absarc(0, 0, 0.16, 0, Math.PI * 2, true)
    s.holes.push(hole)
  }
  return s
}
export function geometry(o, flat = false) {
  if (o.mesh) return fromMesh(o.mesh, o.smooth)
  const seg = Math.round(clamp(o.segments || 32, 3, 128)),
    b = clamp(o.bevel || 0, 0, 0.48)
  const extrude = (s, isFlat = false) =>
    flat || isFlat
      ? new T.ShapeGeometry(s, seg)
      : new T.ExtrudeGeometry(s, {
          depth: 1,
          bevelEnabled: b > 0,
          bevelSize: b * 0.5,
          bevelThickness: b,
          bevelSegments: 3,
          curveSegments: seg,
        })
  let g
  switch (o.tipo) {
    case 'esfera':
      g = new T.SphereGeometry(0.5, seg, Math.max(3, seg >> 1))
      break
    case 'icosfera':
      g = new T.IcosahedronGeometry(0.5, Math.min(12, seg >> 4))
      break
    // Both use a closed unit extrusion. Project thickness is 0.05 for a triangle and 0.8 for a prism.
    case 'triângulo':
      g = extrude(polygon(3))
      break
    case 'prisma':
      g = extrude(polygon(3))
      break
    case 'pirâmide':
      g = new T.ConeGeometry(Math.SQRT1_2, 1, 4, o.forma[2] ? 12 : 1).rotateY(Math.PI / 4)
      break
    case 'cilindro':
      g = new T.CylinderGeometry(0.5, 0.5, 1, seg, o.forma[2] ? 12 : 1)
      break
    case 'cone':
      g = new T.ConeGeometry(0.5, 1, seg, o.forma[2] ? 12 : 1)
      break
    case 'anel':
      g = flat
        ? new T.RingGeometry(0.3, 0.5, seg)
        : new T.TorusGeometry(0.375, 0.125, Math.max(6, seg >> 1), seg)
      break
    case 'rosca':
      g = new T.TorusKnotGeometry(0.35, 0.1, seg * 4, Math.max(6, seg >> 2))
      break
    case 'cápsula':
      g = new T.CapsuleGeometry(0.5, 1, Math.max(4, seg >> 2), seg)
      break
    case 'círculo':
      g = flat
        ? new T.CircleGeometry(0.5, seg)
        : new T.CylinderGeometry(0.5, 0.5, 1, seg).rotateX(Math.PI / 2)
      break
    case 'losango':
      g = extrude(polygon(4), true)
      break
    case 'estrela':
      g = extrude(polygon(5, 0.47))
      break
    case 'hexágono':
      g = extrude(polygon(6))
      break
    case 'engrenagem':
      g = extrude(polygon(clamp(seg >> 1, 6, 36), 0.8, true))
      break
    case 'coração': {
      let s = new T.Shape()
      s.moveTo(0, 0.22)
      s.bezierCurveTo(-0.32, 0.8, -0.9, 0.15, 0, -0.5)
      s.bezierCurveTo(0.9, 0.15, 0.32, 0.8, 0, 0.22)
      g = extrude(s)
      break
    }
    case 'vaso':
      g = new T.LatheGeometry(
        [
          [0, -0.5],
          [0.26, -0.5],
          [0.31, -0.48],
          [0.42, -0.26],
          [0.46, -0.13],
          [0.44, 0.02],
          [0.32, 0.2],
          [0.2, 0.3],
          [0.2, 0.43],
          [0.26, 0.46],
          [0.26, 0.5],
          [0.16, 0.5],
          [0.16, 0.27],
          [0.27, 0.15],
          [0.38, 0],
          [0.38, -0.12],
          [0.22, -0.44],
          [0, -0.44],
        ].map(([x, y]) => new T.Vector2(x, y)),
        seg,
      )
      break
    case 'plano':
    case 'terreno':
      g = new T.PlaneGeometry(1, 1, seg, seg).rotateX(-Math.PI / 2)
      break
    case 'retângulo':
    case 'sprite':
    case 'texto':
      g = new T.PlaneGeometry(1, 1, 1, o.forma[2] ? 10 : 1)
      break
    default:
      g =
        b > 0
          ? new RoundedBoxGeometry(1, 1, 1, Math.min(4, Math.ceil(seg / 16)), b)
          : new T.BoxGeometry(1, 1, 1, 1, o.forma[2] ? 12 : 1, 1)
  }
  normalizeGeometry(g)
  if (o.tipo === 'terreno' || o.forma.some((x, i) => x !== [1, 0, 0][i])) {
    deform(
      g.attributes.position.array,
      o.forma,
      o.tipo === 'terreno' ? [o.seed, 5, o.freq || 3, o.height ?? 0.78] : null,
    )
    g.computeVertexNormals()
  }
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}
export function toMesh(g) {
  let p = g.attributes.position,
    u = g.attributes.uv
  if (p.count > 166666) fail('A malha excede 166 mil vértices. Reduza o detalhe.')
  const mesh = {
    v: [],
    uv: [],
    f: g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i),
  }
  for (let i = 0; i < p.count; i++) {
    if (g.attributes.color) {
      const c = g.attributes.color
      mesh.c ??= []
      mesh.c.push(c.getX(i), c.getY(i), c.getZ(i))
    }
    mesh.v.push(round(p.getX(i), 6), round(p.getY(i), 6), round(p.getZ(i), 6))
    mesh.uv.push(u ? round(u.getX(i), 6) : p.getX(i) + 0.5, u ? round(u.getY(i), 6) : p.getY(i) + 0.5)
  }
  return mesh
}
export function fromMesh(m, smooth = false) {
  let g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(m.v, 3))
  if (m.c) g.setAttribute('color', new T.Float32BufferAttribute(m.c, 3))
  g.setIndex(m.f)
  if (m.uv?.length) g.setAttribute('uv', new T.Float32BufferAttribute(m.uv, 2))
  g.computeVertexNormals()
  if (m.normals?.length === m.v.length) g.setAttribute('normal', new T.Float32BufferAttribute(m.normals, 3))
  else if (smooth) weldNormals(g)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}
function weldNormals(g) {
  let p = g.attributes.position.array,
    n = g.attributes.normal.array,
    groups = new Map()
  for (let i = 0; i < n.length / 3; i++) {
    let k = key(p, i)
    if (!groups.has(k)) groups.set(k, new T.Vector3())
    groups.get(k).add(xyz(n, i))
  }
  for (let i = 0; i < n.length / 3; i++)
    groups
      .get(key(p, i))
      .normalize()
      .toArray(n, i * 3)
}
export function connected(m, indices) {
  const keys = new Set(indices.map((i) => key(m.v, i))),
    out = []
  for (let i = 0; i < m.v.length / 3; i++) if (keys.has(key(m.v, i))) out.push(i)
  return out
}
export function faceGroup(m, index, single = false) {
  const { v, f } = m,
    tri = (k) => f.slice(k * 3, k * 3 + 3)
  if (index < 0 || index * 3 >= f.length) return []
  const normal = ([a, b, c]) => T.Triangle.getNormal(xyz(v, a), xyz(v, b), xyz(v, c), new T.Vector3())
  let start = tri(index),
    n = normal(start),
    result = [index]
  if (single) return result
  const edges = new Map(),
    byFace = new Map()
  for (let j = 0; j < f.length / 3; j++) {
    const face = tri(j)
    if (normal(face).dot(n) <= 0.99999) continue
    const ids = face.map((i) => key(v, i))
    const keys = ids.map((a, i) => [a, ids[(i + 1) % 3]].sort().join('/'))
    byFace.set(j, keys)
    for (const k of keys) {
      if (!edges.has(k)) edges.set(k, [])
      edges.get(k).push(j)
    }
  }
  const seen = new Set(result)
  for (let head = 0; head < result.length; head++)
    for (const k of byFace.get(result[head]) || []) {
      for (const j of edges.get(k) || [])
        if (!seen.has(j)) {
          seen.add(j)
          result.push(j)
        }
      edges.delete(k)
    }
  return result
}
export function extrude(m, faces, distance = 0.25, inset = 0) {
  if (!faces.length) fail('Selecione uma face.')
  let { v, f, uv } = m,
    normal = new T.Vector3(),
    center = new T.Vector3(),
    edges = new Map(),
    dups = new Map(),
    starts = new Map()
  for (let i of faces) {
    let ids = f.slice(i * 3, i * 3 + 3),
      [a, b, c] = ids.map((k) => xyz(v, k))
    normal.add(b.sub(a).cross(c.sub(a)))
    for (let j = 0; j < 3; j++) {
      let u = ids[j],
        w = ids[(j + 1) % 3],
        k = key(v, u),
        l = key(v, w)
      if (!starts.has(k)) starts.set(k, u)
      if (edges.has(l + '/' + k)) edges.delete(l + '/' + k)
      else edges.set(k + '/' + l, [u, w])
    }
  }
  normal.normalize()
  if (normal.lengthSq() < 0.1 || edges.size < 3) fail('Use uma região de faces com borda aberta.')
  starts.forEach((i) => center.add(xyz(v, i)))
  center.divideScalar(starts.size)
  function duplicate(i) {
    if (dups.has(i)) return dups.get(i)
    let n = v.length / 3
    dups.set(i, n)
    xyz(v, i).lerp(center, inset).addScaledVector(normal, distance).toArray(v, v.length)
    if (m.c) m.c.push(...m.c.slice(i * 3, i * 3 + 3))
    if (uv) uv.push(uv[i * 2], uv[i * 2 + 1])
    return n
  }
  for (let i of faces)
    for (let j = 0; j < 3; j++) {
      let k = i * 3 + j
      f[k] = duplicate(f[k])
    }
  for (let [a, b] of edges.values()) {
    let c = duplicate(a),
      d = duplicate(b)
    if (uv) {
      const start = v.length / 3,
        width = xyz(v, a).distanceTo(xyz(v, b)),
        height = xyz(v, a).distanceTo(xyz(v, c))
      for (const i of [a, b, c, d]) {
        v.push(...v.slice(i * 3, i * 3 + 3))
        if (m.c) m.c.push(...m.c.slice(i * 3, i * 3 + 3))
      }
      uv.push(0, 0, width, 0, 0, height, width, height)
      f.push(start, start + 1, start + 3, start, start + 3, start + 2)
    } else f.push(a, b, d, a, d, c)
  }
  return m
}
export function subdivide(target) {
  const m = structuredClone(target)
  const { v, f, uv } = m
  if (f.length > 360000 || v.length > 230000) fail('Limite de subdivisão atingido.')
  let edges = new Map(),
    nf = []
  function mid(a, b) {
    let k = Math.min(a, b) + '/' + Math.max(a, b)
    if (edges.has(k)) return edges.get(k)
    let j = v.length / 3
    edges.set(k, j)
    xyz(v, a).lerp(xyz(v, b), 0.5).toArray(v, v.length)
    if (m.c) for (let d = 0; d < 3; d++) m.c.push((m.c[a * 3 + d] + m.c[b * 3 + d]) / 2)
    if (uv) uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2)
    return j
  }
  for (let i = 0; i < f.length; i += 3) {
    let a = f[i],
      b = f[i + 1],
      c = f[i + 2],
      d = mid(a, b),
      e = mid(b, c),
      h = mid(c, a)
    nf.push(a, d, h, d, b, e, h, e, c, d, e, h)
  }
  if (v.length > 499998) fail('Reduza o detalhe antes de subdividir.')
  delete target.normals
  delete m.normals
  m.f = nf
  return Object.assign(target, m)
}
export function projectUV(m, mode) {
  let g = fromMesh(m),
    p = g.attributes.position,
    n = g.attributes.normal
  if (mode === 'cubo') {
    let smooth = g.toNonIndexed()
    smooth.computeVertexNormals()
    p = smooth.attributes.position
    n = smooth.attributes.normal
    if (m.c) m.c = Array.from(smooth.attributes.color.array)
    m.v = Array.from(p.array)
    m.f = Array.from({ length: p.count }, (_, i) => i)
  }
  let uv = [],
    v = new T.Vector3(),
    s = g.boundingBox.getSize(new T.Vector3()),
    c = g.boundingBox.getCenter(new T.Vector3())
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(c)
    let x = v.x / (s.x || 1),
      y = v.y / (s.y || 1),
      z = v.z / (s.z || 1)
    let u = x,
      w = y
    if (mode === 'cubo') {
      let nx = Math.abs(n.getX(i)),
        ny = Math.abs(n.getY(i)),
        nz = Math.abs(n.getZ(i))
      const axis = ny > nx && ny > nz ? 1 : nx > nz ? 0 : 2
      const negative = n.getComponent(i, axis) < 0
      if (axis === 1) w = -z
      else if (axis === 0) u = -z
      if (negative) u = -u
      u = (axis + 0.5 + u * 0.94) / 3 - 0.5
      w = ((negative ? 1 : 0) + 0.5 + w * 0.94) / 2 - 0.5
    }
    if (mode === 'topo') w = -z
    if (mode === 'esfera') {
      u = Math.atan2(z, x) / (2 * Math.PI)
      w = Math.asin(clamp(y / (Math.hypot(x, y, z) || 1), -1, 1)) / Math.PI
    }
    uv.push(u + 0.5, w + 0.5)
  }
  m.uv = uv
  if (mode === 'esfera') {
    const copies = new Map()
    for (let i = 0; i < m.f.length; i += 3) {
      const U = m.f.slice(i, i + 3).map((j) => uv[j * 2])
      if (Math.max(...U) - Math.min(...U) <= 0.5) continue
      for (let j = i; j < i + 3; j++) {
        const old = m.f[j]
        if (uv[2 * old] >= 0.5) continue
        if (!copies.has(old)) {
          copies.set(old, m.v.length / 3)
          m.v.push(...m.v.slice(old * 3, old * 3 + 3))
          uv.push(uv[old * 2] + 1, uv[old * 2 + 1])
          if (m.c) m.c.push(...m.c.slice(old * 3, old * 3 + 3))
        }
        m.f[j] = copies.get(old)
      }
    }
  }
  if (mode === 'cubo') Object.assign(m, compact(m, true))
  g.dispose()
  return m
}
export function compact(m, merge = false) {
  const newIds = new Map(),
    v = [],
    uv = [],
    f = [],
    colors = []
  for (let i of m.f) {
    let k = merge ? [key(m.v, i), m.uv?.slice(i * 2, i * 2 + 2), m.c?.slice(i * 3, i * 3 + 3)].join('|') : i
    if (!newIds.has(k)) {
      if (m.c) colors.push(...m.c.slice(i * 3, i * 3 + 3))
      newIds.set(k, v.length / 3)
      v.push(...m.v.slice(i * 3, i * 3 + 3))
      uv.push(...(m.uv ? m.uv.slice(i * 2, i * 2 + 2) : [0, 0]))
    }
    f.push(newIds.get(k))
  }
  return m.c ? { v, f, uv, c: colors } : { v, f, uv }
}
export function smoothField(m, field) {
  const { v, f } = m,
    verts = new Map(),
    groups = []
  for (let i = 0; i < v.length / 3; i++) {
    let k = key(v, i)
    if (!verts.has(k)) verts.set(k, new Set())
    groups[i] = verts.get(k)
  }
  for (let i = 0; i < f.length; i += 3)
    for (let j = 0; j < 3; j++) {
      let g = groups[f[i + j]]
      g.add(f[i + ((j + 1) % 3)])
      g.add(f[i + ((j + 2) % 3)])
    }
  const t = new T.Vector3()
  for (let i = 0; i < groups.length; i++) {
    let list = groups[i]
    if (!list.size) continue
    t.set(0, 0, 0)
    for (let j of list) t.add(xyz(v, j))
    t.divideScalar(list.size)
      .sub(xyz(v, i))
      .toArray(field, i * 3)
  }
  return field
}
export function sculpt(m, center, radius, power, scale, mode, normal, delta, cachedNormals) {
  let p = new Float32Array(m.v),
    field = new Float32Array(p.length)
  if (mode === 'suavizar') smoothField(m, field)
  else if (mode === 'inflar' && cachedNormals) field.set(cachedNormals)
  else if (mode === 'inflar') {
    const g = fromMesh(m, true)
    field.set(g.attributes.normal.array)
    g.dispose()
  } else {
    for (let i = 0; i < p.length / 3; i++) {
      if (mode === 'puxar') delta.toArray(field, i * 3)
      else if (mode === 'aplanar')
        normal
          .clone()
          .multiplyScalar(normal.dot(center.clone().sub(xyz(p, i))))
          .toArray(field, i * 3)
      else normal.toArray(field, i * 3)
    }
  }
  let amount =
    mode === 'puxar'
      ? 1
      : mode === 'suavizar' || mode === 'aplanar'
        ? Math.abs(power)
        : (power * radius * 0.16) / Math.max(...scale)
  let count = influence(p, field, center.toArray(), radius, amount, scale)
  m.v = Array.from(p)
  return count
}
export function joinObjects(roots, base, operation = 'unir') {
  const inverse = base.matrixWorld.clone().invert()
  let geometries = []
  for (const r of roots)
    r.traverse((node) => {
      if (!node.isMesh || node.userData.helper) return
      let g = node.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, node.matrixWorld))
      const tint = node.material?.color || new T.Color(1, 1, 1),
        baseColors = g.attributes.color
      const colors = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < colors.length / 3; i++) {
        colors[i * 3] = tint.r * (baseColors ? baseColors.getX(i) : 1)
        colors[i * 3 + 1] = tint.g * (baseColors ? baseColors.getY(i) : 1)
        colors[i * 3 + 2] = tint.b * (baseColors ? baseColors.getZ(i) : 1)
      }
      g.setAttribute('color', new T.BufferAttribute(colors, 3))
      if (!g.index) g = mergeVertices(g)
      for (let k of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k)
      if (!g.attributes.normal) g.computeVertexNormals()
      if (!g.attributes.uv)
        g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
      g.clearGroups()
      geometries.push(g)
    })
  if (!geometries.length) fail('Selecione malhas.')
  let result
  if (operation === 'unir') result = mergeGeometries(geometries)
  else {
    if (geometries.length !== 2) fail('Selecione dois sólidos simples e fechados.')
    const [a, b] = geometries.map((g) => new Brush(g)),
      e = new Evaluator()
    e.useGroups = false
    e.attributes = ['position', 'normal', 'uv', 'color']
    try {
      result = e.evaluate(
        a,
        b,
        { somar: ADDITION, cortar: SUBTRACTION, interseção: INTERSECTION }[operation],
      ).geometry
    } catch (error) {
      for (const g of geometries) g.dispose()
      fail('Falha booleana. Confira se os sólidos são fechados, sem arestas não-manifold. ' + error.message)
    }
  }
  if (!result?.attributes?.position?.count) {
    for (const g of geometries) g.dispose()
    fail('O resultado não contém faces. Confira a interseção.')
  }
  const mesh = toMesh(result)
  for (let g of geometries) g.dispose()
  result.dispose()
  return mesh
}

const revisions = new WeakMap()
let serial = 0
export function touchMesh(m) {
  if (m) revisions.set(m, ++serial)
}
export function meshVersion(m) {
  if (!m) return 0
  if (!revisions.has(m)) touchMesh(m)
  return revisions.get(m)
}

export function taubin(m) {
  for (const weight of [0.5, -0.53]) {
    const field = smoothField(m, new Float32Array(m.v.length))
    m.v = m.v.map((x, i) => x + weight * field[i])
  }
  touchMesh(m)
}
export function loopSubdivision(m) {
  const source = structuredClone(m),
    next = structuredClone(m)
  subdivide(next)
  // Weld topology by position for the stencil, but retain per-corner UVs and colors.
  const ids = new Map(),
    points = [],
    neighbors = [],
    boundary = []
  const vertex = source.v
    .map((_, i) => i)
    .filter((i) => i % 3 === 0)
    .map((i) => {
      const k = key(source.v, i / 3)
      if (!ids.has(k)) {
        ids.set(k, points.length)
        points.push(xyz(source.v, i / 3))
        neighbors.push(new Set())
        boundary.push([])
      }
      return ids.get(k)
    })
  const edge = (a, b) => (a < b ? a + '/' + b : b + '/' + a),
    opposite = new Map(),
    mid = new Map()
  for (let i = 0; i < source.f.length; i += 3) {
    const face = source.f.slice(i, i + 3)
    for (let j = 0; j < 3; j++) {
      const x = face[j],
        y = face[(j + 1) % 3],
        a = vertex[x],
        b = vertex[y],
        c = vertex[face[(j + 2) % 3]],
        k = edge(a, b)
      if (!opposite.has(k)) opposite.set(k, [])
      opposite.get(k).push(c)
      neighbors[a].add(b)
      neighbors[b].add(a)
      if (!mid.has(edge(x, y))) mid.set(edge(x, y), [a, b])
    }
  }
  let index = source.v.length
  for (const [a, b] of mid.values()) {
    const adjacent = opposite.get(edge(a, b)),
      v = points[a].clone().add(points[b])
    if (adjacent.length === 2)
      v.multiplyScalar(0.375)
        .addScaledVector(points[adjacent[0]], 0.125)
        .addScaledVector(points[adjacent[1]], 0.125)
    else {
      v.multiplyScalar(0.5)
      boundary[a].push(b)
      boundary[b].push(a)
    }
    v.toArray(next.v, index)
    index += 3
  }
  vertex.forEach((a, i) => {
    const ring = boundary[a].length ? boundary[a] : [...neighbors[a]],
      n = ring.length
    if (!n || (boundary[a].length && n !== 2)) return
    const beta = boundary[a].length ? 0.125 : (0.625 - (0.375 + 0.25 * Math.cos((2 * Math.PI) / n)) ** 2) / n
    const v = points[a].clone().multiplyScalar(1 - beta * n)
    for (const b of ring) v.addScaledVector(points[b], beta)
    v.toArray(next.v, i * 3)
  })
  Object.assign(m, next)
  touchMesh(m)
}
