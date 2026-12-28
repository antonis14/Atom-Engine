import binary from '../native/core.wasm'
export const cpp = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const workspace = new Float32Array(cpp.memory.buffer, cpp.buffer(), cpp.limit())
export function deform(points, [top = 1, shear = 0, bend = 0], heightmap) {
  if (points.length > workspace.length) throw Error('Malha além do limite de deformação.')
  workspace.set(points)
  if (heightmap) cpp.terrain(points.length, ...heightmap)
  cpp.shape(points.length, top, shear, bend)
  points.set(workspace.subarray(0, points.length))
}
export function influence(p, offset, center, radius, force, scale) {
  if (p.length * 2 > workspace.length) throw Error('Reduza a malha antes de esculpir.')
  workspace.set(p)
  workspace.set(offset, p.length)
  const hits = cpp.brush(p.length / 3, ...center, radius, force, ...scale)
  p.set(workspace.subarray(0, p.length))
  return hits
}
export function playerMotor(data, x, z, settings, grounded, jump, dt) {
  workspace.set(data)
  const didJump = cpp.move(x, z, settings.speed, settings.jump, grounded, jump, dt, settings.accel)
  data.set(workspace.subarray(0, 5))
  return didJump
}
export function route(cells, w, h, from, to) {
  if (w * h !== cells.length || w < 1 || h < 1 || w > 128 || h > 128)
    throw Error('Grade de navegação inválida.')
  workspace.set(cells)
  const n = cpp.route(w, h, from, to)
  return workspace.slice(0, n)
}

export function blend(a, b, t, mode) {
  workspace.set(a)
  workspace.set(b, a.length)
  if (!cpp.blendFrame(a.length, t, mode)) throw Error('Interpolação inválida.')
  return Array.from(workspace.subarray(0, a.length))
}
export function skinVertices(v, links, matrices) {
  if (v.length * 2 + matrices.length > workspace.length) throw Error('Malha muito grande.')
  workspace.set(v)
  workspace.set(links, v.length)
  workspace.set(matrices, v.length * 2)
  if (!cpp.skin(v.length / 3, matrices.length / 16)) throw Error('Pesos incompatíveis.')
  return Array.from(workspace.subarray(0, v.length))
}
export function inspect({ v, f }) {
  const chunk = Math.floor((workspace.length - v.length) / 3) * 3
  if (chunk <= 0) throw Error('Malha muito grande.')
  let degenerate = 0,
    area = 0
  for (let i = 0; i < f.length; i += chunk) {
    workspace.set(v)
    workspace.set(f.slice(i, i + chunk), v.length)
    const n = cpp.inspectTriangles(v.length / 3, Math.min(chunk, f.length - i) / 3)
    if (n < 0) throw Error('Índices de malha inválidos.')
    degenerate += n
    area += cpp.lastArea()
  }
  const edges = new Map()
  for (let i = 0; i < f.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = f[i + j],
        b = f[i + ((j + 1) % 3)],
        key = Math.min(a, b) * 200000 + Math.max(a, b)
      const e = edges.get(key) || { count: 0, balance: 0 }
      e.count++
      e.balance += a < b ? 1 : -1
      edges.set(key, e)
    }
  let boundary = 0,
    nonManifold = 0,
    inconsistentWinding = 0
  for (const { count, balance } of edges.values()) {
    if (count === 1) boundary++
    if (count > 2) nonManifold++
    if (count === 2 && balance !== 0) inconsistentWinding++
  }
  return {
    vertices: v.length / 3,
    triangles: f.length / 3,
    degenerate,
    area,
    boundary,
    nonManifold,
    inconsistentWinding,
  }
}

export function skinFour(v, n, links, matrices) {
  const positions = [],
    normals = []
  const stride = Math.floor((workspace.length - matrices.length) / 14)
  for (let start = 0; start < v.length / 3; start += stride) {
    const end = Math.min(start + stride, v.length / 3),
      count = end - start
    workspace.set(v.slice(start * 3, end * 3))
    workspace.set(n.slice(start * 3, end * 3), count * 3)
    workspace.set(links.slice(8 * start, 8 * end), 6 * count)
    workspace.set(matrices, 14 * count)
    if (!cpp.skin4(count, matrices.length / 16)) throw Error('Pesos ou matriz singular inválidos.')
    for (let i = 0; i < count * 3; i++) {
      positions.push(workspace[i])
      normals.push(workspace[count * 3 + i])
    }
  }
  return { v: positions, normals }
}
